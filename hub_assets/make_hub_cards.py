"""
Generate 2 crisp 960x540 (16:9) catalog card covers for the Unified Telegram Game Hub
("Игровой Хаб НАВАЙБКОЖЕНО") in Brutal TG Minimal framing (#0A0A0D / #14151A / #242630 / #C6FF2E):

  1. card_bridge_rush.png - Real live 3D gameplay screenshots (gates/tires + Crimson Mech-Titan)
                            composited in an angled split showcase with a #C6FF2E "3D LIVE" badge.
  2. card_soon_gd.png     - Brutal Lime stylized preview art of a neon cube jumping spikes & saw ("СКОРО · #2").

Rendered at 2x supersampling (1920x1080 -> 960x540 LANCZOS) with Windows Segoe UI / Bahnschrift / Consolas.
Zero Unicode emojis (all icons and vector art drawn natively in PIL + NumPy).
"""

from __future__ import annotations

import math
import os
from pathlib import Path
from typing import Sequence

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFilter, ImageFont

OUT_DIR = Path(__file__).resolve().parent
FONTS_DIR = Path(r"C:\Windows\Fonts")

FONT_SEGOE_BOLD = str(FONTS_DIR / "segoeuib.ttf")
FONT_SEGOE_BLACK = str(FONTS_DIR / "seguibl.ttf")
FONT_BAHNSCHRIFT = str(FONTS_DIR / "bahnschrift.ttf")
FONT_CONSOLAS_BOLD = str(FONTS_DIR / "consolab.ttf")

# Verified live 3D gameplay screenshots (with fallback path)
SCREENSHOT_DIRS = [
    Path(r"C:\Users\Macko\.gemini\antigravity\brain\c6dd1a99-54b7-4cc5-8794-97dcee015218"),
    Path(r"C:\Users\Macko\.gemini\antigravity\brain\547ca016-bbd0-4ff8-b0f4-dbd6b98ba517"),
]

# Brutal TG Minimal Brand Palette
BG_DARK = (10, 10, 13)        # #0A0A0D
SURFACE = (20, 21, 26)        # #14151A
BORDER = (36, 38, 48)         # #242630
LIME = (198, 255, 46)         # #C6FF2E
LIME_INK = (10, 12, 16)       # #0A0C10
WHITE = (250, 252, 255)       # #FAFCFF
SLATE = (165, 175, 190)       # #A5AFBE
CRIMSON = (255, 43, 85)       # #FF2B55
ORANGE = (255, 152, 42)       # #FF982A
GOLD = (255, 206, 64)         # #FFCE40
CYAN = (35, 240, 255)         # #23F0FF

TARGET_W, TARGET_H = 960, 540
SCALE = 2
W, H = TARGET_W * SCALE, TARGET_H * SCALE


def load_font(path: str, size: int, variation: str | None = None) -> ImageFont.FreeTypeFont:
    font = ImageFont.truetype(path, size)
    if variation and hasattr(font, "set_variation_by_name"):
        try:
            font.set_variation_by_name(variation)
        except Exception:
            pass
    return font


def find_screenshot(filename: str) -> Path:
    for d in SCREENSHOT_DIRS:
        p = d / filename
        if p.is_file():
            return p
    raise FileNotFoundError(f"Could not find live screenshot {filename} in {SCREENSHOT_DIRS}")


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


def draw_spaced_text(
    canvas: Image.Image,
    pos: tuple[float, float],
    text: str,
    font: ImageFont.FreeTypeFont,
    fill: tuple[int, int, int, int],
    tracking: float = 0.0,
    anchor_x: str = "l",
    anchor_y: str = "m",
) -> float:
    draw = ImageDraw.Draw(canvas, "RGBA")
    widths = [draw.textlength(ch, font=font) for ch in text]
    total_w = sum(widths) + tracking * max(0, len(text) - 1)
    x = pos[0]
    if anchor_x == "m":
        x -= total_w / 2.0
    elif anchor_x == "r":
        x -= total_w
    anchor = "l" + anchor_y
    cur_x = x
    for ch, cw in zip(text, widths):
        draw.text((cur_x, pos[1]), ch, font=font, fill=fill, anchor=anchor)
        cur_x += cw + tracking
    return total_w


