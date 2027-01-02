"""
Generate Episode #2 ("ВОЙНА ЗА ТРОН" / Throne Rush) promo & Hub assets:
  1. hub_assets/card_throne_rush.png (960x540 RGB, 16:9):
     - Live-3D split-composite mode when 2 real gameplay screenshots are supplied via
       --shot1 / --shot2 (matching card_bridge_rush.png's angled #C6FF2E slash showcase!).
     - High-craft isometric 3D vector citadel-siege showcase fallback when live screenshots
       are not yet passed (sunlit sandy plateau #E7CFAF, Royal Keep w/ golden crown,
       grand white staircase, 2 blue 3x3 archer towers raining golden arrows, glowing "25"
       build pad, Royal King magnetizing gold coins, and a massive crimson horde + Boss!).
  2. episode_02_throne_rush/comment_sticker_artem_king.png (1020x360 RGBA):
     - Transparent RGBA Brutal TG Minimal + Acid Lime (#C6FF2E) comment-reply sticker for
       @artem_king ("сделай ту самую игру из рекламы с королём, золотыми монетами и толпой
       красных челиков") with crisp vector golden crown avatar and zero emoji-tofu boxes.

Rendered at 2x supersampling (LANCZOS downsample) using Pillow + NumPy and Windows fonts.
"""

from __future__ import annotations

import argparse
import math
import os
from pathlib import Path
from typing import Sequence

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFilter, ImageFont

HUB_ASSETS_DIR = Path(__file__).resolve().parent
ROOT_DIR = HUB_ASSETS_DIR.parent
EP02_DIR = ROOT_DIR / "episode_02_throne_rush"
FONTS_DIR = Path(r"C:\Windows\Fonts")

FONT_SEGOE_SEMI = str(FONTS_DIR / "seguisb.ttf")
FONT_SEGOE_BOLD = str(FONTS_DIR / "segoeuib.ttf")
FONT_SEGOE_BLACK = str(FONTS_DIR / "seguibl.ttf")
FONT_CONSOLAS_BOLD = str(FONTS_DIR / "consolab.ttf")

# Brand Palette — Brutal TG Minimal + Throne Rush Royal Citadel Colors
BG_DARK = (10, 10, 13)         # #0A0A0D
SURFACE = (20, 21, 26)         # #14151A
BORDER = (36, 38, 48)          # #242630
LIME = (198, 255, 46)          # #C6FF2E acid lime
LIME_INK = (10, 12, 16)        # #0A0C10
WHITE = (250, 252, 255)        # #FAFCFF
SLATE = (165, 175, 190)        # #A5AFBE

SAND_TOP = (231, 207, 175)     # #E7CFAF courtyard plateau
SAND_VALLEY = (208, 178, 142)  # lower valley floor
PARAPET = (212, 172, 114)      # warm ochre battlements
TERRACOTTA = (138, 109, 91)    # #8A6D5B cliff rock
TERRACOTTA_DK = (96, 72, 60)   # cliff shadow
ROYAL_BLUE = (32, 118, 245)    # king & archer blue
ROYAL_DARK = (18, 70, 172)
GOLD = (255, 204, 46)          # #FFCC2E royal gold / coins
GOLD_HI = (255, 244, 172)
CRIMSON = (232, 36, 62)        # crimson horde
CRIMSON_DK = (152, 18, 38)
CRIMSON_HI = (255, 92, 112)

TARGET_W, TARGET_H = 960, 540
SCALE = 2
W, H = TARGET_W * SCALE, TARGET_H * SCALE


def load_font(path: str, size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(path, size)


def make_linear_gradient(
    width: int,
    height: int,
    stops: Sequence[tuple[float, tuple[int, int, int]]],
    angle_deg: float = 90.0,
) -> Image.Image:
    rad = math.radians(angle_deg)
    cos_a, sin_a = math.cos(rad), math.sin(rad)
    xs = np.linspace(0.0, 1.0, width, dtype=np.float32)[None, :]
    ys = np.linspace(0.0, 1.0, height, dtype=np.float32)[:, None]
    proj = (xs - 0.5) * cos_a + (ys - 0.5) * sin_a
    p_min, p_max = float(proj.min()), float(proj.max())
    t = (proj - p_min) / max(p_max - p_min, 1e-6)
    pos = np.array([s[0] for s in stops], dtype=np.float32)
    cols = np.array([s[1] for s in stops], dtype=np.float32)
    out = np.zeros((height, width, 3), dtype=np.float32)
    for c in range(3):
        out[:, :, c] = np.interp(t, pos, cols[:, c])
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), mode="RGB")


def make_radial_glow(
    width: int,
    height: int,
    cx: float,
    cy: float,
    rx: float,
    ry: float,
    color: tuple[int, int, int],
    peak_alpha: float,
    power: float = 2.0,
) -> Image.Image:
    xs = (np.arange(width, dtype=np.float32)[None, :] - cx) / max(rx, 1.0)
    ys = (np.arange(height, dtype=np.float32)[:, None] - cy) / max(ry, 1.0)
    dist = np.sqrt(xs * xs + ys * ys)
    falloff = np.clip(1.0 - dist, 0.0, 1.0) ** power
    alpha = np.clip(falloff * peak_alpha * 255.0, 0, 255).astype(np.uint8)
    arr = np.zeros((height, width, 4), dtype=np.uint8)
    arr[:, :, 0] = color[0]
    arr[:, :, 1] = color[1]
    arr[:, :, 2] = color[2]
    arr[:, :, 3] = alpha
    return Image.fromarray(arr, mode="RGBA")


def paste_radial_glow(
    canvas: Image.Image,
    cx: float,
    cy: float,
    rx: float,
    ry: float,
    color: tuple[int, int, int],
    peak_alpha: float,
    power: float = 2.0,
) -> None:
    x0 = max(0, int(cx - rx - 2))
    y0 = max(0, int(cy - ry - 2))
    x1 = min(canvas.width, int(cx + rx + 2))
    y1 = min(canvas.height, int(cy + ry + 2))
    if x1 <= x0 or y1 <= y0:
        return
    patch = make_radial_glow(x1 - x0, y1 - y0, cx - x0, cy - y0, rx, ry, color, peak_alpha, power=power)
    canvas.alpha_composite(patch, dest=(x0, y0))


