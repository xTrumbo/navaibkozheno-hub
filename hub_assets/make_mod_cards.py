"""
Generate 2 crisp 960x540 (16:9) Minecraft Mod catalog card covers for the Unified
Multi-Hub "НАВАЙБКОЖЕНО" in Brutal TG Minimal + Minecraft Emerald/Voxel framing:

  1. card_mod_bosses.png  - Mod #1 "БОССЫ ИЗ ТИКТОКА": Voxel Crimson Mech-Golem Titan
                            standing on Minecraft grass/deepslate/diamond-ore terrain with
                            pixel Diamond Sword + badges "JAVA / BEDROCK", "1.20.1 – 1.21.4",
                            "[ VIBE MOD ]".
  2. card_mod_weapons.png - Mod #2 "ПУШКИ ИЗ МОСТА В MINECRAFT": Voxel Golden Minigun
                            firing glowing voxel tracers + cubic Minecraft obsidian/blue
                            "×2" multiplier portal-gate + badge "MINECRAFT MOD".

Rendered at 2x supersampling (1920x1080 -> 960x540 LANCZOS) using Pillow + NumPy.
Windows Segoe UI / Bahnschrift / Consolas fonts; ZERO Unicode emojis (100% PIL vector/voxel geometry).
"""

from __future__ import annotations

import math
import os
from pathlib import Path
from typing import Sequence

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

OUT_DIR = Path(__file__).resolve().parent
FONTS_DIR = Path(r"C:\Windows\Fonts")

FONT_SEGOE_BOLD = str(FONTS_DIR / "segoeuib.ttf")
FONT_SEGOE_BLACK = str(FONTS_DIR / "seguibl.ttf")
FONT_BAHNSCHRIFT = str(FONTS_DIR / "bahnschrift.ttf")
FONT_CONSOLAS_BOLD = str(FONTS_DIR / "consolab.ttf")

# Brand Palette — Brutal TG Minimal + Minecraft Emerald/Diamond Voxel Accents
BG_DARK = (10, 10, 13)         # #0A0A0D
SURFACE = (20, 21, 26)         # #14151A
BORDER = (36, 38, 48)          # #242630
LIME = (198, 255, 46)          # #C6FF2E acid lime
LIME_INK = (10, 12, 16)        # #0A0C10 matte dark ink
EMERALD = (34, 229, 139)       # #22E58B minecraft emerald
CYAN = (18, 216, 255)          # #12D8FF minecraft diamond / blue gate
WHITE = (250, 252, 255)        # #FAFCFF
SLATE = (165, 175, 190)        # #A5AFBE
CRIMSON = (255, 43, 85)        # #FF2B55
GOLD = (255, 196, 46)          # #FFC42E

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


def draw_solid_text_with_shadow(
    canvas: Image.Image,
    pos: tuple[float, float],
    text: str,
    font: ImageFont.FreeTypeFont,
    fill: tuple[int, int, int, int],
    anchor: str = "mm",
    shadow_offset: tuple[int, int] = (0, 8),
    shadow_alpha: int = 190,
    shadow_blur: int = 10,
    stroke_width: int = 0,
    stroke_fill: tuple[int, int, int, int] = (10, 10, 13, 255),
) -> None:
    tmp_draw = ImageDraw.Draw(canvas)
    bbox = tmp_draw.textbbox(pos, text, font=font, anchor=anchor, stroke_width=stroke_width)
    pad = max(shadow_blur * 3, stroke_width * 2, 20)
    x0 = max(0, int(math.floor(bbox[0])) - pad)
    y0 = max(0, int(math.floor(bbox[1])) - pad)
    x1 = min(canvas.width, int(math.ceil(bbox[2])) + pad)
    y1 = min(canvas.height, int(math.ceil(bbox[3])) + pad)
    rw, rh = x1 - x0, y1 - y0
    if rw <= 0 or rh <= 0:
        return
    local_pos = (pos[0] - x0, pos[1] - y0)

    if shadow_alpha > 0:
        sh_mask = Image.new("L", (rw, rh), 0)
        ImageDraw.Draw(sh_mask).text(
            (local_pos[0] + shadow_offset[0], local_pos[1] + shadow_offset[1]),
            text,
            font=font,
            fill=shadow_alpha,
            anchor=anchor,
            stroke_width=stroke_width,
        )
        if shadow_blur > 0:
            sh_mask = sh_mask.filter(ImageFilter.GaussianBlur(shadow_blur))
        sh_layer = Image.new("RGBA", (rw, rh), (0, 0, 0, 255))
        sh_layer.putalpha(sh_mask)
        canvas.alpha_composite(sh_layer, dest=(x0, y0))

    fg = Image.new("RGBA", (rw, rh), (0, 0, 0, 0))
    ImageDraw.Draw(fg).text(
        local_pos,
        text,
        font=font,
        fill=fill,
        anchor=anchor,
        stroke_width=stroke_width,
        stroke_fill=stroke_fill,
    )
    canvas.alpha_composite(fg, dest=(x0, y0))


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


def shade_rgb(rgb: tuple[int, int, int], mult: float) -> tuple[int, int, int]:
    return (
        int(max(0, min(255, round(rgb[0] * mult)))),
        int(max(0, min(255, round(rgb[1] * mult)))),
        int(max(0, min(255, round(rgb[2] * mult)))),
    )


def quad_interp(
    p00: tuple[float, float],
    p10: tuple[float, float],
    p11: tuple[float, float],
    p01: tuple[float, float],
    u: float,
    v: float,
) -> tuple[float, float]:
    """Bilinear interpolation inside a 4-point parallelogram face."""
    x = (1 - u) * (1 - v) * p00[0] + u * (1 - v) * p10[0] + u * v * p11[0] + (1 - u) * v * p01[0]
    y = (1 - u) * (1 - v) * p00[1] + u * (1 - v) * p10[1] + u * v * p11[1] + (1 - u) * v * p01[1]
    return (x, y)


def fill_face_texel(
    draw: ImageDraw.ImageDraw,
    face: Sequence[tuple[float, float]],
    u0: float,
    v0: float,
    u1: float,
    v1: float,
    color: tuple[int, int, int, int],
) -> None:
    p00, p10, p11, p01 = face
    poly = [
        quad_interp(p00, p10, p11, p01, u0, v0),
        quad_interp(p00, p10, p11, p01, u1, v0),
        quad_interp(p00, p10, p11, p01, u1, v1),
        quad_interp(p00, p10, p11, p01, u0, v1),
    ]
    draw.polygon(poly, fill=color)