def apply_brutal_card_frame(
    canvas: Image.Image,
    pill_text: str,
    pill_filled_lime: bool = False,
    add_edge_vignette: bool = True,
) -> None:
    """
    Apply consistent Brutal TG Minimal framing, subtle edge vignette, tactical corner brackets,
    and top-right status pill ("3D LIVE" / "СКОРО · #2" / "СКОРО · #3").
    Leaves top-left and bottom-left clean so Hub HTML overlays (.game-card__badge and
    .game-card__record) never collide with baked-in text!
    """
    S = SCALE

    if add_edge_vignette:
        # Very light matte vignette along top & bottom edges (hub.css also adds a subtle scrim)
        ys = np.linspace(0.0, 1.0, H, dtype=np.float32)[:, None]
        bot_a = np.clip((ys - 0.78) / 0.22, 0.0, 1.0) ** 1.8 * 0.38
        top_a = np.clip((0.16 - ys) / 0.16, 0.0, 1.0) ** 1.8 * 0.30
        a = np.clip(np.maximum(bot_a, top_a) * 255.0, 0, 255).astype(np.uint8)
        vig = np.zeros((H, W, 4), dtype=np.uint8)
        vig[:, :, 0] = BG_DARK[0]
        vig[:, :, 1] = BG_DARK[1]
        vig[:, :, 2] = BG_DARK[2]
        vig[:, :, 3] = np.repeat(a, W, axis=1)
        canvas.alpha_composite(Image.fromarray(vig, mode="RGBA"))

    # Crisp outer hairline frame + subtle tactical Acid-Lime corner brackets
    d = ImageDraw.Draw(canvas, "RGBA")
    pad = 12 * S
    d.rectangle((0, 0, W - 1, H - 1), outline=(*BORDER, 255), width=3 * S)
    arm = 18 * S
    th = 3 * S
    col = (*LIME, 200)
    x0, y0, x1, y1 = pad, pad, W - pad, H - pad
    d.line([(x0, y0 + arm), (x0, y0), (x0 + arm, y0)], fill=col, width=th)
    d.line([(x1 - arm, y0), (x1, y0), (x1, y0 + arm)], fill=col, width=th)
    d.line([(x0, y1 - arm), (x0, y1), (x0 + arm, y1)], fill=col, width=th)
    d.line([(x1 - arm, y1), (x1, y1), (x1, y1 - arm)], fill=col, width=th)

    # Top-right corner status pill ("3D LIVE" filled Acid Lime, or "СКОРО · #2/#3" matte+lime border)
    f_pill = load_font(FONT_SEGOE_BLACK, 20 * S)
    tw = ImageDraw.Draw(canvas).textlength(pill_text, font=f_pill)
    dot_space = (22 * S) if pill_filled_lime else 0
    pill_w = int(tw + dot_space + 42 * S)
    pill_h = 44 * S
    px1 = W - 26 * S
    px0 = px1 - pill_w
    py0 = 24 * S
    py1 = py0 + pill_h

    if pill_filled_lime:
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
    else:
        draw_pill(
            canvas,
            (px0, py0, px1, py1),
            radius=13 * S,
            fill_rgba=(*SURFACE, 238),
            border_rgba=(*LIME, 230),
            border_width=3 * S,
            glow_color=LIME,
            glow_radius=12 * S,
            glow_alpha=0.25,
        )
        pd = ImageDraw.Draw(canvas, "RGBA")
        pd.text(((px0 + px1) / 2, (py0 + py1) / 2 - 1 * S), pill_text, font=f_pill, fill=(*LIME, 255), anchor="mm")