def draw_pill(
    canvas: Image.Image,
    bbox: tuple[int, int, int, int],
    radius: int,
    fill_rgba: tuple[int, int, int, int] | None = None,
    border_rgba: tuple[int, int, int, int] | None = None,
    border_width: int = 4,
    glow_color: tuple[int, int, int] | None = None,
    glow_radius: int = 0,
    glow_alpha: float = 0.35,
) -> None:
    x0, y0, x1, y1 = bbox
    pad = max(glow_radius * 3, border_width + 6, 12)
    rx0, ry0 = max(0, x0 - pad), max(0, y0 - pad)
    rx1, ry1 = min(canvas.width, x1 + pad), min(canvas.height, y1 + pad)
    rw, rh = rx1 - rx0, ry1 - ry0
    lx0, ly0, lx1, ly1 = x0 - rx0, y0 - ry0, x1 - rx0, y1 - ry0

    outer_mask = Image.new("L", (rw, rh), 0)
    ImageDraw.Draw(outer_mask).rounded_rectangle((lx0, ly0, lx1, ly1), radius=radius, fill=255)

    if glow_radius > 0 and glow_color is not None:
        glow = Image.new("RGBA", (rw, rh), (*glow_color, 255))
        gmask = outer_mask.filter(ImageFilter.GaussianBlur(glow_radius))
        gmask = gmask.point(lambda p: int(min(255, p * glow_alpha)))
        glow.putalpha(gmask)
        canvas.alpha_composite(glow, dest=(rx0, ry0))

    if fill_rgba is not None:
        fl = Image.new("RGBA", (rw, rh), (0, 0, 0, 0))
        ImageDraw.Draw(fl).rounded_rectangle((lx0, ly0, lx1, ly1), radius=radius, fill=fill_rgba)
        canvas.alpha_composite(fl, dest=(rx0, ry0))

    if border_rgba is not None and border_width > 0:
        inner_mask = Image.new("L", (rw, rh), 0)
        ImageDraw.Draw(inner_mask).rounded_rectangle(
            (lx0 + border_width, ly0 + border_width, lx1 - border_width, ly1 - border_width),
            radius=max(1, radius - border_width),
            fill=255,
        )
        ring = ImageChops.subtract(outer_mask, inner_mask)
        bl = Image.new("RGBA", (rw, rh), (*border_rgba[:3], 255))
        a_scale = border_rgba[3] / 255.0
        bl.putalpha(ring.point(lambda p: int(p * a_scale)))
        canvas.alpha_composite(bl, dest=(rx0, ry0))


def quad_bezier(
    p0: tuple[float, float], p1: tuple[float, float], p2: tuple[float, float], steps: int = 18
) -> list[tuple[float, float]]:
    pts = []
    for i in range(steps + 1):
        t = i / steps
        mt = 1.0 - t
        x = mt * mt * p0[0] + 2.0 * mt * t * p1[0] + t * t * p2[0]
        y = mt * mt * p0[1] + 2.0 * mt * t * p1[1] + t * t * p2[1]
        pts.append((x, y))
    return pts


def wrap_text(
    text: str, font: ImageFont.FreeTypeFont, max_width: float, draw: ImageDraw.ImageDraw
) -> list[str]:
    words = text.split()
    lines: list[str] = []
    cur: list[str] = []
    for w in words:
        trial = " ".join(cur + [w])
        if cur and draw.textlength(trial, font=font) > max_width:
            lines.append(" ".join(cur))
            cur = [w]
        else:
            cur.append(w)
    if cur:
        lines.append(" ".join(cur))
    return lines


def draw_crown_vector(
    draw: ImageDraw.ImageDraw,
    cx: float,
    cy: float,
    w: float,
    h: float,
    fill: tuple[int, int, int, int] = (*GOLD, 255),
    outline: tuple[int, int, int, int] = (74, 42, 6, 255),
    outline_w: int = 3,
    gem_color: tuple[int, int, int, int] | None = (*LIME, 255),
) -> None:
    """Crisp 3-peak Royal Crown vector geometry (ZERO emoji!)."""
    x0, x1 = cx - w / 2, cx + w / 2
    y_bot = cy + h / 2
    y_top = cy - h / 2
    y_mid = cy + h * 0.04
    pts = [
        (x0 + w * 0.10, y_bot),
        (x0, y_top + h * 0.16),
        (x0 + w * 0.28, y_mid),
        (cx, y_top),
        (x1 - w * 0.28, y_mid),
        (x1, y_top + h * 0.16),
        (x1 - w * 0.10, y_bot),
    ]
    draw.polygon(pts, fill=fill)
    draw.line(pts + [pts[0]], fill=outline, width=outline_w)
    # Base band
    band_h = h * 0.22
    draw.rounded_rectangle(
        (x0 + w * 0.09, y_bot - band_h, x1 - w * 0.09, y_bot),
        radius=max(2, int(band_h * 0.35)),
        fill=(232, 168, 24, 255),
        outline=outline,
        width=max(2, outline_w - 1),
    )
    # Crown peak pearls & center gem
    r_p = max(2.5, w * 0.065)
    for px, py in [(x0, y_top + h * 0.14), (cx, y_top - r_p * 0.2), (x1, y_top + h * 0.14)]:
        draw.ellipse((px - r_p, py - r_p, px + r_p, py + r_p), fill=(*GOLD_HI, 255), outline=outline, width=max(1, outline_w - 1))
    if gem_color is not None:
        gr = max(2.5, w * 0.075)
        draw.ellipse((cx - gr, y_bot - band_h * 0.5 - gr * 0.7, cx + gr, y_bot - band_h * 0.5 + gr * 0.7), fill=gem_color)


def draw_gold_coin(draw: ImageDraw.ImageDraw, cx: float, cy: float, r: float, squash: float = 0.78) -> None:
    """Crisp vector golden coin disc (replaces emoji coin!)."""
    rx = r
    ry = r * squash
    draw.ellipse((cx - rx, cy - ry + r * 0.16, cx + rx, cy + ry + r * 0.16), fill=(166, 108, 12, 255))
    draw.ellipse((cx - rx, cy - ry, cx + rx, cy + ry), fill=(*GOLD, 255), outline=(120, 74, 8, 255), width=max(2, int(r * 0.15)))
    draw.ellipse((cx - rx * 0.68, cy - ry * 0.68, cx + rx * 0.68, cy + ry * 0.68), fill=(255, 228, 104, 255), outline=(210, 148, 22, 255), width=max(1, int(r * 0.08)))
    # Crisp vertical royal gleam bar inside coin
    bw = max(2, rx * 0.18)
    bh = ry * 0.42
    draw.rounded_rectangle((cx - bw, cy - bh, cx + bw, cy + bh), radius=max(1, int(bw * 0.5)), fill=(255, 250, 205, 240))


def apply_brutal_card_frame(canvas: Image.Image, pill_text: str = "3D LIVE") -> None:
    """
    Consistent Brutal TG Minimal frame matching card_bridge_rush.png:
    subtle top/bottom edge scrim, crisp #242630 border, Acid-Lime #C6FF2E corner brackets,
    and top-right solid #C6FF2E "3D LIVE" badge (leaving top-left & bottom-left clean for Hub HTML!).
    """
    S = SCALE

    ys = np.linspace(0.0, 1.0, H, dtype=np.float32)[:, None]
    bot_a = np.clip((ys - 0.78) / 0.22, 0.0, 1.0) ** 1.8 * 0.36
    top_a = np.clip((0.16 - ys) / 0.16, 0.0, 1.0) ** 1.8 * 0.28
    a = np.clip(np.maximum(bot_a, top_a) * 255.0, 0, 255).astype(np.uint8)
    vig = np.zeros((H, W, 4), dtype=np.uint8)
    vig[:, :, 0] = BG_DARK[0]
    vig[:, :, 1] = BG_DARK[1]
    vig[:, :, 2] = BG_DARK[2]
    vig[:, :, 3] = np.repeat(a, W, axis=1)
    canvas.alpha_composite(Image.fromarray(vig, mode="RGBA"))

    d = ImageDraw.Draw(canvas, "RGBA")
    pad = 12 * S
    d.rectangle((0, 0, W - 1, H - 1), outline=(*BORDER, 255), width=3 * S)
    arm = 18 * S
    th = 3 * S
    col = (*LIME, 225)
    x0, y0, x1, y1 = pad, pad, W - pad, H - pad
    d.line([(x0, y0 + arm), (x0, y0), (x0 + arm, y0)], fill=col, width=th)
    d.line([(x1 - arm, y0), (x1, y0), (x1, y0 + arm)], fill=col, width=th)
    d.line([(x0, y1 - arm), (x0, y1), (x0 + arm, y1)], fill=col, width=th)
    d.line([(x1 - arm, y1), (x1, y1), (x1, y1 - arm)], fill=col, width=th)

    # Top-right solid Acid-Lime "3D LIVE" badge
    f_pill = load_font(FONT_SEGOE_BLACK, 20 * S)
    tw = ImageDraw.Draw(canvas).textlength(pill_text, font=f_pill)
    pill_w = int(tw + 22 * S + 42 * S)
    pill_h = 44 * S
    px1 = W - 26 * S
    px0 = px1 - pill_w
    py0 = 24 * S
    py1 = py0 + pill_h

    draw_pill(
        canvas,
        (px0, py0, px1, py1),
        radius=13 * S,
        fill_rgba=(*LIME, 255),
        border_rgba=(232, 255, 142, 255),
        border_width=2 * S,
        glow_color=LIME,
        glow_radius=14 * S,
        glow_alpha=0.42,
    )
    pd = ImageDraw.Draw(canvas, "RGBA")
    dcx = px0 + 21 * S
    dcy = (py0 + py1) // 2
    pd.ellipse((dcx - 6 * S, dcy - 6 * S, dcx + 6 * S, dcy + 6 * S), fill=(*LIME_INK, 255))
    pd.text((px0 + 36 * S, dcy - 1 * S), pill_text, font=f_pill, fill=(*LIME_INK, 255), anchor="lm")