class IsoVoxelRenderer:
    """
    Clean 3D isometric voxel renderer for authentic Minecraft-style blocks, mobs,
    weapons, and portals in pure Pillow geometry.
    Coordinate system:
      +x -> down-right
      +z -> down-left
      +y -> straight UP
    """

    def __init__(self, origin_x: float, origin_y: float, unit: float, pitch_deg: float = 27.0) -> None:
        self.ox = origin_x
        self.oy = origin_y
        self.unit = unit
        rad = math.radians(pitch_deg)
        self.ux = unit * math.cos(rad)
        self.uy = unit * math.sin(rad)
        self.boxes: list[dict] = []

    def proj(self, x: float, y: float, z: float) -> tuple[float, float]:
        sx = self.ox + (x - z) * self.ux
        sy = self.oy + (x + z) * self.uy - y * self.unit
        return (sx, sy)

    def add_box(
        self,
        x: float,
        y: float,
        z: float,
        sx: float = 1.0,
        sy: float = 1.0,
        sz: float = 1.0,
        style: str = "solid",
        color: tuple[int, int, int] = (90, 96, 112),
        outline: tuple[int, int, int, int] | None = (10, 12, 18, 220),
        outline_width: int = 2,
        accent: tuple[int, int, int] | None = None,
        layer_bias: float = 0.0,
    ) -> None:
        self.boxes.append(
            {
                "x": x,
                "y": y,
                "z": z,
                "sx": sx,
                "sy": sy,
                "sz": sz,
                "style": style,
                "color": color,
                "outline": outline,
                "outline_width": outline_width,
                "accent": accent,
                "layer_bias": layer_bias,
            }
        )

    def _draw_textured_block(self, draw: ImageDraw.ImageDraw, b: dict) -> None:
        x, y, z = b["x"], b["y"], b["z"]
        sx, sy, sz = b["sx"], b["sy"], b["sz"]
        style = b["style"]
        base_col = b["color"]
        accent = b["accent"]

        # 8 corners of the cuboid
        # Visible isometric faces:
        #   top:   y + sy  (p00=(x,y+sy,z), p10=(x+sx,y+sy,z), p11=(x+sx,y+sy,z+sz), p01=(x,y+sy,z+sz))
        #   left:  z + sz  (p00=(x,y+sy,z+sz), p10=(x+sx,y+sy,z+sz), p11=(x+sx,y,z+sz), p01=(x,y,z+sz))
        #   right: x + sx  (p00=(x+sx,y+sy,z+sz), p10=(x+sx,y+sy,z), p11=(x+sx,y,z), p01=(x+sx,y,z+sz))
        top_face = [
            self.proj(x, y + sy, z),
            self.proj(x + sx, y + sy, z),
            self.proj(x + sx, y + sy, z + sz),
            self.proj(x, y + sy, z + sz),
        ]
        left_face = [
            self.proj(x, y + sy, z + sz),
            self.proj(x + sx, y + sy, z + sz),
            self.proj(x + sx, y, z + sz),
            self.proj(x, y, z + sz),
        ]
        right_face = [
            self.proj(x + sx, y + sy, z + sz),
            self.proj(x + sx, y + sy, z),
            self.proj(x + sx, y, z),
            self.proj(x + sx, y, z + sz),
        ]

        if style == "grass":
            # Minecraft Grass Block: lush emerald-lime pixel top + stepped grass overhang on dark soil
            top_c = (44, 212, 128)
            soil_l = (56, 46, 42)
            soil_r = (38, 32, 30)
            draw.polygon(top_face, fill=(*top_c, 255))
            draw.polygon(left_face, fill=(*soil_l, 255))
            draw.polygon(right_face, fill=(*soil_r, 255))
            # Top pixel grass variance (4x4)
            grass_tex = [
                (0, 0, (66, 232, 146)), (2, 1, (32, 184, 108)), (1, 3, (124, 245, 96)),
                (3, 2, (58, 224, 140)), (0, 2, (34, 192, 114)), (2, 3, (78, 236, 148)),
            ]
            for gx, gy, gc in grass_tex:
                fill_face_texel(draw, top_face, gx / 4, gy / 4, (gx + 1) / 4, (gy + 1) / 4, (*gc, 255))
            # Jagged Minecraft pixel grass lip along top of left & right faces
            lip_depths = [0.28, 0.42, 0.24, 0.36]
            for i, d_v in enumerate(lip_depths):
                fill_face_texel(draw, left_face, i / 4, 0.0, (i + 1) / 4, d_v, (32, 190, 112, 255))
                fill_face_texel(draw, right_face, i / 4, 0.0, (i + 1) / 4, d_v, (22, 148, 86, 255))
            # Subtle dirt pixel pebbles
            for px, py in [(0, 2), (2, 3), (3, 2)]:
                fill_face_texel(draw, left_face, px / 4, py / 4, (px + 1) / 4, (py + 1) / 4, (74, 62, 56, 255))
                fill_face_texel(draw, right_face, px / 4, py / 4, (px + 1) / 4, (py + 1) / 4, (48, 40, 38, 255))

        elif style in ("deepslate", "diamond_ore", "emerald_ore"):
            top_c = (48, 52, 66)
            left_c = (36, 40, 52)
            right_c = (24, 27, 36)
            draw.polygon(top_face, fill=(*top_c, 255))
            draw.polygon(left_face, fill=(*left_c, 255))
            draw.polygon(right_face, fill=(*right_c, 255))
            # Deepslate pixel strata
            for face, shade in [(top_face, 1.15), (left_face, 1.0), (right_face, 0.78)]:
                for px, py in [(0, 1), (2, 0), (1, 3), (3, 2)]:
                    c = shade_rgb((54, 60, 76), shade)
                    fill_face_texel(draw, face, px / 4, py / 4, (px + 1) / 4, (py + 1) / 4, (*c, 255))
            if style in ("diamond_ore", "emerald_ore"):
                ore_c = CYAN if style == "diamond_ore" else LIME
                ore_hi = (175, 248, 255) if style == "diamond_ore" else (232, 255, 165)
                ore_cells = [(1, 1), (2, 1), (2, 2), (0, 3), (3, 2)]
                for face, mult in [(left_face, 1.0), (right_face, 0.80), (top_face, 1.05)]:
                    for idx_o, (ox, oy) in enumerate(ore_cells):
                        col_o = ore_hi if idx_o == 1 else shade_rgb(ore_c, mult)
                        fill_face_texel(draw, face, ox / 4, oy / 4, (ox + 1) / 4, (oy + 1) / 4, (*col_o, 255))

        elif style == "obsidian":
            top_c = (34, 26, 56)
            left_c = (22, 18, 38)
            right_c = (14, 11, 26)
            draw.polygon(top_face, fill=(*top_c, 255))
            draw.polygon(left_face, fill=(*left_c, 255))
            draw.polygon(right_face, fill=(*right_c, 255))
            for face, mult in [(top_face, 1.15), (left_face, 1.0), (right_face, 0.78)]:
                for px, py in [(0, 0), (2, 1), (1, 2), (3, 3)]:
                    c = shade_rgb((66, 48, 108), mult)
                    fill_face_texel(draw, face, px / 4, py / 4, (px + 1) / 4, (py + 1) / 4, (*c, 255))
            if accent is not None:
                # Glowing crying-obsidian / multiplier rune square on front face
                fill_face_texel(draw, left_face, 0.25, 0.25, 0.75, 0.75, (*accent, 235))
                fill_face_texel(draw, top_face, 0.30, 0.30, 0.70, 0.70, (*accent, 200))

        elif style == "gold_block":
            top_c = (255, 224, 92)
            left_c = (242, 178, 34)
            right_c = (186, 122, 16)
            draw.polygon(top_face, fill=(*top_c, 255))
            draw.polygon(left_face, fill=(*left_c, 255))
            draw.polygon(right_face, fill=(*right_c, 255))
            # Classic Minecraft gold-block inner pixel specular sheen
            fill_face_texel(draw, top_face, 0.12, 0.12, 0.55, 0.45, (255, 246, 178, 255))
            fill_face_texel(draw, left_face, 0.12, 0.12, 0.88, 0.28, (255, 218, 92, 255))
            fill_face_texel(draw, left_face, 0.16, 0.62, 0.84, 0.84, (206, 138, 18, 255))
            fill_face_texel(draw, right_face, 0.14, 0.14, 0.86, 0.32, (224, 156, 26, 255))

        elif style == "emissive":
            top_c = shade_rgb(base_col, 1.15)
            left_c = base_col
            right_c = shade_rgb(base_col, 0.82)
            draw.polygon(top_face, fill=(*top_c, 255))
            draw.polygon(left_face, fill=(*left_c, 255))
            draw.polygon(right_face, fill=(*right_c, 255))
            fill_face_texel(draw, left_face, 0.2, 0.2, 0.8, 0.8, (255, 255, 255, 160))

        else:
            # Crisp shaded voxel solid with subtle top bevel highlight
            top_c = shade_rgb(base_col, 1.24)
            left_c = base_col
            right_c = shade_rgb(base_col, 0.66)
            draw.polygon(top_face, fill=(*top_c, 255))
            draw.polygon(left_face, fill=(*left_c, 255))
            draw.polygon(right_face, fill=(*right_c, 255))
            # Subtle pixel highlight along upper edge of left face
            fill_face_texel(draw, left_face, 0.0, 0.0, 1.0, 0.12, (*shade_rgb(base_col, 1.35), 110))
            if accent is not None:
                # Optional voxel detail strip (e.g. mech chest vents / armor trim)
                fill_face_texel(draw, left_face, 0.18, 0.22, 0.82, 0.36, (*accent, 235))
                fill_face_texel(draw, left_face, 0.18, 0.50, 0.82, 0.64, (*accent, 235))

        # Crisp Minecraft-style voxel outlines
        if b["outline"] is not None and b["outline_width"] > 0:
            oc = b["outline"]
            ow = b["outline_width"]
            for face in (top_face, left_face, right_face):
                draw.line(list(face) + [face[0]], fill=oc, width=ow)

    def render(self, canvas: Image.Image) -> None:
        # Strict isometric back-to-front painter's sort:
        # Objects with smaller (x + z) are farther back; tie-break by lower y (bottom-to-top).
        ordered = sorted(
            self.boxes,
            key=lambda b: (
                b["layer_bias"],
                (b["x"] + b["sx"] * 0.5) + (b["z"] + b["sz"] * 0.5),
                b["y"] + b["sy"] * 0.5,
            ),
        )
        ov = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
        draw = ImageDraw.Draw(ov, "RGBA")
        for b in ordered:
            self._draw_textured_block(draw, b)
        canvas.alpha_composite(ov)