def draw_brutal_grid_bg(canvas: Image.Image, step_1x: int = 44) -> None:
    S = SCALE
    canvas.paste(Image.new("RGBA", (W, H), (*BG_DARK, 255)), (0, 0))
    paste_radial_glow(canvas, W * 0.50, H * 0.48, W * 0.65, H * 0.65, (24, 27, 36), 0.72, power=1.8)
    grid = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gd = ImageDraw.Draw(grid)
    step = step_1x * S
    for x in range(0, W, step):
        gd.line([(x, 0), (x, H)], fill=(64, 70, 90, 22), width=1 * S)
    for y in range(0, H, step):
        gd.line([(0, y), (W, y)], fill=(64, 70, 90, 22), width=1 * S)
    canvas.alpha_composite(grid)


def draw_buzzsaw(
    canvas: Image.Image,
    cx: float,
    cy: float,
    outer_r: float,
    inner_r: float,
    teeth: int = 12,
    angle_offset: float = 0.0,
    core_color: tuple[int, int, int] = CRIMSON,
) -> None:
    """Crisp metallic multi-tooth buzzsaw with glowing hazard core."""
    S = SCALE
    paste_radial_glow(canvas, cx, cy, outer_r * 1.65, outer_r * 1.65, core_color, 0.34, power=2.0)
    saw_ov = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    sd = ImageDraw.Draw(saw_ov)

    pts = []
    for i in range(teeth):
        a0 = angle_offset + (i / teeth) * math.tau
        a_tip = a0 + (0.22 / teeth) * math.tau
        a_val = a0 + (0.62 / teeth) * math.tau
        pts.append((cx + math.cos(a0) * inner_r, cy + math.sin(a0) * inner_r))
        pts.append((cx + math.cos(a_tip) * outer_r, cy + math.sin(a_tip) * outer_r))
        pts.append((cx + math.cos(a_val) * inner_r, cy + math.sin(a_val) * inner_r))

    sd.polygon(pts, fill=(38, 42, 56, 255), outline=(185, 196, 218, 225), width=2 * S)
    # Inner metallic hub rings
    hub_r = inner_r * 0.72
    sd.ellipse((cx - hub_r, cy - hub_r, cx + hub_r, cy + hub_r), fill=(22, 24, 34, 255), outline=(*core_color, 235), width=3 * S)
    core_r = inner_r * 0.34
    sd.ellipse((cx - core_r, cy - core_r, cx + core_r, cy + core_r), fill=(*core_color, 255))
    dot_r = core_r * 0.44
    sd.ellipse((cx - dot_r, cy - dot_r, cx + dot_r, cy + dot_r), fill=(255, 240, 245, 245))
    canvas.alpha_composite(saw_ov)


def quad_bezier(
    p0: tuple[float, float], p1: tuple[float, float], p2: tuple[float, float], steps: int = 24
) -> list[tuple[float, float]]:
    pts = []
    for i in range(steps + 1):
        t = i / steps
        mt = 1.0 - t
        x = mt * mt * p0[0] + 2.0 * mt * t * p1[0] + t * t * p2[0]
        y = mt * mt * p0[1] + 2.0 * mt * t * p1[1] + t * t * p2[1]
        pts.append((x, y))
    return pts


def crop_fill(img: Image.Image, crop_box: tuple[int, int, int, int], target_w: int, target_h: int) -> Image.Image:
    """Crop clean gameplay region and scale cleanly (aspect-preserving cover fit) to target box."""
    sub = img.crop(crop_box)
    sw, sh = sub.size
    scale = max(target_w / sw, target_h / sh)
    nw = int(round(sw * scale))
    nh = int(round(sh * scale))
    resized = sub.resize((nw, nh), Image.Resampling.LANCZOS)
    # Center horizontally and slightly bias vertically to keep hero subjects centered
    ox = (nw - target_w) // 2
    oy = (nh - target_h) // 2
    return resized.crop((ox, oy, ox + target_w, oy + target_h))


