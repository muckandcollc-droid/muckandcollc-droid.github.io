
from PIL import Image, ImageDraw, ImageFont
SERIF_B = "/usr/share/fonts/truetype/liberation/LiberationSerif-Bold.ttf"
SANS = "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf"
SANS_B = "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf"
GREEN = (28, 61, 54); CREAM = (244, 239, 230); AMBER = (214, 142, 62); SOFT = (207, 224, 216)

def card(path, mark, name, lines, sub, pill):
    W, H = 1200, 630
    im = Image.new("RGB", (W, H), GREEN)
    d = ImageDraw.Draw(im)
    # subtle right panel with envelope/document motif
    d.rectangle([820, 0, W, H], fill=(24, 53, 47))
    if mark == "E":
        for i, y in enumerate([150, 270, 390]):
            d.rounded_rectangle([880, y, 1140, y + 95], 10, fill=CREAM)
            d.polygon([(880, y), (1010, y + 55), (1140, y)], outline=(150, 160, 150))
            d.line([(905, y + 75), (1010, y + 75)], fill=(180, 170, 150), width=4)
    else:
        d.rounded_rectangle([880, 110, 1140, 520], 8, fill=CREAM)
        for i, y in enumerate(range(160, 400, 34)):
            d.line([(910, y), (1110 if i % 3 else 1040, y)], fill=(170, 175, 168), width=5)
        d.line([(915, 455), (950, 480), (1000, 430)], fill=(47, 107, 90), width=6)
        d.line([(910, 490), (1110, 490)], fill=(120, 120, 115), width=3)
    # brand row
    d.rounded_rectangle([80, 70, 136, 126], 12, fill=CREAM)
    f = ImageFont.truetype(SERIF_B, 36)
    bb = d.textbbox((0, 0), mark, font=f)
    d.text((108 - (bb[2] - bb[0]) / 2 - bb[0], 98 - (bb[3] - bb[1]) / 2 - bb[1]), mark, font=f, fill=GREEN)
    d.text((154, 80), name, font=ImageFont.truetype(SANS_B, 40), fill=CREAM)
    y = 175
    ft = ImageFont.truetype(SERIF_B, 64)
    for ln in lines:
        d.text((80, y), ln, font=ft, fill=CREAM)
        y += 78
    d.text((80, y + 18), sub, font=ImageFont.truetype(SANS, 34), fill=SOFT)
    fp = ImageFont.truetype(SANS_B, 30)
    bb = d.textbbox((0, 0), pill, font=fp)
    pw = bb[2] - bb[0]
    py0 = y + 90
    d.rounded_rectangle([80, py0, 80 + pw + 56, py0 + 62], 31, fill=AMBER)
    d.text((108, py0 + 31 - (bb[3] - bb[1]) / 2 - bb[1]), pill, font=fp, fill=(27, 36, 33))
    d.text((80, 575), "MUCK & CO  ·  RUNS IN YOUR BROWSER", font=ImageFont.truetype(SANS, 24), fill=(190, 205, 196))
    im.save(path, optimize=True)
    print(path, im.size)

card("envelope-studio/og-preview.png", "E", "Envelope Studio",
     ["Pre-built payment", "envelopes for every", "paycheck"],
     "Track due dates · Print labeled envelopes", "Free to try · Pro $12 once")
card("scopesign/og-preview.png", "S", "ScopeSign",
     ["Service agreements", "and change orders,", "signed on screen"],
     "Trade presets · Payment milestones · PDF", "Free to try · Pro $15 once")