def draw_pixel_diamond_sword(
    canvas: Image.Image,
    cx: float,
    cy: float,
    px_size: int,
    angle_deg: float = -18.0,
) -> None:
    """Render an authentic 16x16 Minecraft Diamond Sword in crisp pixel geometry (ZERO emoji!)."""
    # Classic 14x14 pixel grid (blade cyan/white, guard dark-gold, handle brown, pommel cyan-gold)
    palette = {
        "O": (12, 16, 26, 255),      # dark pixel outline
        "D": (18, 216, 255, 255),    # diamond cyan
        "L": (150, 246, 255, 255),   # bright highlight
        "S": (12, 146, 198, 255),    # deep diamond shadow
        "G": (255, 196, 46, 255),    # gold guard
        "K": (168, 108, 18, 255),    # dark gold shadow
        "H": (118, 72, 40, 255),     # wood handle
        "E": (198, 255, 46, 255),    # acid-lime vibe gleam
    }
    grid = [
        "...........OOO",
        "..........OLLO",
        ".........OLDLO",
        "........OLDLSO",
        ".......OLDLSO.",
        "......OLDLSO..",
        "..OO.OLDLSO...",
        ".OGGO.DLSO....",
        "..OOKGDLO.....",
        "...OOHKO......",
        "..OHO.OGGO....",
        ".OHO...OO.....",
        "OGEO..........",
        "OOO...........",
    ]
    rows = len(grid)
    cols = len(grid[0])
    pad = px_size * 2
    img = Image.new("RGBA", (cols * px_size + pad * 2, rows * px_size + pad * 2), (0, 0, 0, 0))
    d = ImageDraw.Draw(img, "RGBA")
    for r, row in enumerate(grid):
        for c, ch in enumerate(row):
            if ch in palette:
                x0 = pad + c * px_size
                y0 = pad + r * px_size
                d.rectangle((x0, y0, x0 + px_size, y0 + px_size), fill=palette[ch])
    if abs(angle_deg) > 0.1:
        img = img.rotate(angle_deg, resample=Image.Resampling.BICUBIC, expand=True)
    canvas.alpha_composite(img, dest=(int(cx - img.width / 2), int(cy - img.height / 2)))