# =============================================================================
# ASSET 1: Transparent RGBA Brutal TG Minimal + Lime Comment Sticker (@artem_king)
# =============================================================================
def build_comment_sticker_artem_king() -> Path:
    """
    1020x360 transparent RGBA Brutal TG Minimal + Acid Lime (#C6FF2E) comment-reply sticker
    for Episode #2 ("ВОЙНА ЗА ТРОН"):
      Header: Ответить на комментарий пользователя @artem_king
      Body:   сделай ту самую игру из рекламы с королём, золотыми монетами и толпой красных челиков
    """
    S = 2
    target_w, target_h = 1020, 360
    cw, ch = target_w * S, target_h * S

    canvas = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))

    bx0 = 46 * S
    by0 = 48 * S
    bx1 = (target_w - 46) * S
    by1 = 276 * S
    radius = 26 * S

    # Bubble silhouette + silky bezier bottom-left speech tail
    bubble_mask = Image.new("L", (cw, ch), 0)
    md = ImageDraw.Draw(bubble_mask)
    md.rounded_rectangle((bx0, by0, bx1, by1), radius=radius, fill=255)

    tail_left = quad_bezier((bx0 + 16 * S, by1 - 22 * S), (bx0 + 14 * S, by1 + 4 * S), (bx0 + 10 * S, by1 + 19 * S), steps=14)
    tail_tip = quad_bezier((bx0 + 10 * S, by1 + 19 * S), (bx0 + 9 * S, by1 + 26 * S), (bx0 + 17 * S, by1 + 22 * S), steps=10)
    tail_right = quad_bezier((bx0 + 17 * S, by1 + 22 * S), (bx0 + 38 * S, by1 + 11 * S), (bx0 + 62 * S, by1 - 1 * S), steps=14)
    md.polygon(tail_left + tail_tip[1:] + tail_right[1:] + [(bx0 + 50 * S, by1 - 22 * S)], fill=255)

    # Subtle Acid-Lime ambient outer aura + crisp deep drop shadow (both fade to alpha=0 before canvas edges!)
    lime_glow_mask = bubble_mask.filter(ImageFilter.GaussianBlur(10 * S)).point(lambda p: int(p * 0.22))
    lime_glow_layer = Image.new("RGBA", (cw, ch), (*LIME, 255))
    lime_glow_layer.putalpha(lime_glow_mask)
    canvas.alpha_composite(lime_glow_layer)

    sh_mask = ImageChops.offset(bubble_mask.point(lambda p: int(p * 0.42)), 0, 10 * S).filter(ImageFilter.GaussianBlur(14 * S))
    sh_layer = Image.new("RGBA", (cw, ch), (4, 5, 10, 255))
    sh_layer.putalpha(sh_mask)
    canvas.alpha_composite(sh_layer)

    # Brutal TG Minimal dark surface fill (#111218 -> #161820 subtle vertical gradient)
    bg_grad = make_linear_gradient(cw, ch, [(0.0, (22, 24, 32)), (1.0, (12, 13, 18))], angle_deg=90.0).convert("RGBA")
    bg_grad.putalpha(bubble_mask)
    canvas.alpha_composite(bg_grad)

    # Razor-sharp 3px Acid Neon Lime (#C6FF2E) border hugging the full bubble + speech tail!
    eroded = bubble_mask.filter(ImageFilter.MinFilter(7))  # ~3px at 2x
    border_ring = ImageChops.subtract(bubble_mask, eroded)
    border_layer = Image.new("RGBA", (cw, ch), (*LIME, 255))
    border_layer.putalpha(border_ring)
    canvas.alpha_composite(border_layer)

    # Left Circular Royal Avatar for @artem_king (vertically centered inside card!)
    av_r = 46 * S
    av_cx = bx0 + 36 * S + av_r
    av_cy = (by0 + by1) // 2
    av_d = av_r * 2
    av_grad = make_linear_gradient(
        av_d,
        av_d,
        [(0.0, (36, 136, 255)), (0.55, (24, 78, 198)), (1.0, (18, 34, 92))],
        angle_deg=135.0,
    ).convert("RGBA")
    av_mask = Image.new("L", (av_d, av_d), 0)
    ImageDraw.Draw(av_mask).ellipse((0, 0, av_d - 1, av_d - 1), fill=255)
    gloss = Image.new("RGBA", (av_d, av_d), (0, 0, 0, 0))
    ImageDraw.Draw(gloss).ellipse(
        (-int(av_d * 0.1), -int(av_d * 0.45), int(av_d * 1.1), int(av_d * 0.50)),
        fill=(255, 255, 255, 44),
    )
    av_grad.alpha_composite(gloss)
    av_grad.putalpha(av_mask)
    canvas.alpha_composite(av_grad, dest=(av_cx - av_r, av_cy - av_r))

    draw = ImageDraw.Draw(canvas, "RGBA")
    draw.ellipse((av_cx - av_r, av_cy - av_r, av_cx + av_r, av_cy + av_r), outline=(*LIME, 245), width=3 * S)
    # Vector Golden Royal Crown centered inside avatar!
    draw_crown_vector(
        draw,
        av_cx,
        av_cy - 1 * S,
        w=48 * S,
        h=34 * S,
        fill=(*GOLD, 255),
        outline=(44, 24, 4, 255),
        outline_w=3 * S,
        gem_color=(*LIME, 255),
    )

    # Text column to the right of avatar — vertically centered cleanly inside the bubble!
    text_x = av_cx + av_r + 26 * S
    text_max_w = bx1 - 36 * S - text_x

    # Header line: "Ответить на комментарий пользователя @artem_king" (baseline-aligned!)
    header_prefix = "Ответить на комментарий пользователя "
    header_user = "@artem_king"
    f_header = load_font(FONT_SEGOE_SEMI, 23 * S)
    f_header_user = load_font(FONT_SEGOE_BLACK, 23 * S)
    total_hw = draw.textlength(header_prefix, font=f_header) + draw.textlength(header_user, font=f_header_user)
    if total_hw > text_max_w:
        sc = text_max_w / total_hw
        sz = max(18 * S, int(23 * S * sc))
        f_header = load_font(FONT_SEGOE_SEMI, sz)
        f_header_user = load_font(FONT_SEGOE_BLACK, sz)

    body_text = "сделай ту самую игру из рекламы с королём, золотыми монетами и толпой красных челиков"
    f_body = load_font(FONT_SEGOE_BOLD, 34 * S)
    lines = wrap_text(body_text, f_body, text_max_w, draw)
    line_step = 46 * S
    header_h = 34 * S
    block_h = header_h + 12 * S + len(lines) * line_step - 8 * S
    block_top = (by0 + by1 - block_h) / 2.0

    header_baseline = block_top + 26 * S
    draw.text((text_x, header_baseline), header_prefix, font=f_header, fill=(*SLATE, 255), anchor="ls")
    prefix_w = draw.textlength(header_prefix, font=f_header)
    draw.text((text_x + prefix_w, header_baseline), header_user, font=f_header_user, fill=(*LIME, 255), anchor="ls")

    body_y = block_top + header_h + 12 * S
    for i, line in enumerate(lines):
        draw.text((text_x, body_y + i * line_step), line, font=f_body, fill=(*WHITE, 255), anchor="lt")

    EP02_DIR.mkdir(parents=True, exist_ok=True)
    out_img = canvas.resize((target_w, target_h), Image.Resampling.LANCZOS)
    out_path = EP02_DIR / "comment_sticker_artem_king.png"
    out_img.save(out_path, format="PNG", optimize=True)
    return out_path


