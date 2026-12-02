#!/usr/bin/env python3
"""
Builds the photo set: 14 problems from problems.json drawn the way a student's photo looks
(handwriting-style fonts on paper, a slight tilt, blur, noise and JPEG compression), so the Tutor's
photo path can be tested. Each photo reuses a text problem's computed answer key.

The app already reads clean, printed photos itself and sends them as text, so the vision model
mostly sees photos like these: handwriting, stacked fractions, word problems.

    python build_photos.py          # writes photos/P01.jpg ... and photos.json (needs Windows fonts)

The images are committed, so running the eval doesn't need the fonts.
"""
from __future__ import annotations

import json
import random
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

HERE = Path(__file__).resolve().parent
OUT = HERE / "photos"
FONTS = Path("C:/Windows/Fonts")
# Segoe Script is left out: it has no minus sign or square root glyph
HAND = ["Inkfree.ttf", "segoepr.ttf", "comic.ttf"]

# id, base problem, lines to draw. A line is a string, or ("frac", num, den, prefix, suffix).
PHOTOS = [
    ("P01", "T013", [("frac", "3", "4", "", "  +  "), ("frac", "5", "6", "", "  =  ?")]),
    ("P02", "T033", ["Solve:", "3(x − 4) + 2 = 5x − 6"]),
    ("P03", "T051", ["Solve the inequality", "3x − 7 > 11"]),
    ("P04", "T061", ["Solve the system", "3x + 2y = 16", "2x − y = 6"]),
    ("P05", "T091", ["Factor completely:", "6x² + x − 2"]),
    ("P06", "T103", ["Use the quadratic formula", "x² + 4x − 1 = 0"]),
    ("P07", "T073", ["Simplify  √72"]),
    ("P08", "T158", ["A 20 ft ladder leans against a wall.", "Its base is 12 ft from the wall.",
                     "How high up the wall does it reach?"]),
    ("P09", "T163", ["A phone plan costs $25 a month", "plus $0.10 per text. Last month's",
                     "bill was $41.50. How many texts?"]),
    ("P10", "T185", ["Find dy/dx:", "y = x² sin(x)"]),
    ("P11", "T192", ["∫ (3x² + 4x − 5) dx"]),
    ("P12", "T197", ["lim       x² − 9", "x→3     ———————", "             x − 3"]),
    ("P13", "T083", ["Solve:  √(2x − 1) = x − 2"]),
    ("P14", "T017", [("frac", "1", "2", "2 ", "  +  "), ("frac", "2", "3", "3 ", "  =  ?")]),
    # Expanded set (P15-P30): broader coverage across all 14 topics and edge cases
    ("P15", "T014", [("frac", "7", "8", "", "  -  "), ("frac", "1", "3", "", "  =  ?")]),
    ("P16", "T034", ["Solve for x:", "2x/3 + 5 = 11"]),
    ("P17", "T052", ["Solve the inequality:", "−2x + 5 ≤ 13"]),
    ("P18", "T060", ["Solve the system:", "x + y = 10", "x − y = 4"]),
    ("P19", "T074", ["Simplify:", "√50 + √18"]),
    ("P20", "T075", ["Evaluate:", "27^(2/3)"]),
    ("P21", "T088", ["Multiply:", "(2x − 1)²"]),
    ("P22", "T089", ["Factor:", "x² + 7x + 12"]),
    ("P23", "T101", ["Solve:", "2x² − 5x − 3 = 0"]),
    ("P24", "T116", ["Solve:", "(x + 1) / (x − 2) = 4"]),
    ("P25", "T117", ["Solve:", "x/(x − 3) = 3/(x − 3) + 2"]),
    ("P26", "T123", ["Solve:", "3^(x + 1) = 81"]),
    ("P27", "T131", ["If f(x) = 3x² − 2x + 1,", "find f(−2)."]),
    ("P28", "T132", ["Find the slope of the line", "through (2, 5) and (6, −3)."]),
    ("P29", "T165", ["Maria is 4 years older than twice", "her brother's age. Their ages add", "up to 31. How old is Maria?"]),
    ("P30", "T184", ["Find the derivative:", "f(x) = 4x³ − 5x² + 7x − 2"]),
]


