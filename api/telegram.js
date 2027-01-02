'use strict';

const crypto = require('crypto');

const BOT_HANDLE = '@navaibkozheno_bot';
const CHANNEL_HANDLE = '@navaibkozheno';
const CHANNEL_URL = 'https://t.me/navaibkozheno';
const DEFAULT_HUB_URL = 'https://navaibkozheno-hub.vercel.app';

function getHubBaseUrl() {
  const raw = (process.env.HUB_URL || DEFAULT_HUB_URL).trim();
  return raw.replace(/\/+$/, '') || DEFAULT_HUB_URL;
}

function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function timingSafeEqualStr(a, b) {
  const bufA = Buffer.from(String(a || ''), 'utf8');
  const bufB = Buffer.from(String(b || ''), 'utf8');
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

function sendJson(res, statusCode, payload, extraHeaders) {
  if (extraHeaders) {
    for (const [key, value] of Object.entries(extraHeaders)) {
      res.setHeader(key, value);
    }
  }
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.statusCode = statusCode;
  if (typeof res.json === 'function') {
    return res.status(statusCode).json(payload);
  }
  res.end(JSON.stringify(payload));
}

async function readUpdateBody(req) {
  if (req.body !== undefined && req.body !== null) {
    if (Buffer.isBuffer(req.body)) {
      const text = req.body.toString('utf8').trim();
      return text ? JSON.parse(text) : {};
    }
    if (typeof req.body === 'string') {
      const text = req.body.trim();
      return text ? JSON.parse(text) : {};
    }
    if (typeof req.body === 'object') {
      return req.body;
    }
  }

  if (typeof req.on !== 'function') {
    return {};
  }

  const chunks = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), 'utf8'));
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  return raw ? JSON.parse(raw) : {};
}