def draw_pixel_emerald(
    canvas: Image.Image,
    cx: float,
    cy: float,
    px_size: int,
) -> None:
    """Authentic crisp Minecraft Emerald crystal icon drawn with pixel rectangles."""
    palette = {
        "O": (10, 14, 18, 255),
        "E": (34, 229, 139, 255),
        "L": (198, 255, 46, 255),
        "W": (232, 255, 220, 255),
        "D": (16, 148, 86, 255),
    }
    grid = [
        "..OOOO..",
        ".OLLLLOO",
        "OLWWEEEO",
        "OLWEEEEO",
        "OEEEEEDO",
        "OEEEEDDO",
        ".OEDDDDO",
        "..OOOO..",
    ]
    rows, cols = len(grid), len(grid[0])
    img = Image.new("RGBA", (cols * px_size, rows * px_size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img, "RGBA")
    for r, row in enumerate(grid):
        for c, ch in enumerate(row):
            if ch in palette:
                d.rectangle((c * px_size, r * px_size, (c + 1) * px_size, (r + 1) * px_size), fill=palette[ch])
    canvas.alpha_composite(img, dest=(int(cx - img.width / 2), int(cy - img.height / 2)))


def draw_mini_voxel_icon(draw: ImageDraw.ImageDraw, cx: float, cy: float, r: float, top_c: tuple[int, int, int], left_c: tuple[int, int, int], right_c: tuple[int, int, int]) -> None:
    """Tiny crisp isometric cube icon inside badge pills (replaces emoji pickaxe/cube!)."""
    dx = r * 0.88
    dy = r * 0.50
    top_p = [(cx, cy - r), (cx + dx, cy - dy), (cx, cy), (cx - dx, cy - dy)]
    left_p = [(cx - dx, cy - dy), (cx, cy), (cx, cy + r), (cx - dx, cy + dy)]
    right_p = [(cx + dx, cy - dy), (cx, cy), (cx, cy + r), (cx + dx, cy + dy)]
    draw.polygon(top_p, fill=(*top_c, 255))
    draw.polygon(left_p, fill=(*left_c, 255))
    draw.polygon(right_p, fill=(*right_c, 255))
    draw.line([top_p[0], top_p[1], right_p[3], right_p[2], left_p[3], left_p[0], top_p[0]], fill=(10, 12, 18, 220), width=max(2, int(r * 0.14)))


def draw_brutal_voxel_backdrop(canvas: Image.Image) -> None:
    """Matte obsidian #0A0A0D background with crisp pixel-grid & subtle voxel starfield."""
    S = SCALE
    canvas.paste(Image.new("RGBA", (W, H), (*BG_DARK, 255)), (0, 0))
    paste_radial_glow(canvas, W * 0.48, H * 0.50, W * 0.65, H * 0.68, (22, 26, 36), 0.72, power=1.8)

    grid = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gd = ImageDraw.Draw(grid)
    step = 40 * S
    for x in range(0, W, step):
        gd.line([(x, 0), (x, H)], fill=(54, 62, 80, 22), width=1 * S)
    for y in range(0, H, step):
        gd.line([(0, y), (W, y)], fill=(54, 62, 80, 22), width=1 * S)
    # Scattered crisp floating background pixel squares (Minecraft particle vibe)
    rng = np.random.default_rng(1337)
    for _ in range(34):
        px = int(rng.uniform(0.05, 0.95) * W)
        py = int(rng.uniform(0.06, 0.88) * H)
        ps = int(rng.choice([4, 6, 8, 10]) * S)
        col = [EMERALD, LIME, CYAN, (92, 104, 130)][int(rng.integers(0, 4))]
        alpha = int(rng.uniform(45, 135))
        gd.rectangle((px, py, px + ps, py + ps), fill=(*col, alpha))
    canvas.alpha_composite(grid)


def apply_mod_card_frame(
    canvas: Image.Image,
    top_right_pill: str,
    second_pill: str | None = None,
    bottom_right_tag: str | None = None,
    top_pill_filled_lime: bool = False,
) -> None:
    """
    Brutal TG Minimal frame with emerald/lime tactical corner brackets and right-aligned
    badges (leaving top-left and bottom-left completely clear for Hub HTML overlays!).
    """
    S = SCALE

    # Subtle edge scrim so badges pop cleanly
    ys = np.linspace(0.0, 1.0, H, dtype=np.float32)[:, None]
    bot_a = np.clip((ys - 0.78) / 0.22, 0.0, 1.0) ** 1.8 * 0.40
    top_a = np.clip((0.15 - ys) / 0.15, 0.0, 1.0) ** 1.8 * 0.28
    a = np.clip(np.maximum(bot_a, top_a) * 255.0, 0, 255).astype(np.uint8)
    vig = np.zeros((H, W, 4), dtype=np.uint8)
    vig[:, :, 0] = BG_DARK[0]
    vig[:, :, 1] = BG_DARK[1]
    vig[:, :, 2] = BG_DARK[2]
    vig[:, :, 3] = np.repeat(a, W, axis=1)
    canvas.alpha_composite(Image.fromarray(vig, mode="RGBA"))

    # Crisp outer border + Minecraft-Emerald / Acid-Lime tactical corner brackets
    d = ImageDraw.Draw(canvas, "RGBA")
    pad = 12 * S
    d.rectangle((0, 0, W - 1, H - 1), outline=(*BORDER, 255), width=3 * S)
    arm = 18 * S
    th = 3 * S
    x0, y0, x1, y1 = pad, pad, W - pad, H - pad
    for c_col, segs in [
        ((*LIME, 215), [[(x0, y0 + arm), (x0, y0), (x0 + arm, y0)], [(x1 - arm, y1), (x1, y1), (x1, y1 - arm)]]),
        ((*EMERALD, 215), [[(x1 - arm, y0), (x1, y0), (x1, y0 + arm)], [(x0, y1 - arm), (x0, y1), (x0 + arm, y1)]]),
    ]:
        for seg in segs:
            d.line(seg, fill=c_col, width=th)

    # Top-right primary badge pill (with crisp mini 3D voxel cube icon!)
    f_pill = load_font(FONT_SEGOE_BLACK, 19 * S)
    tw = ImageDraw.Draw(canvas).textlength(top_right_pill, font=f_pill)
    icon_sp = 30 * S
    pill_w = int(tw + icon_sp + 40 * S)
    pill_h = 44 * S
    px1 = W - 26 * S
    px0 = px1 - pill_w
    py0 = 24 * S
    py1 = py0 + pill_h

    if top_pill_filled_lime:
        draw_pill(
            canvas,
            (px0, py0, px1, py1),
            radius=13 * S,
            fill_rgba=(*LIME, 255),
            border_rgba=(232, 255, 145, 255),
            border_width=2 * S,
            glow_color=LIME,
            glow_radius=14 * S,
            glow_alpha=0.38,
        )
        pd = ImageDraw.Draw(canvas, "RGBA")
        draw_mini_voxel_icon(pd, px0 + 25 * S, (py0 + py1) / 2, 11 * S, (24, 34, 28), (12, 16, 18), (40, 52, 42))
        pd.text((px0 + 44 * S, (py0 + py1) / 2 - 1 * S), top_right_pill, font=f_pill, fill=(*LIME_INK, 255), anchor="lm")
    else:
        draw_pill(
            canvas,
            (px0, py0, px1, py1),
            radius=13 * S,
            fill_rgba=(*SURFACE, 242),
            border_rgba=(*EMERALD, 235),
            border_width=3 * S,
            glow_color=EMERALD,
            glow_radius=12 * S,
            glow_alpha=0.28,
        )
        pd = ImageDraw.Draw(canvas, "RGBA")
        draw_mini_voxel_icon(pd, px0 + 25 * S, (py0 + py1) / 2, 11 * S, LIME, EMERALD, (16, 142, 82))
        pd.text((px0 + 44 * S, (py0 + py1) / 2 - 1 * S), top_right_pill, font=f_pill, fill=(*WHITE, 255), anchor="lm")

    # Optional second stacked version pill right below top-right pill (e.g. "1.20.1 – 1.21.4")
    if second_pill:
        f_ver = load_font(FONT_CONSOLAS_BOLD, 17 * S)
        vw = ImageDraw.Draw(canvas).textlength(second_pill, font=f_ver)
        vp_w = int(vw + 32 * S)
        vp_h = 34 * S
        vy0 = py1 + 10 * S
        vy1 = vy0 + vp_h
        vx1 = px1
        vx0 = vx1 - vp_w
        draw_pill(
            canvas,
            (vx0, vy0, vx1, vy1),
            radius=10 * S,
            fill_rgba=(*BG_DARK, 228),
            border_rgba=(*LIME, 200),
            border_width=2 * S,
        )
        ImageDraw.Draw(canvas, "RGBA").text(
            ((vx0 + vx1) / 2, (vy0 + vy1) / 2),
            second_pill,
            font=f_ver,
            fill=(*LIME, 255),
            anchor="mm",
        )

    # Optional bottom-right monospace "[ VIBE MOD ]" tag (never touches bottom-left Hub overlay!)
    if bottom_right_tag:
        f_tag = load_font(FONT_CONSOLAS_BOLD, 17 * S)
        bt_w = int(ImageDraw.Draw(canvas).textlength(bottom_right_tag, font=f_tag) + 1.8 * S * len(bottom_right_tag) + 30 * S)
        bt_h = 36 * S
        bx1 = W - 26 * S
        bx0 = bx1 - bt_w
        by1 = H - 24 * S
        by0 = by1 - bt_h
        draw_pill(
            canvas,
            (bx0, by0, bx1, by1),
            radius=10 * S,
            fill_rgba=(*SURFACE, 232),
            border_rgba=(*BORDER, 255),
            border_width=2 * S,
        )
        draw_spaced_text(
            canvas,
            ((bx0 + bx1) / 2, (by0 + by1) / 2),
            bottom_right_tag,
            f_tag,
            fill=(*SLATE, 245),
            tracking=1.8 * S,
            anchor_x="m",
            anchor_y="m",
        )


# =============================================================================
# MOD CARD 1: card_mod_bosses.png — "БОССЫ ИЗ ТИКТОКА" (Voxel Block-Titan / Mech-Golem)
# Badges: "JAVA / BEDROCK", "1.20.1 – 1.21.4", "[ VIBE MOD ]"
# =============================================================================
def build_card_mod_bosses() -> Path:
    S = SCALE
    canvas = Image.new("RGBA", (W, H), (*BG_DARK, 255))
    draw_brutal_voxel_backdrop(canvas)

    # Dramatic atmospheric glows: Crimson behind Voxel Mech-Titan, Emerald & Cyan around terrain ores
    paste_radial_glow(canvas, W * 0.44, H * 0.45, W * 0.34, H * 0.42, CRIMSON, 0.28, power=2.0)
    paste_radial_glow(canvas, W * 0.44, H * 0.44, W * 0.16, H * 0.20, CYAN, 0.22, power=2.1)
    paste_radial_glow(canvas, W * 0.22, H * 0.72, W * 0.22, H * 0.24, EMERALD, 0.20, power=2.1)
    paste_radial_glow(canvas, W * 0.72, H * 0.66, W * 0.22, H * 0.24, LIME, 0.15, power=2.2)

    # Subtle distant blocky Cyber-Dragon silhouette flying in upper-left night sky (depth!)
    sky_ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    skd = ImageDraw.Draw(sky_ov)
    # Blocky dragon wing & horned head silhouette in deep dark slate + glowing cyan eyes
    dx, dy = 190 * S, 132 * S
    skd.polygon(
        [(dx - 90 * S, dy - 18 * S), (dx - 24 * S, dy - 42 * S), (dx + 8 * S, dy - 4 * S), (dx - 52 * S, dy + 16 * S)],
        fill=(24, 28, 40, 200),
        outline=(44, 54, 76, 170),
    )
    skd.polygon(
        [(dx + 22 * S, dy - 12 * S), (dx + 96 * S, dy - 48 * S), (dx + 108 * S, dy - 6 * S), (dx + 38 * S, dy + 14 * S)],
        fill=(24, 28, 40, 200),
        outline=(44, 54, 76, 170),
    )
    skd.rectangle((dx - 16 * S, dy - 14 * S, dx + 28 * S, dy + 14 * S), fill=(28, 32, 46, 225), outline=(56, 68, 92, 190), width=2 * S)
    # Glowing voxel dragon eyes
    skd.rectangle((dx - 6 * S, dy - 4 * S, dx + 4 * S, dy + 4 * S), fill=(*CYAN, 240))
    skd.rectangle((dx + 12 * S, dy - 4 * S, dx + 22 * S, dy + 4 * S), fill=(*CYAN, 240))
    canvas.alpha_composite(sky_ov)

    # 3D Isometric Minecraft Voxel Terrain + Towering Crimson Mech-Golem Titan!
    # Lowered slightly (origin_y = 0.725, unit = 44) so the Titan's head & horns clear the top HP bar cleanly!
    iso = IsoVoxelRenderer(origin_x=W * 0.455, origin_y=H * 0.725, unit=44.0 * S, pitch_deg=26.5)

    # 1) Ground platform: 7x7 isometric Minecraft island of Grass, Deepslate, Diamond & Emerald Ores!
    for gx in range(-3, 4):
        for gz in range(-3, 4):
            # Rounded corner island silhouette
            if abs(gx) == 3 and abs(gz) == 3:
                continue
            # Sub-layer bedrock/deepslate + gleaming ores along visible front cliff edges
            if gx == 3 or gz == 3 or (abs(gx) + abs(gz) >= 4):
                sub_style = "deepslate"
                if (gx, gz) in [(2, 3), (3, 1), (-1, 3)]:
                    sub_style = "diamond_ore"
                elif (gx, gz) in [(0, 3), (3, 2), (3, -1)]:
                    sub_style = "emerald_ore"
                iso.add_box(gx, -1.0, gz, 1.0, 1.0, 1.0, style=sub_style, outline_width=2 * S, layer_bias=0.0)

            # Top terrain layer (mostly lush Minecraft grass + obsidian arena tiles under boss)
            is_arena = (-1 <= gx <= 1 and -1 <= gz <= 1)
            if is_arena:
                accent = EMERALD if (gx == 1 and gz == 1) else (CRIMSON if (gx == -1 and gz == 1) else None)
                iso.add_box(gx, 0.0, gz, 1.0, 1.0, 1.0, style="obsidian", accent=accent, outline_width=2 * S, layer_bias=0.0)
            else:
                # Raised grass step in back-left for vertical Minecraft terrain depth
                y_off = 0.35 if (gx <= -2 and gz <= -1) else 0.0
                iso.add_box(gx, y_off, gz, 1.0, 1.0, 1.0, style="grass", outline_width=2 * S, layer_bias=0.0)

    # 2) Voxel Crimson Mech-Golem Boss (standing proudly on the obsidian arena y = 1.0..6.4!)
    arm_red = (212, 34, 68)
    arm_dark = (142, 20, 46)
    steel = (52, 58, 76)
    steel_hi = (88, 98, 122)

    # Heavy blocky legs & armored boots (planted firmly at y=1.0)
    iso.add_box(-1.05, 1.0, -0.35, 0.85, 0.65, 0.95, style="solid", color=steel, outline_width=2 * S, layer_bias=1.0)
    iso.add_box(0.25, 1.0, -0.35, 0.85, 0.65, 0.95, style="solid", color=steel, outline_width=2 * S, layer_bias=1.0)
    iso.add_box(-0.95, 1.65, -0.25, 0.72, 1.15, 0.75, style="solid", color=arm_dark, outline_width=2 * S, layer_bias=1.0)
    iso.add_box(0.28, 1.65, -0.25, 0.72, 1.15, 0.75, style="solid", color=arm_dark, outline_width=2 * S, layer_bias=1.0)

    # Waist / steel pelvis block
    iso.add_box(-0.95, 2.75, -0.45, 1.95, 0.55, 1.05, style="solid", color=steel, outline_width=2 * S, layer_bias=1.0)

    # Massive Iron-Golem / Mech-Titan Armored Chest Torso
    iso.add_box(-1.25, 3.30, -0.65, 2.55, 1.85, 1.40, style="solid", color=arm_red, accent=(255, 118, 146), outline_width=2 * S, layer_bias=1.0)

    # Glowing Voxel Cyan Arc-Core protruding from chest front!
    iso.add_box(-0.42, 3.82, 0.68, 0.88, 0.84, 0.28, style="solid", color=steel_hi, outline_width=2 * S, layer_bias=1.0)
    iso.add_box(-0.26, 3.98, 0.84, 0.56, 0.52, 0.20, style="emissive", color=CYAN, outline_width=2 * S, layer_bias=1.0)

    # Huge blocky Shoulder Pauldrons (gold + crimson trim)
    iso.add_box(-2.05, 4.35, -0.75, 0.90, 1.05, 1.45, style="solid", color=arm_dark, outline_width=2 * S, layer_bias=1.0)
    iso.add_box(-2.10, 5.25, -0.65, 0.82, 0.28, 1.25, style="gold_block", outline_width=2 * S, layer_bias=1.0)
    iso.add_box(1.20, 4.35, -0.75, 0.90, 1.05, 1.45, style="solid", color=arm_dark, outline_width=2 * S, layer_bias=1.0)
    iso.add_box(1.32, 5.25, -0.65, 0.82, 0.28, 1.25, style="gold_block", outline_width=2 * S, layer_bias=1.0)

    # Left Arm (viewer left, -x): massive blocky forearm + glowing crimson-gold cannon barrel
    iso.add_box(-2.00, 2.75, -0.45, 0.78, 1.60, 0.95, style="solid", color=arm_red, outline_width=2 * S, layer_bias=1.0)
    iso.add_box(-2.08, 2.35, 0.25, 0.86, 0.80, 0.95, style="solid", color=steel, outline_width=2 * S, layer_bias=1.0)
    iso.add_box(-1.85, 2.55, 1.12, 0.42, 0.42, 0.30, style="emissive", color=CRIMSON, outline_width=2 * S, layer_bias=1.0)

    # Right Arm (viewer right, +x): heavy slamming gauntlet w/ Acid-Lime energy fist!
    iso.add_box(1.28, 2.70, -0.40, 0.80, 1.65, 0.95, style="solid", color=arm_red, outline_width=2 * S, layer_bias=1.0)
    iso.add_box(1.22, 2.15, 0.05, 0.95, 0.78, 1.10, style="solid", color=steel_hi, outline_width=2 * S, layer_bias=1.0)
    iso.add_box(1.42, 2.32, 1.05, 0.56, 0.46, 0.24, style="emissive", color=LIME, outline_width=2 * S, layer_bias=1.0)

    # Blocky Mech-Golem Head + Twin Horns + Glowing Acid-Lime Visor!
    iso.add_box(-0.68, 5.15, -0.52, 1.40, 1.15, 1.20, style="solid", color=(48, 20, 42), outline_width=2 * S, layer_bias=1.0)
    # Glowing voxel visor eyes on front face (+z)
    iso.add_box(-0.48, 5.54, 0.58, 0.40, 0.28, 0.18, style="emissive", color=LIME, outline_width=2 * S, layer_bias=1.0)
    iso.add_box(0.12, 5.54, 0.58, 0.40, 0.28, 0.18, style="emissive", color=LIME, outline_width=2 * S, layer_bias=1.0)
    # Crimson-gold crown horns on top of head
    iso.add_box(-0.78, 6.22, -0.15, 0.30, 0.52, 0.32, style="gold_block", outline_width=2 * S, layer_bias=1.0)
    iso.add_box(0.52, 6.22, -0.15, 0.30, 0.52, 0.32, style="gold_block", outline_width=2 * S, layer_bias=1.0)

    # 3) Floating voxel energy cubes & Minecraft loot blocks around the arena (never obstructing boss face!)
    iso.add_box(-2.65, 1.40, 1.75, 0.45, 0.45, 0.45, style="emissive", color=EMERALD, outline_width=2 * S, layer_bias=1.2)
    iso.add_box(2.35, 1.20, 1.35, 0.55, 0.55, 0.55, style="gold_block", outline_width=2 * S, layer_bias=1.2)
    iso.add_box(2.75, 2.55, -0.45, 0.38, 0.38, 0.38, style="emissive", color=LIME, outline_width=2 * S, layer_bias=1.2)
    iso.add_box(-3.10, 3.15, 0.95, 0.36, 0.36, 0.36, style="emissive", color=CYAN, outline_width=2 * S, layer_bias=1.2)

    iso.render(canvas)

    # Glow flares right over the boss's cyan arc-core & lime visor eyes
    core_pt = iso.proj(0.02, 4.24, 1.04)
    paste_radial_glow(canvas, core_pt[0], core_pt[1], 72 * S, 72 * S, CYAN, 0.55, power=2.0)
    eye_pt = iso.proj(0.02, 5.68, 0.76)
    paste_radial_glow(canvas, eye_pt[0], eye_pt[1], 65 * S, 40 * S, LIME, 0.42, power=2.0)

    # Iconic crisp Pixel-Art Minecraft Diamond Sword & Emerald hovering beside the boss!
    paste_radial_glow(canvas, 742 * S, 318 * S, 105 * S, 105 * S, CYAN, 0.24, power=2.1)
    draw_pixel_diamond_sword(canvas, 742 * S, 316 * S, px_size=11 * S, angle_deg=-12.0)
    paste_radial_glow(canvas, 148 * S, 322 * S, 72 * S, 72 * S, EMERALD, 0.28, power=2.0)
    draw_pixel_emerald(canvas, 148 * S, 322 * S, px_size=10 * S)

    # Crisp Minecraft-style Boss Health Bar cleanly ABOVE the Titan's crown horns!
    hb_w = 270 * S
    hb_h = 16 * S
    hb_cx = W * 0.455
    hb_y = 48 * S
    draw_pill(
        canvas,
        (int(hb_cx - hb_w / 2), int(hb_y), int(hb_cx + hb_w / 2), int(hb_y + hb_h)),
        radius=6 * S,
        fill_rgba=(*SURFACE, 235),
        border_rgba=(*CRIMSON, 230),
        border_width=2 * S,
    )
    ImageDraw.Draw(canvas, "RGBA").rounded_rectangle(
        (int(hb_cx - hb_w / 2 + 4 * S), int(hb_y + 4 * S), int(hb_cx + hb_w * 0.28), int(hb_y + hb_h - 4 * S)),
        radius=3 * S,
        fill=(*CRIMSON, 255),
    )
    f_boss_lbl = load_font(FONT_CONSOLAS_BOLD, 14 * S)
    ImageDraw.Draw(canvas, "RGBA").text(
        (hb_cx, hb_y - 14 * S),
        "MECH-TITAN // BOSS",
        font=f_boss_lbl,
        fill=(*WHITE, 225),
        anchor="mm",
    )

    apply_mod_card_frame(
        canvas,
        top_right_pill="JAVA / BEDROCK",
        second_pill="1.20.1 – 1.21.4",
        bottom_right_tag="[ VIBE MOD ]",
        top_pill_filled_lime=False,
    )

    out_img = canvas.convert("RGB").resize((TARGET_W, TARGET_H), Image.Resampling.LANCZOS)
    out_path = OUT_DIR / "card_mod_bosses.png"
    out_img.save(out_path, format="PNG", optimize=True)
    return out_path


# =============================================================================
# MOD CARD 2: card_mod_weapons.png — "ПУШКИ ИЗ МОСТА В MINECRAFT"
# Voxel Golden Minigun + Cubic Minecraft Blue Portal-Gate "×2" + "MINECRAFT MOD"
# =============================================================================
def build_card_mod_weapons() -> Path:
    S = SCALE
    canvas = Image.new("RGBA", (W, H), (*BG_DARK, 255))
    draw_brutal_voxel_backdrop(canvas)

    # Ambient glows: Electric Cyan behind the Minecraft ×2 Portal, Warm Gold & Lime behind Voxel Minigun!
    paste_radial_glow(canvas, W * 0.67, H * 0.48, W * 0.34, H * 0.46, CYAN, 0.34, power=2.0)
    paste_radial_glow(canvas, W * 0.29, H * 0.54, W * 0.28, H * 0.36, GOLD, 0.26, power=2.0)
    paste_radial_glow(canvas, W * 0.32, H * 0.64, W * 0.22, H * 0.24, LIME, 0.16, power=2.1)
    paste_radial_glow(canvas, W * 0.50, H * 0.80, W * 0.38, H * 0.22, EMERALD, 0.16, power=2.1)

    # 1) Isometric Minecraft Voxel Platform & Cubic Obsidian/Blue "×2" Multiplier Portal (Right Half!)
    iso = IsoVoxelRenderer(origin_x=W * 0.625, origin_y=H * 0.725, unit=46.0 * S, pitch_deg=26.5)

    # Stepped Minecraft grass + deepslate + diamond/emerald ore voxel bridge floor
    for gx in range(-4, 4):
        for gz in range(-2, 4):
            if gx == -4 and gz in (-2, 3):
                continue
            if gx == 3 and gz in (-2, 3):
                continue
            if gx == 3 or gz == 3:
                sub = "diamond_ore" if (gx, gz) in [(1, 3), (3, 1), (-2, 3)] else (
                    "emerald_ore" if (gx, gz) in [(-1, 3), (3, 2)] else "deepslate"
                )
                iso.add_box(gx, -1.0, gz, 1.0, 1.0, 1.0, style=sub, outline_width=2 * S, layer_bias=0.0)
            style_top = "obsidian" if (0 <= gx <= 2 and gz == 0) else "grass"
            iso.add_box(gx, 0.0, gz, 1.0, 1.0, 1.0, style=style_top, outline_width=2 * S, layer_bias=0.0)

    # Iconic Cubic Minecraft Obsidian Portal-Gate Archway (4 wide x 5 tall blocks along x = -0.5..3.5, z = 0)
    # Draw terrain + back-left pillar + bottom sill first, then the glowing blue portal curtain INSIDE,
    # then front-right pillar & top lintel so the portal glass sits authentically recessed inside the obsidian!
    for px in range(0, 4):
        acc = CYAN if px in (0, 3) else None
        iso.add_box(px - 0.5, 1.0, -0.5, 0.95, 0.95, 0.95, style="obsidian", accent=acc, outline_width=2 * S, layer_bias=1.0)
    for py in (2.0, 3.0, 4.0):
        iso.add_box(-0.5, py, -0.5, 0.95, 0.95, 0.95, style="obsidian", accent=CYAN if py == 3.0 else None, outline_width=2 * S, layer_bias=1.0)

    # Golden supply/ammo cube stack sitting on the grass blocks in front-left
    iso.add_box(-3.1, 1.0, 1.1, 0.92, 0.92, 0.92, style="gold_block", outline_width=2 * S, layer_bias=1.0)
    iso.add_box(-2.1, 1.0, 1.5, 0.68, 0.68, 0.68, style="emissive", color=EMERALD, outline_width=2 * S, layer_bias=1.0)

    iso.render(canvas)

    # 2) Glowing Translucent Minecraft Blue Multiplier Portal Field recessed cleanly inside the archway!
    p_tl = iso.proj(0.44, 5.00, 0.0)
    p_tr = iso.proj(2.50, 5.00, 0.0)
    p_br = iso.proj(2.50, 1.94, 0.0)
    p_bl = iso.proj(0.44, 1.94, 0.0)
    portal_quad = [p_tl, p_tr, p_br, p_bl]

    portal_ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    pd = ImageDraw.Draw(portal_ov, "RGBA")
    pd.polygon(portal_quad, fill=(18, 198, 255, 195))

    rng_p = np.random.default_rng(77)
    for col_i in range(6):
        for row_i in range(8):
            u0, u1 = col_i / 6.0, (col_i + 1) / 6.0
            v0, v1 = row_i / 8.0, (row_i + 1) / 8.0
            val = float(rng_p.random())
            if val > 0.68:
                tc = (165, 246, 255, 165)
            elif val > 0.35:
                tc = (18, 216, 255, 135)
            else:
                tc = (14, 118, 235, 155)
            fill_face_texel(pd, portal_quad, u0, v0, u1, v1, tc)

    pd.line(portal_quad + [portal_quad[0]], fill=(195, 250, 255, 245), width=4 * S)
    canvas.alpha_composite(portal_ov)

    # Foreground right obsidian pillar & top obsidian lintel rendered cleanly IN FRONT of portal glass!
    iso_fg = IsoVoxelRenderer(origin_x=W * 0.625, origin_y=H * 0.725, unit=46.0 * S, pitch_deg=26.5)
    for py in (2.0, 3.0, 4.0):
        iso_fg.add_box(2.5, py, -0.5, 0.95, 0.95, 0.95, style="obsidian", accent=CYAN if py == 3.0 else None, outline_width=2 * S, layer_bias=1.0)
    for px in range(0, 4):
        acc = LIME if px in (1, 2) else CYAN
        iso_fg.add_box(px - 0.5, 5.0, -0.5, 0.95, 0.95, 0.95, style="obsidian", accent=acc, outline_width=2 * S, layer_bias=2.0)
    iso_fg.render(canvas)

    # Massive Razor-Sharp "×2" right in the center of the glowing blue Minecraft portal!
    pcx = (p_tl[0] + p_tr[0] + p_br[0] + p_bl[0]) / 4.0
    pcy = (p_tl[1] + p_tr[1] + p_br[1] + p_bl[1]) / 4.0
    paste_radial_glow(canvas, pcx, pcy, 125 * S, 135 * S, CYAN, 0.45, power=2.0)
    f_x2 = load_font(FONT_SEGOE_BLACK, 82 * S)
    draw_solid_text_with_shadow(
        canvas,
        (pcx, pcy - 2 * S),
        "×2",
        f_x2,
        fill=(*WHITE, 255),
        anchor="mm",
        shadow_offset=(0, 6 * S),
        shadow_alpha=215,
        shadow_blur=8 * S,
        stroke_width=6 * S,
        stroke_fill=(8, 42, 92, 255),
    )

    # 3) HERO VOXEL GOLDEN MINIGUN (Left-Center, barrels aimed straight into the blue "×2" portal!)
    gun_w, gun_h = 960 * S, 620 * S
    gun_canvas = Image.new("RGBA", (gun_w, gun_h), (0, 0, 0, 0))
    gun_iso = IsoVoxelRenderer(origin_x=370 * S, origin_y=360 * S, unit=34.0 * S, pitch_deg=20.0)

    gun_steel = (46, 52, 68)
    gun_dark = (26, 30, 42)

    gun_iso.add_box(-3.6, -0.5, -0.55, 1.0, 1.3, 1.1, style="solid", color=gun_steel, outline_width=2 * S)
    gun_iso.add_box(-3.2, 0.8, -0.45, 0.85, 0.55, 0.90, style="gold_block", outline_width=2 * S)
    gun_iso.add_box(-2.6, -0.6, -0.95, 3.2, 2.0, 1.90, style="gold_block", outline_width=2 * S)
    gun_iso.add_box(-2.2, 1.4, -0.55, 2.6, 0.42, 1.10, style="solid", color=gun_steel, outline_width=2 * S)
    gun_iso.add_box(-2.3, 1.82, -0.35, 0.48, 0.92, 0.70, style="solid", color=gun_dark, outline_width=2 * S)
    gun_iso.add_box(-0.1, 1.82, -0.35, 0.48, 0.92, 0.70, style="solid", color=gun_dark, outline_width=2 * S)
    gun_iso.add_box(-2.3, 2.62, -0.38, 2.68, 0.44, 0.76, style="gold_block", outline_width=2 * S)
    gun_iso.add_box(-1.6, -1.95, -0.82, 1.85, 1.35, 1.64, style="solid", color=gun_dark, outline_width=2 * S)
    gun_iso.add_box(-1.25, -1.65, 0.72, 1.15, 0.72, 0.24, style="emissive", color=LIME, outline_width=2 * S)
    gun_iso.add_box(0.6, -0.45, -0.85, 0.75, 1.75, 1.70, style="solid", color=gun_steel, outline_width=2 * S)

    barrel_offsets = [(-0.22, -0.45), (-0.22, 0.22), (0.55, -0.45), (0.55, 0.22)]
    for by_b, bz_b in barrel_offsets:
        gun_iso.add_box(1.35, by_b, bz_b, 3.65, 0.42, 0.42, style="solid", color=(68, 76, 98), outline_width=2 * S)
        gun_iso.add_box(4.70, by_b - 0.03, bz_b - 0.03, 0.48, 0.48, 0.48, style="gold_block", outline_width=2 * S)

    gun_iso.add_box(2.45, -0.42, -0.68, 0.48, 1.56, 1.48, style="gold_block", outline_width=2 * S)
    gun_iso.add_box(4.05, -0.42, -0.68, 0.48, 1.56, 1.48, style="gold_block", outline_width=2 * S)
    gun_iso.render(gun_canvas)

    # Rotate +26 deg CCW so isometric barrels aim cleanly UP-RIGHT toward the blue ×2 portal!
    rot_deg = 26.0
    gun_rot = gun_canvas.rotate(rot_deg, resample=Image.Resampling.BICUBIC, expand=True)
    gun_cx, gun_cy = 248 * S, 294 * S
    dest_x = int(gun_cx - gun_rot.width / 2)
    dest_y = int(gun_cy - gun_rot.height / 2)
    canvas.alpha_composite(gun_rot, dest=(dest_x, dest_y))

    # Mathematically map the exact 3D barrel muzzle tip & firing vector through PIL's CCW rotation!
    def map_gun_pt(gx_w: float, gy_w: float, gz_w: float) -> tuple[float, float]:
        px, py = gun_iso.proj(gx_w, gy_w, gz_w)
        dx = px - gun_w / 2.0
        dy = py - gun_h / 2.0
        rad = math.radians(rot_deg)
        # PIL rotate(+deg) is CCW in screen space (y-down): x' = x*cos + y*sin, y' = -x*sin + y*cos
        rx = dx * math.cos(rad) + dy * math.sin(rad)
        ry = -dx * math.sin(rad) + dy * math.cos(rad)
        return (gun_cx + rx, gun_cy + ry)

    mz_x, mz_y = map_gun_pt(5.28, 0.36, 0.08)
    b_back_x, b_back_y = map_gun_pt(1.35, 0.36, 0.08)
    dir_x = mz_x - b_back_x
    dir_y = mz_y - b_back_y
    dir_len = max(1.0, math.hypot(dir_x, dir_y))
    ux, uy = dir_x / dir_len, dir_y / dir_len
    px_n, py_n = -uy, ux  # perpendicular to barrel axis

    # 4) Voxel Muzzle Flash & Ballistic Cubic Golden/Cyan Tracers locked directly to the golden barrel tips!
    paste_radial_glow(canvas, mz_x, mz_y, 76 * S, 76 * S, GOLD, 0.68, power=1.8)
    paste_radial_glow(canvas, mz_x, mz_y, 40 * S, 40 * S, WHITE, 0.62, power=1.8)

    fx_ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    fxd = ImageDraw.Draw(fx_ov, "RGBA")
    # Crisp blocky Minecraft muzzle-flare pixels right at the barrel exit
    for along, perp, sz, fc in [
        (8, 0, 22, (255, 252, 224)),
        (24, -14, 13, GOLD),
        (20, 15, 13, LIME),
        (-4, -18, 10, GOLD),
    ]:
        cx_f = mz_x + ux * along * S + px_n * perp * S
        cy_f = mz_y + uy * along * S + py_n * perp * S
        r_f = sz * S / 2.0
        fxd.rectangle((cx_f - r_f, cy_f - r_f, cx_f + r_f, cy_f + r_f), fill=(*fc, 245))

    # Streaking cubic voxel bullet bolts traveling straight along the barrel axis into the ×2 portal!
    for along, perp, blen, bthick, tc in [
        (46, -6, 26, 9, GOLD),
        (96, 8, 30, 9, (255, 242, 165)),
        (146, -8, 28, 9, CYAN),
        (72, 14, 22, 8, LIME),
        (124, 4, 26, 9, GOLD),
        (178, 2, 22, 8, CYAN),
    ]:
        bx0 = mz_x + ux * along * S + px_n * perp * S
        by0 = mz_y + uy * along * S + py_n * perp * S
        bx1 = bx0 + ux * blen * S
        by1 = by0 + uy * blen * S
        ht = bthick * S / 2.0
        bolt = [
            (bx0 - px_n * ht, by0 - py_n * ht),
            (bx1 - px_n * ht, by1 - py_n * ht),
            (bx1 + px_n * ht, by1 + py_n * ht),
            (bx0 + px_n * ht, by0 + py_n * ht),
        ]
        fxd.polygon(bolt, fill=(*tc, 245), outline=(255, 255, 255, 225))
    canvas.alpha_composite(fx_ov)

    # Crisp pixel Emerald gem tucked near bottom-right grass block
    draw_pixel_emerald(canvas, 848 * S, 396 * S, px_size=9 * S)

    apply_mod_card_frame(
        canvas,
        top_right_pill="MINECRAFT MOD",
        second_pill="1.20.1 – 1.21.4",
        bottom_right_tag="[ VIBE MOD ]",
        top_pill_filled_lime=False,
    )

    out_img = canvas.convert("RGB").resize((TARGET_W, TARGET_H), Image.Resampling.LANCZOS)
    out_path = OUT_DIR / "card_mod_weapons.png"
    out_img.save(out_path, format="PNG", optimize=True)
    return out_path


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    paths = [
        build_card_mod_bosses(),
        build_card_mod_weapons(),
    ]
    for p in paths:
        with Image.open(p) as im:
            size_kb = os.path.getsize(p) / 1024.0
            print(f"Generated {p.name}: {im.size[0]}x{im.size[1]} {im.mode} ({size_kb:.1f} KB)")


if __name__ == "__main__":
    main()