# =============================================================================
# CARD 1: card_bridge_rush.png (Real Live 3D Gameplay Angled Split Showcase!)
# =============================================================================
def build_card_bridge_rush() -> Path:
    S = SCALE
    shot_gates = Image.open(find_screenshot("craft_01_gameplay_gates_tires.png")).convert("RGB")
    shot_boss = Image.open(find_screenshot("craft_03_crimson_mech_titan.png")).convert("RGB")

    # Gentle crispness/contrast lift so real 3D WebGL shots pop brilliantly as Hub thumbnails
    shot_gates = ImageEnhance.Contrast(shot_gates).enhance(1.06)
    shot_gates = ImageEnhance.Color(shot_gates).enhance(1.08)
    shot_boss = ImageEnhance.Contrast(shot_boss).enhance(1.07)
    shot_boss = ImageEnhance.Color(shot_boss).enhance(1.08)

    # Source screenshots are 585 x 1266.
    # Left panel: gates (-12 / ×2), golden 271 minigun tires, enemies, blue squad (y=360..1070 — zero top HUD!)
    # Right panel: Crimson Mech-Titan boss, golden tracer barrage, 44-soldier blue army (y=415..1115 — zero top HUD!)
    left_pane_w = int(W * 0.56)
    right_pane_w = int(W * 0.56)

    left_img = crop_fill(shot_gates, (0, 365, 585, 1085), left_pane_w, H).convert("RGBA")
    right_img = crop_fill(shot_boss, (0, 420, 585, 1120), right_pane_w, H).convert("RGBA")

    # Assemble full-bleed left & right canvases positioned so their focal centers align cleanly in each half
    left_full = Image.new("RGBA", (W, H), (*BG_DARK, 255))
    left_full.paste(left_img, (0, 0))

    right_full = Image.new("RGBA", (W, H), (*BG_DARK, 255))
    right_full.paste(right_img, (W - right_pane_w, 0))

    # Crisp diagonal split mask: top x = 53.5% W, bottom x = 46.5% W (sleek dynamic kinetic angle!)
    x_top = int(W * 0.535)
    x_bot = int(W * 0.465)
    right_mask = Image.new("L", (W, H), 0)
    ImageDraw.Draw(right_mask).polygon(
        [(x_top, 0), (W, 0), (W, H), (x_bot, H)],
        fill=255,
    )

    canvas = left_full.copy()
    canvas.paste(right_full, (0, 0), mask=right_mask)

    # Subtle glowing Acid-Lime + Matte-Black kinetic diagonal slash divider
    slash_glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(slash_glow).line([(x_top, -10), (x_bot, H + 10)], fill=(*LIME, 165), width=16 * S)
    slash_glow = slash_glow.filter(ImageFilter.GaussianBlur(10 * S))
    canvas.alpha_composite(slash_glow)

    sd = ImageDraw.Draw(canvas, "RGBA")
    # Dark outer bevel border around the lime slash so it separates both bright 3D scenes brutally cleanly
    sd.line([(x_top, -10), (x_bot, H + 10)], fill=(*BG_DARK, 245), width=13 * S)
    sd.line([(x_top, -10), (x_bot, H + 10)], fill=(*LIME, 255), width=5 * S)

    # Subtle miniature chapter caption pills tucked near bottom edge? No — keep 3D gameplay clean!
    apply_brutal_card_frame(
        canvas,
        pill_text="3D LIVE",
        pill_filled_lime=True,
        add_edge_vignette=True,
    )

    out_img = canvas.convert("RGB").resize((TARGET_W, TARGET_H), Image.Resampling.LANCZOS)
    out_path = OUT_DIR / "card_bridge_rush.png"
    out_img.save(out_path, format="PNG", optimize=True)
    return out_path