# =============================================================================
# ASSET 2A: Live 3D Split-Screen Composite Mode (once qa-core captures 3D shots!)
# =============================================================================
def crop_fill(img: Image.Image, crop_box: tuple[int, int, int, int], target_w: int, target_h: int) -> Image.Image:
    sub = img.crop(crop_box)
    sw, sh = sub.size
    scale = max(target_w / sw, target_h / sh)
    nw = int(round(sw * scale))
    nh = int(round(sh * scale))
    resized = sub.resize((nw, nh), Image.Resampling.LANCZOS)
    ox = (nw - target_w) // 2
    oy = (nh - target_h) // 2
    return resized.crop((ox, oy, ox + target_w, oy + target_h))


DEFAULT_LIVE_SHOT_DIRS = [
    Path(r"C:\Users\Macko\.gemini\antigravity\brain\c6dd1a99-54b7-4cc5-8794-97dcee015218"),
    Path(r"C:\Users\Macko\.gemini\antigravity\brain\547ca016-bbd0-4ff8-b0f4-dbd6b98ba517"),
]


def build_card_from_live_shots(
    shot1_path: Path,
    shot2_path: Path,
    crop1_y: tuple[float, float] = (0.185, 0.655),
    crop2_y: tuple[float, float] = (0.432, 0.890),
) -> Path:
    """
    Composite 2 live 3D Throne Rush v2 screenshots into an angled diagonal Acid-Lime (#C6FF2E)
    split showcase card (960x540), matching card_bridge_rush.png's visual language.
    Default crops match the ~1:1 pane aspect ratio (46.2% of 9:19.5 phone height) so crop_fill
    never clips off the Emperor Boss or Keep, with zero HUD chrome and zero floating text clutter:
      - shot1 (left):  Keep w/ crown & awning + Warhorse King on Royal Mosaic + Barricade + Oil Trap flames
      - shot2 (right): Full Tier 4 Colossal Emperor (golden crown + full crimson torso + twin cleavers) + scarlet sea + frost ring + 3x3 tower
    """
    S = SCALE
    im1 = ImageEnhance.Color(ImageEnhance.Contrast(Image.open(shot1_path).convert("RGB")).enhance(1.06)).enhance(1.08)
    im2 = ImageEnhance.Color(ImageEnhance.Contrast(Image.open(shot2_path).convert("RGB")).enhance(1.07)).enhance(1.08)

    def make_box(
        im: Image.Image,
        y_range: tuple[float, float],
        x_range: tuple[float, float] = (0.0, 1.0),
    ) -> tuple[int, int, int, int]:
        iw, ih = im.size
        if ih > iw:
            return (int(iw * x_range[0]), int(ih * y_range[0]), int(iw * x_range[1]), int(ih * y_range[1]))
        return (0, int(ih * 0.06), iw, ih)

    x_top = int(W * 0.515)
    x_bot = int(W * 0.455)

    left_pane_w = x_top
    right_pane_w = W - x_bot
    left_img = crop_fill(im1, make_box(im1, crop1_y, (0.0, 0.96)), left_pane_w, H).convert("RGBA")
    right_img = crop_fill(im2, make_box(im2, crop2_y, (0.0, 1.0)), right_pane_w, H).convert("RGBA")

    left_full = Image.new("RGBA", (W, H), (*BG_DARK, 255))
    left_full.paste(left_img, (0, 0))

    right_full = Image.new("RGBA", (W, H), (*BG_DARK, 255))
    right_full.paste(right_img, (x_bot, 0))

    right_mask = Image.new("L", (W, H), 0)
    ImageDraw.Draw(right_mask).polygon([(x_top, 0), (W, 0), (W, H), (x_bot, H)], fill=255)

    canvas = left_full.copy()
    canvas.paste(right_full, (0, 0), mask=right_mask)

    slash_glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(slash_glow).line([(x_top, -10), (x_bot, H + 10)], fill=(*LIME, 165), width=16 * S)
    slash_glow = slash_glow.filter(ImageFilter.GaussianBlur(10 * S))
    canvas.alpha_composite(slash_glow)

    sd = ImageDraw.Draw(canvas, "RGBA")
    sd.line([(x_top, -10), (x_bot, H + 10)], fill=(*BG_DARK, 245), width=13 * S)
    sd.line([(x_top, -10), (x_bot, H + 10)], fill=(*LIME, 255), width=5 * S)

    apply_brutal_card_frame(canvas, pill_text="3D LIVE")

    out_img = canvas.convert("RGB").resize((TARGET_W, TARGET_H), Image.Resampling.LANCZOS)
    out_path = HUB_ASSETS_DIR / "card_throne_rush.png"
    out_img.save(out_path, format="PNG", optimize=True)
    return out_path


