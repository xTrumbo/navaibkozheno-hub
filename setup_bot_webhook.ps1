<#
.SYNOPSIS
    Регистрирует Telegram Webhook на Vercel (/api/telegram) и меню команд для @navaibkozheno_bot.

.DESCRIPTION
    Windows PowerShell 5.1+ скрипт одноразовой настройки бота.
    НЕ сохраняет токен или секрет на диск и не модифицирует файлы репозитория.

.EXAMPLE
    .\setup_bot_webhook.ps1 -BotToken "123456:ABC..."

.EXAMPLE
    .\setup_bot_webhook.ps1 -BotToken "123456:ABC..." -Secret "my-random-webhook-secret"
#>

param(
    [Parameter(Mandatory = $true)]
    [ValidateNotNullOrEmpty()]
    [string]$BotToken,

    [Parameter(Mandatory = $false)]
    [string]$Secret = "",

    [Parameter(Mandatory = $false)]
    [ValidateNotNullOrEmpty()]
    [string]$WebhookUrl = "https://navaibkozheno-hub.vercel.app/api/telegram"
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

# Windows PowerShell 5.1 defaults to older TLS; enforce TLS 1.2 for api.telegram.org
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$cleanToken = $BotToken.Trim()
$cleanSecret = $Secret.Trim()
$cleanWebhookUrl = $WebhookUrl.Trim()

function Invoke-TelegramApi {
    param(
        [Parameter(Mandatory = $true)]
        [string]$Method,

        [Parameter(Mandatory = $false)]
        [hashtable]$Body = $null
    )

    $uri = "https://api.telegram.org/bot$cleanToken/$Method"
    try {
        if ($null -ne $Body) {
            $json = $Body | ConvertTo-Json -Depth 6 -Compress
            $bytes = [System.Text.Encoding]::UTF8.GetBytes($json)
            return Invoke-RestMethod `
                -Uri $uri `
                -Method Post `
                -ContentType "application/json; charset=utf-8" `
                -Body $bytes
        } else {
            return Invoke-RestMethod -Uri $uri -Method Get
        }
    } catch {
        # Never print URI/token in error output
        $msg = $_.Exception.Message
        throw "Telegram API '$Method' failed: $msg"
    }
}

Write-Host ""
Write-Host "==============================================================" -ForegroundColor DarkGray
Write-Host "  НАВАЙБКОЖЕНО · Настройка Webhook и команд @navaibkozheno_bot" -ForegroundColor Green
Write-Host "==============================================================" -ForegroundColor DarkGray
Write-Host "Webhook URL: $cleanWebhookUrl"
if (-not [string]::IsNullOrWhiteSpace($cleanSecret)) {
    Write-Host "Secret Token: включён (x-telegram-bot-api-secret-token)" -ForegroundColor Cyan
} else {
    Write-Host "Secret Token: не задан (опционально)" -ForegroundColor Yellow
}

# 1. Register Webhook
Write-Host ""
Write-Host "[1/3] Регистрация webhook (setWebhook)..." -ForegroundColor White
$webhookBody = @{
    url             = $cleanWebhookUrl
    allowed_updates = @("message", "callback_query")
}
if (-not [string]::IsNullOrWhiteSpace($cleanSecret)) {
    $webhookBody["secret_token"] = $cleanSecret
}
$setWebhookRes = Invoke-TelegramApi -Method "setWebhook" -Body $webhookBody
if ($setWebhookRes.ok) {
    Write-Host "  OK: $($setWebhookRes.description)" -ForegroundColor Green
} else {
    throw "setWebhook returned ok=false: $($setWebhookRes | ConvertTo-Json -Compress)"
}

# 2. Configure Bot Commands Menu
Write-Host ""
Write-Host "[2/3] Настройка меню команд (setMyCommands)..." -ForegroundColor White
$commandsBody = @{
    commands = @(
        @{ command = "start"; description = "Открыть хаб" }
        @{ command = "games"; description = "Игры канала" }
        @{ command = "mods";  description = "Моды Minecraft" }
        @{ command = "idea";  description = "Предложить идею" }
    )
}
$setCmdRes = Invoke-TelegramApi -Method "setMyCommands" -Body $commandsBody
if ($setCmdRes.ok) {
    Write-Host "  OK: меню команд (/start, /games, /mods, /idea) обновлено." -ForegroundColor Green
} else {
    throw "setMyCommands returned ok=false: $($setCmdRes | ConvertTo-Json -Compress)"
}

# 3. Verify via getWebhookInfo
Write-Host ""
Write-Host "[3/3] Проверка статуса (getWebhookInfo)..." -ForegroundColor White
$infoRes = Invoke-TelegramApi -Method "getWebhookInfo"
$info = $infoRes.result

Write-Host "  url:                  $($info.url)"
Write-Host "  pending_update_count: $($info.pending_update_count)"
Write-Host "  max_connections:      $($info.max_connections)"
if ($info.PSObject.Properties.Match("allowed_updates").Count -gt 0 -and $null -ne $info.allowed_updates) {
    Write-Host "  allowed_updates:      $($info.allowed_updates -join ', ')"
}
if ($info.PSObject.Properties.Match("last_error_message").Count -gt 0 -and -not [string]::IsNullOrWhiteSpace($info.last_error_message)) {
    Write-Host "  last_error_message:   $($info.last_error_message)" -ForegroundColor Yellow
} else {
    Write-Host "  last_error_message:   (нет ошибок)" -ForegroundColor Green
}

Write-Host ""
Write-Host "Готово! Убедитесь, что в Vercel (Settings -> Environment Variables) заданы:" -ForegroundColor Cyan
Write-Host "  - BOT_TOKEN"
if (-not [string]::IsNullOrWhiteSpace($cleanSecret)) {
    Write-Host "  - WEBHOOK_SECRET (такой же, как параметр -Secret)"
}
Write-Host "Проверка эндпоинта: $cleanWebhookUrl" -ForegroundColor DarkGray
Write-Host ""