def paper(w, h, rng):
    img = Image.new("RGB", (w, h), (248, 246, 238))
    d = ImageDraw.Draw(img)
    for y in range(60, h, 46):  # faint ruled lines
        d.line([(0, y), (w, y)], fill=(205, 215, 232), width=2)
    d.line([(70, 0), (70, h)], fill=(232, 190, 190), width=2)  # margin
    px = img.load()
    for _ in range(w * h // 40):  # grain
        x, y = rng.randrange(w), rng.randrange(h)
        v = rng.randrange(-18, 8)
        r, g, b = px[x, y]
        px[x, y] = (max(0, r + v), max(0, g + v), max(0, b + v))
    return img


def draw_photo(lines, font_name, rng, size=54):
    # A handwritten minus is a short dash
    lines = [l.replace("−", "-") if isinstance(l, str) else l for l in lines]
    font = ImageFont.truetype(str(FONTS / font_name), size)
    small = ImageFont.truetype(str(FONTS / font_name), int(size * 0.85))
    probe = ImageDraw.Draw(Image.new("RGB", (1, 1)))
    widest = max((probe.textlength(l, font=font) for l in lines if isinstance(l, str)), default=700)
    img = paper(int(max(1100, widest + 260)), 160 + 95 * max(2, len(lines)), rng)
    d = ImageDraw.Draw(img)
    ink = (rng.randrange(20, 50), rng.randrange(25, 55), rng.randrange(70, 120))  # blue-black pen
    y = 70
    if lines and isinstance(lines[0], tuple):  # one row of stacked fractions
        x = 140
        for _, num, den, pre, post in lines:
            if pre:
                d.text((x, y + 55), pre, font=font, fill=ink)
                x += d.textlength(pre, font=font)
            wnum, wden = d.textlength(num, font=small), d.textlength(den, font=small)
            wbar = max(wnum, wden) + 24
            d.text((x + (wbar - wnum) / 2, y), num, font=small, fill=ink)
            d.line([(x, y + 82), (x + wbar, y + 84)], fill=ink, width=5)
            d.text((x + (wbar - wden) / 2, y + 92), den, font=small, fill=ink)
            x += wbar + 10
            d.text((x, y + 40), post, font=font, fill=ink)
            x += d.textlength(post, font=font)
    else:
        for line in lines:
            d.text((110 + rng.randrange(-8, 8), y + rng.randrange(-4, 4)), line, font=font, fill=ink)
            y += 95
    # Phone-photo look: slight tilt, a touch of blur, uneven light, JPEG compression
    img = img.rotate(rng.uniform(-4, 4), resample=Image.BICUBIC, expand=True, fillcolor=(90, 84, 76))
    img = img.filter(ImageFilter.GaussianBlur(rng.uniform(0.6, 1.3)))
    shade = Image.linear_gradient("L").rotate(rng.choice([0, 90, 180, 270])).resize(img.size, Image.BICUBIC)
    img = Image.composite(img, Image.blend(img, Image.new("RGB", img.size, (60, 55, 50)), 0.25), shade)
    return img


def main():
    problems = {p["id"]: p for p in json.loads((HERE / "problems.json").read_text(encoding="utf-8"))["problems"]}
    OUT.mkdir(exist_ok=True)
    rng = random.Random(2026_11_29)
    out = []
    for i, (pid, base, lines) in enumerate(PHOTOS):
        font = HAND[i % len(HAND)]
        if any(any(ch in l for ch in "√≤≥³∫") for l in lines if isinstance(l, str)):
            font = "comic.ttf"  # has square root, inequality, cube, and integral glyphs
        img = draw_photo(lines, font, rng)
        path = OUT / f"{pid}.jpg"
        img.save(path, "JPEG", quality=72)
        b = problems[base]
        out.append({
            **{k: b[k] for k in ("topic", "source", "kind", "answer", "tol", "units", "note")},
            "id": pid,
            "base_id": base,
            "prompt": f"[photo of] {b['prompt']}",
            "image": f"photos/{pid}.jpg",
            "font": font.rsplit(".", 1)[0],
            "route": "server-vision",
        })
    meta = {"name": "Tutor Calculator photo set", "version": 2, "count": len(out),
            "note": "Handwriting-style renders of 30 problems from problems.json; answers from its key."}
    (HERE / "photos.json").write_text(json.dumps({"meta": meta, "problems": out}, indent=2, ensure_ascii=False) + "\n",
                                     encoding="utf-8")
    print(f"Wrote {len(out)} photos to {OUT} and photos.json")


if __name__ == "__main__":
    main()