# =============================================================================
# ASSET 2B: Stylized Isometric 3D Citadel-Siege Vector Showcase (Fallback Mode)
# Matches exact Episode #2 reference: warm sandy plateau #E7CFAF, Royal Keep w/ crown,
# grand white staircase, 2 blue 3x3 archer towers raining golden arrows, glowing "25" pad,
# Royal King magnetizing gold coins, and massive red horde + Crimson Titan Boss!
# =============================================================================
def build_card_throne_vector() -> Path:
    S = SCALE
    canvas = Image.new("RGBA", (W, H), (*BG_DARK, 255))

    # Isometric 3D World Projection framed so the ENTIRE Royal Keep + Crown sits cleanly
    # in the upper-left courtyard, 2 archer towers + "25" pad + King center, and dense red sea below!
    ox, oy = W * 0.50, H * 0.54
    ux_x, ux_y = 22.8 * S, 8.2 * S
    uz_x, uz_y = -11.6 * S, 16.2 * S
    uy_scale = 22.5 * S

    def proj(wx: float, wy: float, wz: float) -> tuple[float, float]:
        sx = ox + wx * ux_x + wz * uz_x
        sy = oy + wx * ux_y + wz * uz_y - wy * uy_scale
        return (sx, sy)

    def draw_iso_box(
        draw: ImageDraw.ImageDraw,
        x0: float,
        y0: float,
        z0: float,
        sx: float,
        sy: float,
        sz: float,
        top_c: tuple[int, int, int],
        front_c: tuple[int, int, int],
        side_c: tuple[int, int, int],
        outline: tuple[int, int, int, int] = (54, 38, 28, 175),
        ow: int = 2,
    ) -> None:
        # Top face (y0 + sy)
        top = [proj(x0, y0 + sy, z0), proj(x0 + sx, y0 + sy, z0), proj(x0 + sx, y0 + sy, z0 + sz), proj(x0, y0 + sy, z0 + sz)]
        # Front face (z0 + sz)
        front = [proj(x0, y0 + sy, z0 + sz), proj(x0 + sx, y0 + sy, z0 + sz), proj(x0 + sx, y0, z0 + sz), proj(x0, y0, z0 + sz)]
        # Right side face (x0 + sx)
        side = [proj(x0 + sx, y0 + sy, z0 + sz), proj(x0 + sx, y0 + sy, z0), proj(x0 + sx, y0, z0), proj(x0 + sx, y0, z0 + sz)]
        draw.polygon(side, fill=(*side_c, 255))
        draw.polygon(front, fill=(*front_c, 255))
        draw.polygon(top, fill=(*top_c, 255))
        if ow > 0:
            for f in (side, front, top):
                draw.line(f + [f[0]], fill=outline, width=ow)

    # 1. Warm sunlit Mediterranean desert-citadel valley backdrop
    bg = make_linear_gradient(
        W,
        H,
        [(0.0, (124, 96, 78)), (0.40, (166, 134, 108)), (1.0, (194, 162, 128))],
        angle_deg=95.0,
    ).convert("RGBA")
    canvas.paste(bg, (0, 0))

    # Subtle warm sunlight glow from upper-left + ominous crimson horizon glow in lower valley
    paste_radial_glow(canvas, W * 0.25, H * 0.16, W * 0.50, H * 0.44, (255, 224, 162), 0.34, power=2.0)
    paste_radial_glow(canvas, W * 0.48, H * 0.88, W * 0.58, H * 0.34, CRIMSON, 0.30, power=2.0)

    world = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(world, "RGBA")

    # 2. Lower Valley Terrain Floor (y = 0)
    valley_poly = [proj(-28, 0, -2), proj(28, 0, -2), proj(28, 0, 26), proj(-28, 0, 26)]
    d.polygon(valley_poly, fill=(*SAND_VALLEY, 255))

    # Subtle stone tiles/path leading up to the stairs in the lower valley
    for tz in np.arange(6.0, 20.0, 2.6):
        tile = [proj(-3.8, 0.02, tz), proj(3.8, 0.02, tz), proj(3.8, 0.02, tz + 1.8), proj(-3.8, 0.02, tz + 1.8)]
        d.polygon(tile, fill=(218, 192, 158, 145))

    # 3. Terraced Terracotta Cliffs & Upper Sandy Stone Courtyard Plateau (y = 0 -> 2.4)
    # Left & Right plateau slabs flanking the central staircase opening (x in [-3.1, 3.1])
    draw_iso_box(d, -16.5, 0.0, -14.0, 33.0, 2.3, 15.0, SAND_TOP, TERRACOTTA, TERRACOTTA_DK, ow=2 * S)

    # Terraced rocky cliff buttresses stepping down along the front plateau lip
    draw_iso_box(d, -15.5, 0.0, 1.0, 11.8, 1.35, 1.5, (186, 154, 124), TERRACOTTA, TERRACOTTA_DK, ow=2 * S)
    draw_iso_box(d, 3.7, 0.0, 1.0, 12.8, 1.35, 1.5, (186, 154, 124), TERRACOTTA, TERRACOTTA_DK, ow=2 * S)

    # Subtle warm stone flagstone grid on the upper courtyard
    for gx in range(-14, 16, 3):
        d.line([proj(gx, 2.31, -13.5), proj(gx, 2.31, 0.8)], fill=(196, 168, 134, 90), width=2 * S)
    for gz in range(-12, 2, 3):
        d.line([proj(-15.5, 2.31, gz), proj(15.5, 2.31, gz)], fill=(196, 168, 134, 90), width=2 * S)

    # Golden-ochre battlement parapet walls along front plateau edge (left & right of staircase)
    for px_s in (-13.5, -10.5, -7.5, -4.8):
        draw_iso_box(d, px_s, 2.3, 0.35, 1.6, 0.62, 0.65, (238, 206, 152), PARAPET, (158, 120, 74), ow=2 * S)
    for px_s in (3.6, 6.6, 9.6, 12.6):
        draw_iso_box(d, px_s, 2.3, 0.35, 1.6, 0.62, 0.65, (238, 206, 152), PARAPET, (158, 120, 74), ow=2 * S)

    # 4. Wide Grand White-Stone Central Staircase (8 crisp descending steps, x in [-3.1, 3.1], z in [1.0, 6.2])
    num_steps = 8
    step_dz = 5.2 / num_steps
    step_dy = 2.3 / num_steps
    for i in range(num_steps):
        sz0 = 1.0 + i * step_dz
        sy_top = 2.3 - i * step_dy
        draw_iso_box(
            d,
            -3.1,
            0.0,
            sz0,
            6.2,
            sy_top,
            step_dz + 0.06,
            (244, 236, 222),
            (204, 190, 170),
            (156, 140, 122),
            outline=(118, 98, 78, 150),
            ow=1 * S,
        )
    # Stone stair side balustrades
    draw_iso_box(d, -3.65, 0.0, 1.0, 0.58, 2.55, 5.2, (232, 212, 182), (186, 158, 126), (138, 112, 86), ow=2 * S)
    draw_iso_box(d, 3.08, 0.0, 1.0, 0.58, 2.55, 5.2, (232, 212, 182), (186, 158, 126), (138, 112, 86), ow=2 * S)

    # 5. UPPER-LEFT ROYAL KEEP / CITADEL TOWN HALL (100% inside frame with blue roof + Golden Crown!)
    kx, kz = -9.8, -5.6
    draw_iso_box(d, kx, 2.3, kz, 4.6, 2.1, 3.6, (238, 226, 206), (218, 198, 170), (166, 144, 118), ow=2 * S)
    # Arched dark oak citadel door on front face
    door_pts = [proj(kx + 1.6, 2.3, kz + 3.62), proj(kx + 3.0, 2.3, kz + 3.62), proj(kx + 3.0, 3.6, kz + 3.62), proj(kx + 1.6, 3.6, kz + 3.62)]
    d.polygon(door_pts, fill=(68, 42, 24, 255), outline=(44, 26, 14, 255))
    # Steep Royal Blue Pitched Roof
    r_fl = proj(kx - 0.3, 4.4, kz + 3.85)
    r_fr = proj(kx + 4.9, 4.4, kz + 3.85)
    r_bl = proj(kx - 0.3, 4.4, kz - 0.25)
    r_br = proj(kx + 4.9, 4.4, kz - 0.25)
    r_pk1 = proj(kx + 1.25, 6.25, kz + 1.8)
    r_pk2 = proj(kx + 3.35, 6.25, kz + 1.8)
    d.polygon([r_bl, r_br, r_pk2, r_pk1], fill=(22, 82, 188, 255))
    d.polygon([r_fr, r_br, r_pk2], fill=(16, 62, 148, 255), outline=(14, 42, 102, 220))
    d.polygon([r_fl, r_fr, r_pk2, r_pk1], fill=(*ROYAL_BLUE, 255), outline=(18, 58, 140, 220))
    d.polygon([r_fl, r_bl, r_pk1], fill=(56, 148, 255, 255), outline=(18, 58, 140, 220))
    # Side turret
    draw_iso_box(d, kx + 3.7, 2.3, kz - 0.5, 1.5, 3.3, 1.5, (226, 212, 190), (196, 176, 150), (146, 126, 104), ow=2 * S)
    # Floating Golden Crown emblem gleaming cleanly atop the Royal Keep!
    crown_pt = proj(kx + 2.3, 6.95, kz + 1.8)
    draw_crown_vector(d, crown_pt[0], crown_pt[1], w=44 * S, h=29 * S, fill=(*GOLD, 255), outline=(72, 42, 6, 255), outline_w=3 * S, gem_color=(*LIME, 255))

    # 6. ICONIC GLOWING BUILD PAD "25" (Left of Stairs, x=-7.6..-4.4, z=-2.4..0.2)
    pad_poly = [proj(-7.8, 2.33, -2.5), proj(-4.3, 2.33, -2.5), proj(-4.3, 2.33, 0.3), proj(-7.8, 2.33, 0.3)]
    # Glowing pad aura
    pad_cx = sum(p[0] for p in pad_poly) / 4
    pad_cy = sum(p[1] for p in pad_poly) / 4
    canvas.alpha_composite(world)
    paste_radial_glow(canvas, pad_cx, pad_cy, 115 * S, 70 * S, GOLD, 0.42, power=2.0)

    world2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d2 = ImageDraw.Draw(world2, "RGBA")
    d2.polygon(pad_poly, fill=(255, 248, 224, 195))
    d2.line(pad_poly + [pad_poly[0]], fill=(*GOLD, 255), width=5 * S)
    d2.line(pad_poly + [pad_poly[0]], fill=(255, 255, 255, 235), width=2 * S)
    # Crisp "25" + vector Golden Coin right inside the build pad!
    draw_gold_coin(d2, pad_cx + 30 * S, pad_cy, r=15 * S, squash=0.82)
    f_pad = load_font(FONT_SEGOE_BLACK, 32 * S)
    d2.text((pad_cx - 14 * S, pad_cy + 1 * S), "25", font=f_pad, fill=(42, 26, 8, 255), anchor="mm", stroke_width=3 * S, stroke_fill=(255, 248, 214, 255))

    # Helper: Draw a square stone Archer Tower with a 3x3 squad of 9 cute blue archers!
    def draw_archer_tower(tx: float, ty: float, tz: float, tower_h: float = 2.6) -> tuple[float, float]:
        # Stone tower base + crenellated wooden/stone deck
        draw_iso_box(d2, tx - 1.9, ty, tz - 1.9, 3.8, tower_h, 3.8, (224, 206, 178), (186, 162, 134), (138, 116, 94), ow=2 * S)
        # Royal blue banner draped on front wall
        bp = [proj(tx - 0.6, ty + tower_h - 0.2, tz + 1.94), proj(tx + 0.6, ty + tower_h - 0.2, tz + 1.94), proj(tx + 0.6, ty + 0.6, tz + 1.94), proj(tx, ty + 0.2, tz + 1.94), proj(tx - 0.6, ty + 0.6, tz + 1.94)]
        d2.polygon(bp, fill=(*ROYAL_BLUE, 255), outline=(*GOLD, 240))
        # 3x3 grid of 9 blue archers standing on the deck (back-to-front)
        top_y = ty + tower_h
        for az in (-1.0, 0.0, 1.0):
            for ax in (-1.0, 0.0, 1.0):
                px, py = proj(tx + ax, top_y, tz + az)
                # Shadow
                d2.ellipse((px - 8 * S, py - 3 * S, px + 8 * S, py + 4 * S), fill=(48, 36, 26, 115))
                # Blue tunic body
                d2.rounded_rectangle((px - 6.5 * S, py - 18 * S, px + 6.5 * S, py - 1 * S), radius=4 * S, fill=(*ROYAL_BLUE, 255), outline=(14, 42, 108, 255), width=2 * S)
                # Helmeted head
                d2.ellipse((px - 5.5 * S, py - 27 * S, px + 5.5 * S, py - 16 * S), fill=(72, 166, 255, 255), outline=(14, 42, 108, 255), width=2 * S)
                # Tiny golden bow arc
                d2.arc((px - 10 * S, py - 22 * S, px + 4 * S, py - 8 * S), 110, 260, fill=(*GOLD, 255), width=2 * S)
        return proj(tx, top_y + 1.1, tz)

    # 7. TWO BUILT BLUE 3x3 ARCHER TOWERS (Right of Stairs + Lower-Right Outpost Ledge!)
    t1_origin = draw_archer_tower(6.4, 2.3, -1.8, tower_h=2.5)
    # Outpost rocky ledge jutting into the lower crimson sea
    draw_iso_box(d2, 6.4, 0.0, 5.4, 5.2, 1.2, 5.2, (194, 164, 132), TERRACOTTA, TERRACOTTA_DK, ow=2 * S)
    t2_origin = draw_archer_tower(9.0, 1.2, 8.0, tower_h=2.4)

    # 8. HERO ROYAL KING IN COBALT ARMOR + GOLDEN CROWN + WHIRLWIND SLASH ARC (near top of stairs!)
    king_x, king_y, king_z = -0.7, 2.3, -1.2
    kx_s, ky_s = proj(king_x, king_y, king_z)
    # Swirling golden Whirlwind Sword AoE ring around King!
    ring_pts = []
    for k in range(36):
        ang = (k / 36.0) * math.tau
        ring_pts.append(proj(king_x + math.cos(ang) * 2.5, king_y + 0.35, king_z + math.sin(ang) * 2.5))
    d2.line(ring_pts + [ring_pts[0]], fill=(*GOLD, 185), width=6 * S)
    d2.line(ring_pts[:20], fill=(255, 252, 215, 245), width=3 * S)

    # King shadow, cape, armored body, sword, and gleaming Royal Crown
    d2.ellipse((kx_s - 24 * S, ky_s - 8 * S, kx_s + 24 * S, ky_s + 10 * S), fill=(42, 28, 18, 145))
    # Flowing royal crimson/gold cape behind King
    d2.polygon([(kx_s - 10 * S, ky_s - 40 * S), (kx_s - 32 * S, ky_s - 6 * S), (kx_s - 8 * S, ky_s - 2 * S), (kx_s + 6 * S, ky_s - 34 * S)], fill=(198, 28, 56, 255), outline=(92, 12, 26, 255))
    # Blue armored body
    d2.rounded_rectangle((kx_s - 15 * S, ky_s - 44 * S, kx_s + 15 * S, ky_s - 4 * S), radius=9 * S, fill=(*ROYAL_BLUE, 255), outline=(12, 38, 102, 255), width=3 * S)
    # Gold breastplate trim
    d2.rounded_rectangle((kx_s - 9 * S, ky_s - 37 * S, kx_s + 9 * S, ky_s - 22 * S), radius=4 * S, fill=(*GOLD, 255))
    # Head
    d2.ellipse((kx_s - 13 * S, ky_s - 66 * S, kx_s + 13 * S, ky_s - 40 * S), fill=(255, 218, 182, 255), outline=(64, 38, 20, 255), width=3 * S)
    # Gleaming Golden Crown on King's head!
    draw_crown_vector(d2, kx_s, ky_s - 69 * S, w=32 * S, h=22 * S, fill=(*GOLD, 255), outline=(72, 42, 6, 255), outline_w=2 * S, gem_color=(*LIME, 255))
    # Gleaming broadsword held forward
    d2.line([(kx_s + 14 * S, ky_s - 28 * S), (kx_s + 48 * S, ky_s - 44 * S)], fill=(235, 248, 255, 255), width=6 * S)
    d2.line([(kx_s + 12 * S, ky_s - 33 * S), (kx_s + 22 * S, ky_s - 21 * S)], fill=(*GOLD, 255), width=5 * S)

    # 9. MASSIVE CRIMSON SEA OF 260+ RED HORDE WARRIORS + GIANT CRIMSON TITAN BOSS!
    rng = np.random.default_rng(2026)
    enemies: list[tuple[float, float, float, bool]] = []  # (x, y, z, is_boss)

    # Dense roiling crimson sea covering the entire lower valley & wrapping around the outpost!
    for _ in range(255):
        ez = float(rng.uniform(4.8, 18.5))
        ex = float(rng.uniform(-14.5, 16.5))
        # Avoid overlapping the outpost rock platform itself (x in [5.6..12.2], z in [4.8..11.2])
        if 5.5 < ex < 12.4 and 4.6 < ez < 11.4:
            # Push them right around the cliff base or surging toward the stairs
            ex = float(rng.uniform(-12.5, 5.2)) if rng.random() < 0.72 else float(rng.uniform(12.6, 16.5))
        ey = 0.0
        if -2.8 <= ex <= 2.8 and ez < 6.4:
            ey = max(0.0, (6.2 - ez) / 5.2 * 2.3)
        enemies.append((ex, ey, ez, False))

    # Front vanguard climbing directly up the center stairs for dramatic tension!
    for ex_s, ez_s in [(-1.5, 3.6), (0.2, 4.0), (1.7, 4.4), (-0.7, 4.9), (1.0, 5.2), (-2.0, 5.4), (2.1, 5.6), (0.1, 5.8)]:
        ey_s = max(0.0, (6.2 - ez_s) / 5.2 * 2.3)
        enemies.append((ex_s, ey_s, ez_s, False))

    # GIANT CRIMSON TITAN BOSS striding in the middle of the red sea with blazing white-red cleaver!
    boss_wx, boss_wy, boss_wz = 0.5, 0.0, 10.2
    enemies.append((boss_wx, boss_wy, boss_wz, True))

    # Painter's sort enemies back-to-front by screen y (larger z first, wait: +z goes down screen -> draw smaller z first!)
    enemies.sort(key=lambda e: (e[2] + e[0] * 0.18))

    for ex, ey, ez, is_boss in enemies:
        px, py = proj(ex, ey, ez)
        if not is_boss:
            # Cute low-poly crimson horde soldier
            r_b = 7.2 * S
            d2.ellipse((px - r_b, py - 3 * S, px + r_b, py + 3.5 * S), fill=(52, 16, 18, 125))
            d2.rounded_rectangle((px - r_b * 0.92, py - 19 * S, px + r_b * 0.92, py - 1 * S), radius=4 * S, fill=(*CRIMSON, 255), outline=(*CRIMSON_DK, 255), width=2 * S)
            d2.ellipse((px - 6.2 * S, py - 28 * S, px + 6.2 * S, py - 16 * S), fill=(*CRIMSON_HI, 255), outline=(*CRIMSON_DK, 255), width=2 * S)
        else:
            # TOWERING CRIMSON TITAN BOSS with glowing horns & blazing white-red cleaver!
            d2.ellipse((px - 44 * S, py - 14 * S, px + 44 * S, py + 16 * S), fill=(58, 10, 16, 175))
            # Armored legs
            d2.rounded_rectangle((px - 26 * S, py - 36 * S, px - 6 * S, py + 2 * S), radius=6 * S, fill=(*CRIMSON_DK, 255), outline=(42, 8, 14, 255), width=3 * S)
            d2.rounded_rectangle((px + 6 * S, py - 36 * S, px + 26 * S, py + 2 * S), radius=6 * S, fill=(*CRIMSON_DK, 255), outline=(42, 8, 14, 255), width=3 * S)
            # Massive horned torso
            d2.rounded_rectangle((px - 36 * S, py - 96 * S, px + 36 * S, py - 28 * S), radius=14 * S, fill=(*CRIMSON, 255), outline=(52, 8, 16, 255), width=4 * S)
            # Spiked shoulder plates
            d2.rounded_rectangle((px - 48 * S, py - 98 * S, px - 24 * S, py - 68 * S), radius=8 * S, fill=(182, 22, 46, 255), outline=(*GOLD, 235), width=3 * S)
            d2.rounded_rectangle((px + 24 * S, py - 98 * S, px + 48 * S, py - 68 * S), radius=8 * S, fill=(182, 22, 46, 255), outline=(*GOLD, 235), width=3 * S)
            # Armored head + glowing amber eyes + curved ivory horns
            d2.rounded_rectangle((px - 20 * S, py - 122 * S, px + 20 * S, py - 92 * S), radius=8 * S, fill=(84, 14, 26, 255), outline=(*CRIMSON_HI, 255), width=3 * S)
            d2.rectangle((px - 13 * S, py - 110 * S, px - 3 * S, py - 103 * S), fill=(255, 226, 78, 255))
            d2.rectangle((px + 3 * S, py - 110 * S, px + 13 * S, py - 103 * S), fill=(255, 226, 78, 255))
            d2.polygon([(px - 18 * S, py - 118 * S), (px - 34 * S, py - 138 * S), (px - 10 * S, py - 122 * S)], fill=(248, 238, 212, 255))
            d2.polygon([(px + 18 * S, py - 118 * S), (px + 34 * S, py - 138 * S), (px + 10 * S, py - 122 * S)], fill=(248, 238, 212, 255))
            # BLAZING WHITE-RED TITAN CLEAVER raised high on right side!
            cleaver = [
                (px + 38 * S, py - 62 * S),
                (px + 72 * S, py - 132 * S),
                (px + 96 * S, py - 116 * S),
                (px + 54 * S, py - 52 * S),
            ]
            d2.polygon(cleaver, fill=(255, 242, 244, 255), outline=(255, 48, 82, 255), width=5 * S)
            d2.line([(px + 32 * S, py - 46 * S), (px + 48 * S, py - 64 * S)], fill=(68, 36, 22, 255), width=8 * S)

    # 10. SHINY SCATTERED GOLDEN COINS AT STAIRS + MAGNET ARC FLYING TO KING!
    coin_spots = [
        (-2.2, 2.32, 0.8), (-1.2, 2.32, 0.5), (1.8, 2.32, 0.4), (2.4, 2.32, 0.9),
        (-2.4, 1.5, 2.6), (-1.5, 1.1, 3.3), (1.9, 1.2, 3.2), (0.8, 1.7, 2.1),
        (-3.6, 2.32, -0.4), (-2.6, 2.32, -1.0),
    ]
    for cx_w, cy_w, cz_w in coin_spots:
        cpx, cpy = proj(cx_w, cy_w, cz_w)
        draw_gold_coin(d2, cpx, cpy - 6 * S, r=10.5 * S, squash=0.76)

    # Magnet coin-stream arcing from stairs right into the King!
    for u in (0.20, 0.46, 0.72):
        mx = -2.2 + (king_x + 2.2) * u
        mz = 2.6 + (king_z - 2.6) * u
        my = 1.6 + 1.5 * math.sin(u * math.pi) + 0.8 * u
        cpx, cpy = proj(mx, my, mz)
        draw_gold_coin(d2, cpx, cpy, r=11 * S, squash=0.80)

    canvas.alpha_composite(world2)

    # 11. CRISP CURVED GOLDEN RAIN OF ARROWS ARCING FROM BOTH BLUE ARCHER TOWERS INTO THE CRIMSON SEA!
    arrow_glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    arrow_core = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    agd = ImageDraw.Draw(arrow_glow, "RGBA")
    acd = ImageDraw.Draw(arrow_core, "RGBA")

    arrow_targets = [
        (t1_origin, proj(-2.2, 0.5, 8.6), 110),
        (t1_origin, proj(0.4, 1.2, 9.4), 130),
        (t1_origin, proj(2.4, 0.5, 7.6), 95),
        (t1_origin, proj(-4.2, 0.5, 10.8), 145),
        (t1_origin, proj(1.1, 1.5, 10.2), 120),
        (t2_origin, proj(1.5, 0.8, 11.2), 95),
        (t2_origin, proj(-1.2, 0.6, 12.6), 115),
        (t2_origin, proj(3.6, 0.5, 13.6), 85),
        (t2_origin, proj(0.5, 1.8, 10.0), 105),
    ]
    for p_start, p_end, loft in arrow_targets:
        mid_x = (p_start[0] + p_end[0]) * 0.5
        mid_y = min(p_start[1], p_end[1]) - loft * S
        arc = quad_bezier(p_start, (mid_x, mid_y), p_end, steps=22)
        # Soft luminous curved flight arc trail
        agd.line(arc[2:-1], fill=(*GOLD, 62), width=3 * S)
        # Crisp individual golden arrows flying along the curve with sharp white-gold tips!
        for s_i in (6, 13):
            a0 = arc[s_i]
            a1 = arc[min(len(arc) - 1, s_i + 2)]
            agd.line([a0, a1], fill=(*GOLD, 185), width=7 * S)
            acd.line([a0, a1], fill=(*GOLD, 255), width=3 * S)
            acd.line([a0, a1], fill=(255, 254, 224, 255), width=1 * S)
            # Tiny triangular arrowhead at a1
            dx_a, dy_a = a1[0] - a0[0], a1[1] - a0[1]
            ln = max(1.0, math.hypot(dx_a, dy_a))
            ux_a, uy_a = dx_a / ln, dy_a / ln
            px_a, py_a = -uy_a, ux_a
            tip_p = (a1[0] + ux_a * 5 * S, a1[1] + uy_a * 5 * S)
            wing_l = (a1[0] - ux_a * 3 * S + px_a * 3.5 * S, a1[1] - uy_a * 3 * S + py_a * 3.5 * S)
            wing_r = (a1[0] - ux_a * 3 * S - px_a * 3.5 * S, a1[1] - uy_a * 3 * S - py_a * 3.5 * S)
            acd.polygon([tip_p, wing_l, wing_r], fill=(255, 254, 230, 255))
    arrow_glow = arrow_glow.filter(ImageFilter.GaussianBlur(4 * S))
    canvas.alpha_composite(arrow_glow)
    canvas.alpha_composite(arrow_core)

    # Subtle glowing blaze around Boss's cleaver & King's whirlwind
    boss_pt = proj(boss_wx, boss_wy + 2.8, boss_wz)
    paste_radial_glow(canvas, boss_pt[0] + 58 * S, boss_pt[1] - 32 * S, 68 * S, 68 * S, CRIMSON_HI, 0.42, power=2.0)
    paste_radial_glow(canvas, kx_s, ky_s - 20 * S, 78 * S, 55 * S, GOLD, 0.28, power=2.0)

    apply_brutal_card_frame(canvas, pill_text="3D LIVE")

    HUB_ASSETS_DIR.mkdir(parents=True, exist_ok=True)
    out_img = canvas.convert("RGB").resize((TARGET_W, TARGET_H), Image.Resampling.LANCZOS)
    out_path = HUB_ASSETS_DIR / "card_throne_rush.png"
    out_img.save(out_path, format="PNG", optimize=True)
    return out_path