# =============================================================================
# CARD 2: card_soon_gd.png (Brutal Lime Neon Cube Jumping Spikes & Saw — "СКОРО · #2")
# =============================================================================
def build_card_soon_gd() -> Path:
    S = SCALE
    canvas = Image.new("RGBA", (W, H), (*BG_DARK, 255))
    draw_brutal_grid_bg(canvas, step_1x=44)

    # Architectural background neon cubes/monoliths (classic GD depth aesthetic in Brutal Matte!)
    bg_ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    bgd = ImageDraw.Draw(bg_ov)
    monoliths = [
        (70, 95, 195, 220),
        (240, 145, 315, 220),
        (560, 72, 680, 192),
        (775, 120, 885, 230),
        (375, 80, 445, 150),
    ]
    for x0, y0, x1, y1 in monoliths:
        bgd.rounded_rectangle(
            (x0 * S, y0 * S, x1 * S, y1 * S),
            radius=12 * S,
            fill=(18, 20, 27, 175),
            outline=(42, 46, 62, 160),
            width=2 * S,
        )
        # Inner wireframe square
        ins = 14 * S
        bgd.rounded_rectangle(
            (x0 * S + ins, y0 * S + ins, x1 * S - ins, y1 * S - ins),
            radius=6 * S,
            outline=(58, 66, 86, 115),
            width=2 * S,
        )
    canvas.alpha_composite(bg_ov)

    # Ambient glows: Acid-Lime behind jumping cube + Crimson behind deadly spike/saw trap
    floor_y = 398 * S
    paste_radial_glow(canvas, 330 * S, 248 * S, 240 * S, 200 * S, LIME, 0.24, power=2.1)
    paste_radial_glow(canvas, 490 * S, 372 * S, 210 * S, 130 * S, CRIMSON, 0.22, power=2.1)
    paste_radial_glow(canvas, 735 * S, 315 * S, 175 * S, 165 * S, CRIMSON, 0.20, power=2.2)

    # Perspective tiled floor below floor_y
    floor_ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    fd = ImageDraw.Draw(floor_ov)
    fd.rectangle((0, floor_y, W, H), fill=(13, 14, 19, 255))
    # Perspective receding floor lines
    vanish_x = W * 0.50
    for gx in range(-6, 15):
        bx = gx * 96 * S
        tx = vanish_x + (bx - vanish_x) * 0.42
        fd.line([(tx, floor_y), (bx, H)], fill=(54, 64, 78, 95), width=2 * S)
    for dy in (22, 52, 92, 140):
        fd.line([(0, floor_y + dy * S), (W, floor_y + dy * S)], fill=(54, 64, 78, 75), width=2 * S)
    canvas.alpha_composite(floor_ov)

    # Glowing Acid-Lime ground laser horizon line
    gline = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(gline).line([(0, floor_y), (W, floor_y)], fill=(*LIME, 190), width=12 * S)
    gline = gline.filter(ImageFilter.GaussianBlur(7 * S))
    canvas.alpha_composite(gline)
    ImageDraw.Draw(canvas, "RGBA").line([(0, floor_y), (W, floor_y)], fill=(*LIME, 255), width=4 * S)
    ImageDraw.Draw(canvas, "RGBA").line([(0, floor_y), (W, floor_y)], fill=(242, 255, 200, 255), width=2 * S)

    # Elevated geometric jump platform on far right (classic GD block)
    plat_x0, plat_y0, plat_x1, plat_y1 = 782 * S, 294 * S, 932 * S, floor_y
    draw_pill(
        canvas,
        (plat_x0, plat_y0, plat_x1, plat_y1),
        radius=10 * S,
        fill_rgba=(*SURFACE, 250),
        border_rgba=(*LIME, 190),
        border_width=3 * S,
    )
    pd = ImageDraw.Draw(canvas, "RGBA")
    pd.rectangle((plat_x0 + 16 * S, plat_y0 + 16 * S, plat_x1 - 16 * S, plat_y1 - 16 * S), outline=(*BORDER, 220), width=2 * S)

    # Dashed parabolic jump trajectory + glowing Acid-Lime motion-trail ribbon behind cube
    arc_pts = quad_bezier((110 * S, 355 * S), (325 * S, 118 * S), (565 * S, 338 * S), steps=32)
    trail_ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    td = ImageDraw.Draw(trail_ov)
    for i in range(len(arc_pts) - 1):
        if i % 2 == 0:
            # Brighter behind the cube (indices 0..17), fainter dashed prediction ahead (18..31)
            a = int(175 * (i / 17.0)) if i < 17 else 75
            col = (*LIME, a) if i < 17 else (*SLATE, a)
            td.line([arc_pts[i], arc_pts[i + 1]], fill=col, width=(6 if i < 17 else 3) * S)
    canvas.alpha_composite(trail_ov)

    # Ghost afterimages of the cube trailing up the jump curve
    def make_gd_cube(size_px: int, angle_deg: float, alpha_mult: float = 1.0, solid: bool = True) -> Image.Image:
        pad = 36 * S
        cw = size_px + pad * 2
        ci = Image.new("RGBA", (cw, cw), (0, 0, 0, 0))
        x0, y0, x1, y1 = pad, pad, pad + size_px, pad + size_px
        if solid:
            draw_pill(
                ci,
                (x0, y0, x1, y1),
                radius=14 * S,
                fill_rgba=(*LIME, 255),
                border_rgba=(242, 255, 185, 255),
                border_width=4 * S,
                glow_color=LIME,
                glow_radius=16 * S,
                glow_alpha=0.45,
            )
            cd = ImageDraw.Draw(ci, "RGBA")
            # Inner dark matte square frame
            m = int(size_px * 0.14)
            cd.rounded_rectangle(
                (x0 + m, y0 + m, x1 - m, y1 - m),
                radius=8 * S,
                fill=(*LIME_INK, 255),
                outline=(*LIME, 255),
                width=3 * S,
            )
            # Iconic minimal expressive geometric eyes + mouth in glowing Acid Lime
            ew = int(size_px * 0.17)
            ey = int(y0 + size_px * 0.34)
            ex1 = int(x0 + size_px * 0.28)
            ex2 = int(x0 + size_px * 0.56)
            cd.rounded_rectangle((ex1, ey, ex1 + ew, ey + ew), radius=3 * S, fill=(*LIME, 255))
            cd.rounded_rectangle((ex2, ey, ex2 + ew, ey + ew), radius=3 * S, fill=(*LIME, 255))
            # Cheeky determined horizontal visor-smile bar
            cd.rounded_rectangle(
                (int(x0 + size_px * 0.28), int(y0 + size_px * 0.62), int(x0 + size_px * 0.73), int(y0 + size_px * 0.73)),
                radius=3 * S,
                fill=(*LIME, 255),
            )
        else:
            cd = ImageDraw.Draw(ci, "RGBA")
            cd.rounded_rectangle(
                (x0, y0, x1, y1),
                radius=14 * S,
                fill=(*LIME, int(72 * alpha_mult)),
                outline=(*LIME, int(160 * alpha_mult)),
                width=3 * S,
            )
        return ci.rotate(angle_deg, resample=Image.Resampling.BICUBIC, expand=True)

    # 2 trailing ghost afterimages
    for idx_g, (gx, gy, gang, ga) in enumerate([(202 * S, 294 * S, 10.0, 0.28), (264 * S, 244 * S, -6.0, 0.52)]):
        gc = make_gd_cube(98 * S, gang, alpha_mult=ga, solid=False)
        canvas.alpha_composite(gc, dest=(int(gx - gc.width / 2), int(gy - gc.height / 2)))

    # Hero Acid-Lime Neon Cube mid-leap!
    hero_cube = make_gd_cube(112 * S, -22.0, solid=True)
    canvas.alpha_composite(hero_cube, dest=(int(348 * S - hero_cube.width / 2), int(218 * S - hero_cube.height / 2)))

    # Triple deadly metallic Crimson-rimmed Spikes directly beneath the jump arc!
    spike_ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    spd = ImageDraw.Draw(spike_ov)
    spike_w = 72 * S
    spike_h = 84 * S
    for sx_c in (418 * S, 492 * S, 566 * S):
        base_l = (sx_c - spike_w / 2, floor_y)
        base_r = (sx_c + spike_w / 2, floor_y)
        tip = (sx_c, floor_y - spike_h)
        # Main dark obsidian spike body
        spd.polygon([base_l, tip, base_r], fill=(22, 24, 34, 255))
        # Left bevel highlight
        spd.polygon([base_l, tip, (sx_c, floor_y)], fill=(44, 48, 66, 200))
        # Inner crimson danger core triangle
        spd.polygon(
            [(sx_c - spike_w * 0.24, floor_y - 6 * S), (sx_c, floor_y - spike_h * 0.62), (sx_c + spike_w * 0.24, floor_y - 6 * S)],
            fill=(*CRIMSON, 215),
        )
        # Razor-sharp glowing outline
        spd.line([base_l, tip, base_r], fill=(*CRIMSON, 255), width=4 * S)
        spd.line([base_l, tip], fill=(255, 190, 205, 225), width=2 * S)
    canvas.alpha_composite(spike_ov)

    # Spinning Buzzsaw Trap ahead + Subtle "Player Trap-Placer Blueprint Crosshair" (GD Наоборот!)
    draw_buzzsaw(canvas, 708 * S, 332 * S, outer_r=64 * S, inner_r=44 * S, teeth=12, angle_offset=0.22, core_color=CRIMSON)

    # Subtle Lime Trap-Placement Blueprint Reticle framing the buzzsaw ("you place the traps!")
    ret_ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    rd = ImageDraw.Draw(ret_ov)
    rx, ry = 708 * S, 332 * S
    rb = 82 * S
    rarm = 20 * S
    rcol = (*LIME, 210)
    rd.line([(rx - rb, ry - rb + rarm), (rx - rb, ry - rb), (rx - rb + rarm, ry - rb)], fill=rcol, width=3 * S)
    rd.line([(rx + rb - rarm, ry - rb), (rx + rb, ry - rb), (rx + rb, ry - rb + rarm)], fill=rcol, width=3 * S)
    rd.line([(rx - rb, ry + rb - rarm), (rx - rb, ry + rb), (rx - rb + rarm, ry + rb)], fill=rcol, width=3 * S)
    rd.line([(rx + rb - rarm, ry + rb), (rx + rb, ry + rb), (rx + rb, ry + rb - rarm)], fill=rcol, width=3 * S)
    f_mini = load_font(FONT_CONSOLAS_BOLD, 14 * S)
    rd.text((rx, ry - rb - 16 * S), "[ TRAP + ]", font=f_mini, fill=(*LIME, 220), anchor="mm")
    canvas.alpha_composite(ret_ov)

    # Tiny crisp pixel-spark particles flying off the jump
    pd = ImageDraw.Draw(canvas, "RGBA")
    for px, py, ps, pc in [
        (162, 345, 7, LIME),
        (228, 305, 5, WHITE),
        (292, 182, 6, LIME),
        (430, 165, 5, LIME),
        (615, 290, 6, CRIMSON),
    ]:
        pd.rectangle((px * S, py * S, (px + ps) * S, (py + ps) * S), fill=(*pc, 220))

    apply_brutal_card_frame(
        canvas,
        pill_text="СКОРО · #2",
        pill_filled_lime=False,
        add_edge_vignette=True,
    )

    out_img = canvas.convert("RGB").resize((TARGET_W, TARGET_H), Image.Resampling.LANCZOS)
    out_path = OUT_DIR / "card_soon_gd.png"
    out_img.save(out_path, format="PNG", optimize=True)
    return out_path


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    paths = [
        build_card_bridge_rush(),
        build_card_soon_gd(),
    ]
    for p in paths:
        with Image.open(p) as im:
            size_kb = os.path.getsize(p) / 1024.0
            print(f"Generated {p.name}: {im.size[0]}x{im.size[1]} {im.mode} ({size_kb:.1f} KB)")


if __name__ == "__main__":
    main()