async function callTelegram(botToken, method, payload) {
  const url = `https://api.telegram.org/bot${botToken}/${method}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    const data = await response.json().catch(() => ({ ok: false, status: response.status }));
    return {
      ok: Boolean(response.ok && data && data.ok),
      status: response.status,
      data,
    };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      error: err && err.message ? err.message : 'Network error',
    };
  } finally {
    clearTimeout(timer);
  }
}

function buildMainKeyboard(hubBase) {
  return {
    inline_keyboard: [
      [
        {
          text: '⚡ ОТКРЫТЬ ХАБ (ИГРЫ + МОДЫ)',
          web_app: { url: `${hubBase}/` },
        },
      ],
      [
        {
          text: '⚔️ Война за трон',
          web_app: { url: `${hubBase}/?startapp=throne_rush` },
        },
        {
          text: '🎮 Мост из рекламы',
          web_app: { url: `${hubBase}/?startapp=bridge_rush` },
        },
      ],
      [
        {
          text: '⛏️ Моды Minecraft',
          web_app: { url: `${hubBase}/?startapp=mods` },
        },
        {
          text: `📢 ${CHANNEL_HANDLE}`,
          url: CHANNEL_URL,
        },
      ],
    ],
  };
}

function buildStartCaption(firstName, payload) {
  const namePart = firstName ? `, <b>${escapeHtml(firstName)}</b>` : '';
  const norm = String(payload || '').trim().toLowerCase();

  if (norm === 'mods' || norm.startsWith('mod_')) {
    return [
      '⚡ <b>НАВАЙБКОЖЕНО · МОДЫ MINECRAFT + ИГРЫ</b>',
      '',
      `Привет${namePart}! Ты открыл раздел <b>Модов Minecraft</b> нашего единого хаба 🧱`,
      '',
      '⛏️ <b>Моды по идеям подписчиков</b> — Java &amp; Bedrock (1.20.1 – 1.21.4), инструкции установки и голосование за следующий выпуск',
      '🎮 <b>Игры прямо в Telegram</b> — «Война за трон» и «Мост из рекламы» в 3D 60 FPS без скачивания и доната',
      '',
      'Жми <b>«⛏️ Моды Minecraft»</b> или открывай весь хаб по кнопкам ниже 👇',
    ].join('\n');
  }

  if (norm === 'throne_rush') {
    return [
      '⚡ <b>НАВАЙБКОЖЕНО · ВОЙНА ЗА ТРОН (#2)</b>',
      '',
      `Привет${namePart}! Защити цитадель от красной орды из 350+ врагов: собирай золото, строй башни с лучниками и руби боссов — <b>без рекламы и доната</b> ⚔️`,
      '',
      '🎮 <b>Запуск в 1 тап</b> — изометрический 3D 60 FPS прямо в Telegram',
      '🧱 <b>Внутри хаба</b> — также «Мост из рекламы» и раздел <b>Модов Minecraft</b>!',
      '',
      'Жми <b>«⚔️ Война за трон»</b> ниже и защити трон 👇',
    ].join('\n');
  }

  if (norm === 'bridge_rush') {
    return [
      '⚡ <b>НАВАЙБКОЖЕНО · МОСТ ИЗ РЕКЛАМЫ</b>',
      '',
      `Привет${namePart}! Та самая игра с синими воротами ×2, шинами 271, пушками и мега-боссами — <b>без рекламы и доната</b> 🔥`,
      '',
      '🎮 <b>Запуск в 1 тап</b> — 3D 60 FPS прямо в Telegram, прокачка отряда и рекорды',
      '⚔️ <b>А ещё внутри хаба</b> — новая 3D-игра «Война за трон» и раздел <b>Модов Minecraft</b>!',
      '',
      'Жми <b>«🎮 Мост из рекламы»</b> ниже и погнали бить рекорд 👇',
    ].join('\n');
  }

  return [
    '⚡ <b>НАВАЙБКОЖЕНО · ИГРЫ + МОДЫ MINECRAFT</b>',
    '',
    `Привет${namePart}! Это официальный бот канала <b>${CHANNEL_HANDLE}</b> — здесь выходят игры и моды Minecraft по идеям подписчиков.`,
    '',
    '⚔️ <b>Война за трон (#2)</b> — 3D-защита цитадели: башни лучников, море врагов и боссы',
    '🎮 <b>Мост из рекламы (#1)</b> — синие ворота ×2, шины 271, пушки и мега-боссы',
    '⛏️ <b>Моды Minecraft</b> — Java &amp; Bedrock, версии, гайды и голосование за новые моды',
    '',
    'Открывай хаб или нужную игру одной кнопкой ниже 👇',
  ].join('\n');
}

function parseCommand(text) {
  if (typeof text !== 'string') {
    return { command: '', payload: '' };
  }
  const trimmed = text.trim();
  if (!trimmed.startsWith('/')) {
    return { command: '', payload: '' };
  }
  const match = trimmed.match(/^\/([a-zA-Z0-9_]+)(?:@([a-zA-Z0-9_]+))?(?:\s+([\s\S]*))?$/);
  if (!match) {
    return { command: '', payload: '' };
  }
  const targetBot = match[2] ? `@${match[2].toLowerCase()}` : '';
  if (targetBot && targetBot !== BOT_HANDLE.toLowerCase()) {
    return { command: '', payload: '' };
  }
  return {
    command: `/${match[1].toLowerCase()}`,
    payload: (match[3] || '').trim(),
  };
}

async function handleStart(botToken, chatId, firstName, payload) {
  const hubBase = getHubBaseUrl();
  const coverUrl = `${hubBase}/hub_assets/botfather_640x360.png`;
  const caption = buildStartCaption(firstName, payload);
  const replyMarkup = buildMainKeyboard(hubBase);

  const photoRes = await callTelegram(botToken, 'sendPhoto', {
    chat_id: chatId,
    photo: coverUrl,
    caption,
    parse_mode: 'HTML',
    reply_markup: replyMarkup,
  });

  if (photoRes.ok) {
    return;
  }

  console.error('[telegram-webhook] sendPhoto failed, falling back to sendMessage:', photoRes.status, photoRes.data && photoRes.data.description);
  await callTelegram(botToken, 'sendMessage', {
    chat_id: chatId,
    text: caption,
    parse_mode: 'HTML',
    disable_web_page_preview: true,
    reply_markup: replyMarkup,
  });
}

async function handleGames(botToken, chatId) {
  const hubBase = getHubBaseUrl();
  const text = [
    '🎮 <b>ИГРЫ КАНАЛА НАВАЙБКОЖЕНО</b>',
    '',
    '⚔️ <b>Выпуск #2: «Война за трон»</b> — изометрическая 3D-защита цитадели: башни лучников, море из 350+ красных врагов и Алый Босс.',
    '🔥 <b>Выпуск #1: «Мост из рекламы»</b> — синие ворота ×2, шины 271, пушки, прокачка отряда и 3 мега-босса в 3D 60 FPS.',
    '🗳️ Голосуй прямо в хабе, какую игру пилим в следующем выпуске!',
  ].join('\n');

  await callTelegram(botToken, 'sendMessage', {
    chat_id: chatId,
    text,
    parse_mode: 'HTML',
    disable_web_page_preview: true,
    reply_markup: {
      inline_keyboard: [
        [
          {
            text: '⚔️ Война за трон',
            web_app: { url: `${hubBase}/?startapp=throne_rush` },
          },
          {
            text: '🎮 Мост из рекламы',
            web_app: { url: `${hubBase}/?startapp=bridge_rush` },
          },
        ],
        [
          {
            text: '⚡ Открыть весь хаб (Игры)',
            web_app: { url: `${hubBase}/?startapp=games` },
          },
        ],
      ],
    },
  });
}

async function handleMods(botToken, chatId) {
  const hubBase = getHubBaseUrl();
  const text = [
    '⛏️ <b>МОДЫ MINECRAFT · НАВАЙБКОЖЕНО</b>',
    '',
    '🧱 Моды по идеям подписчиков для <b>Java &amp; Bedrock (1.20.1 – 1.21.4)</b> — скачивание <code>.jar</code> / <code>.mcaddon</code>, пошаговые гайды установки и голосование за следующий мод!',
    '',
    'Жми кнопку ниже, чтобы сразу открыть вкладку модов 👇',
  ].join('\n');

  await callTelegram(botToken, 'sendMessage', {
    chat_id: chatId,
    text,
    parse_mode: 'HTML',
    disable_web_page_preview: true,
    reply_markup: {
      inline_keyboard: [
        [
          {
            text: '⛏️ Открыть Моды Minecraft',
            web_app: { url: `${hubBase}/?startapp=mods` },
          },
        ],
        [
          {
            text: `📢 Канал ${CHANNEL_HANDLE}`,
            url: CHANNEL_URL,
          },
          {
            text: '💡 Предложить мод',
            callback_data: 'suggest_idea',
          },
        ],
      ],
    },
  });
}

async function handleHelpOrIdea(botToken, chatId, isIdeaCommand) {
  const hubBase = getHubBaseUrl();
  const lines = isIdeaCommand
    ? [
        '💡 <b>ПРЕДЛОЖИТЬ ИДЕЮ ИГРЫ ИЛИ МОДА</b>',
        '',
        `Есть крутая идея для мини-игры в Telegram или мода для Minecraft? Кидай её в комментарии на канале <b>${CHANNEL_HANDLE}</b> — лучшие идеи попадают в ролики и прямо в этот хаб!`,
        '',
        '<b>Команды бота:</b>',
        '/start — открыть главное меню и хаб',
        '/games — игры канала',
        '/mods — вкладка модов Minecraft',
        '/idea — предложить идею игры или мода',
        '/help — справка по командам',
      ]
    : [
        '⚡ <b>КОМАНДЫ БОТА НАВАЙБКОЖЕНО</b>',
        '',
        '/start — главное меню и запуск хаба',
        '/games — игры канала (Война за трон, Мост из рекламы и новые выпуски)',
        '/mods — вкладка модов Minecraft (Java &amp; Bedrock)',
        '/idea — куда скинуть свою идею игры или мода',
        '/help — показать эту справку',
        '',
        `Идеи для новых выпусков принимаем в комментариях канала <b>${CHANNEL_HANDLE}</b> 👇`,
      ];

  await callTelegram(botToken, 'sendMessage', {
    chat_id: chatId,
    text: lines.join('\n'),
    parse_mode: 'HTML',
    disable_web_page_preview: true,
    reply_markup: {
      inline_keyboard: [
        [
          {
            text: `📢 Предложить идею в ${CHANNEL_HANDLE}`,
            url: CHANNEL_URL,
          },
        ],
        [
          {
            text: '⚡ ОТКРЫТЬ ХАБ (ИГРЫ + МОДЫ)',
            web_app: { url: `${hubBase}/` },
          },
        ],
      ],
    },
  });
}

async function handleCallbackQuery(botToken, callbackQuery) {
  const hubBase = getHubBaseUrl();
  const cbId = callbackQuery.id;
  const data = String(callbackQuery.data || '');
  const chatId =
    (callbackQuery.message && callbackQuery.message.chat && callbackQuery.message.chat.id) ||
    (callbackQuery.from && callbackQuery.from.id);

  if (data === 'suggest_idea') {
    await callTelegram(botToken, 'answerCallbackQuery', {
      callback_query_id: cbId,
      text: `Ждём твою идею в ${CHANNEL_HANDLE}!`,
    });

    if (chatId) {
      const text = [
        '💡 <b>КАК ПРЕДЛОЖИТЬ ИДЕЮ ИГРЫ ИЛИ МОДА MINECRAFT</b>',
        '',
        `Переходи в наш канал <b>${CHANNEL_HANDLE}</b> и пиши идею в комментариях под последним постом — самые залайканные идеи мы собираем в коде и добавляем в Хаб!`,
        '',
        '🎮 Мини-игры прямо в Telegram',
        '⛏️ Моды Minecraft (Java / Bedrock)',
      ].join('\n');

      await callTelegram(botToken, 'sendMessage', {
        chat_id: chatId,
        text,
        parse_mode: 'HTML',
        disable_web_page_preview: true,
        reply_markup: {
          inline_keyboard: [
            [
              {
                text: `📢 Написать идею в ${CHANNEL_HANDLE}`,
                url: CHANNEL_URL,
              },
            ],
            [
              {
                text: '⚡ Открыть хаб (Игры + Моды)',
                web_app: { url: `${hubBase}/` },
              },
            ],
          ],
        },
      });
    }
    return;
  }

  if (cbId) {
    await callTelegram(botToken, 'answerCallbackQuery', {
      callback_query_id: cbId,
    });
  }
}

module.exports = async function handler(req, res) {
  const botToken = (process.env.BOT_TOKEN || '').trim();
  const webhookSecret = (process.env.WEBHOOK_SECRET || '').trim();
  const method = String(req.method || 'GET').toUpperCase();

  if (method === 'GET') {
    return sendJson(res, 200, {
      ok: true,
      bot: BOT_HANDLE,
      configured: Boolean(botToken),
      hasSecret: Boolean(webhookSecret),
    });
  }

  if (method !== 'POST') {
    return sendJson(
      res,
      405,
      { ok: false, error: 'Method Not Allowed' },
      { Allow: 'GET, POST' }
    );
  }

  if (webhookSecret) {
    const headerVal = req.headers && req.headers['x-telegram-bot-api-secret-token'];
    const receivedSecret = Array.isArray(headerVal) ? headerVal[0] : headerVal;
    if (!receivedSecret || !timingSafeEqualStr(receivedSecret, webhookSecret)) {
      return sendJson(res, 401, { ok: false, error: 'Unauthorized' });
    }
  }

  if (!botToken) {
    console.error('[telegram-webhook] BOT_TOKEN environment variable is not configured');
    return sendJson(res, 500, { ok: false, error: 'BOT_TOKEN is not configured' });
  }

  let update;
  try {
    update = await readUpdateBody(req);
  } catch (err) {
    console.error('[telegram-webhook] Failed to parse update JSON');
    return sendJson(res, 200, { ok: true });
  }

  try {
    if (update && update.callback_query) {
      await handleCallbackQuery(botToken, update.callback_query);
    } else if (update && update.message && update.message.chat && update.message.chat.id) {
      const chatId = update.message.chat.id;
      const firstName = update.message.from && update.message.from.first_name;
      const { command, payload } = parseCommand(update.message.text);

      if (command === '/start' || command === '/hub' || command === '/menu') {
        await handleStart(botToken, chatId, firstName, payload);
      } else if (command === '/games') {
        await handleGames(botToken, chatId);
      } else if (command === '/mods') {
        await handleMods(botToken, chatId);
      } else if (command === '/help') {
        await handleHelpOrIdea(botToken, chatId, false);
      } else if (command === '/idea') {
        await handleHelpOrIdea(botToken, chatId, true);
      }
    }
  } catch (err) {
    console.error('[telegram-webhook] Update processing error:', err && err.message ? err.message : err);
  }

  return sendJson(res, 200, { ok: true });
};