def find_default_live_shots() -> tuple[Path, Path] | None:
    pairs = [
        ("throne_v2_02_warhorse_elements.png", "throne_v2_04_wave7_emperor_meteors.png"),
        ("throne_v2_01_start.png", "throne_v2_02_warhorse_meteor_boss.png"),
        ("throne_01_start_siege.png", "throne_02_boss_horde.png"),
    ]
    for d in DEFAULT_LIVE_SHOT_DIRS:
        for n1, n2 in pairs:
            s1, s2 = d / n1, d / n2
            if s1.is_file() and s2.is_file():
                return (s1, s2)
    return None


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate Throne Rush Hub card & @artem_king comment sticker.")
    parser.add_argument("--shot1", type=Path, default=None, help="Live 3D screenshot #1 (citadel + pad/towers)")
    parser.add_argument("--shot2", type=Path, default=None, help="Live 3D screenshot #2 (crimson horde + boss)")
    parser.add_argument("--fallback", action="store_true", help="Force stylized vector citadel fallback")
    parser.add_argument("--only-card", action="store_true", help="Only regenerate hub_assets/card_throne_rush.png")
    args = parser.parse_args()

    outputs: list[Path] = []
    if not args.only_card:
        outputs.append(build_comment_sticker_artem_king())

    s1, s2 = args.shot1, args.shot2
    if not args.fallback and (s1 is None or s2 is None):
        found = find_default_live_shots()
        if found is not None:
            s1, s2 = found

    if not args.fallback and s1 and s2 and s1.is_file() and s2.is_file():
        outputs.append(build_card_from_live_shots(s1, s2))
    else:
        outputs.append(build_card_throne_vector())

    for p in outputs:
        with Image.open(p) as im:
            size_kb = os.path.getsize(p) / 1024.0
            extra = ""
            if im.mode == "RGBA":
                arr = np.array(im)
                alpha = arr[:, :, 3]
                border_max = int(max(alpha[0, :].max(), alpha[-1, :].max(), alpha[:, 0].max(), alpha[:, -1].max()))
                extra = f" [transparent corners={alpha[0,0]}, border_max_alpha={border_max}]"
            print(f"Generated {p}: {im.size[0]}x{im.size[1]} {im.mode} ({size_kb:.1f} KB){extra}")


if __name__ == "__main__":
    main()
