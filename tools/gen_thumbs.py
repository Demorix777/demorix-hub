"""Generate 960x540 card thumbnails for the hub.

Sources: raw screenshots in assets/thumbs + screenshots from other projects.
Output: assets/thumbs/<slug>.jpg (blurred cover background + contained image)
Fallback: generated tile (title + grid pattern) for projects without art.
"""
import os
from PIL import Image, ImageFilter, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
HUB = os.path.dirname(HERE)
THUMBS = os.path.join(HUB, "assets", "thumbs")
CODE = r"C:\code"
W, H = 960, 540

FONT = r"C:\Windows\Fonts\consola.ttf"
FONT_B = r"C:\Windows\Fonts\consolab.ttf"


def cover(im, w, h):
    im = im.convert("RGB")
    s = max(w / im.width, h / im.height)
    im = im.resize((max(1, int(im.width * s)), max(1, int(im.height * s))), Image.LANCZOS)
    x = (im.width - w) // 2
    y = (im.height - h) // 2
    return im.crop((x, y, x + w, y + h))


def contain(im, w, h):
    im = im.convert("RGB")
    s = min(w / im.width, h / im.height)
    return im.resize((max(1, int(im.width * s)), max(1, int(im.height * s))), Image.LANCZOS)


def blur_fill(src, out, pad=0.94):
    im = Image.open(src)
    bg = cover(im, W, H).filter(ImageFilter.GaussianBlur(18))
    bg = bg.point(lambda v: int(v * 0.55))
    # dark sources read as "empty" at card size: lift them a bit
    from PIL import ImageStat, ImageEnhance
    mean = sum(ImageStat.Stat(im.convert("L")).mean) / 1
    if mean < 70:
        im = ImageEnhance.Brightness(im.convert("RGB")).enhance(1.35)
        im = ImageEnhance.Contrast(im).enhance(1.18)
    fg = contain(im, int(W * pad), int(H * pad))
    canvas = bg.copy()
    ox, oy = (W - fg.width) // 2, (H - fg.height) // 2
    canvas.paste(fg, (ox, oy))
    d = ImageDraw.Draw(canvas)
    d.rectangle([ox - 1, oy - 1, ox + fg.width, oy + fg.height], outline=(60, 64, 58))
    canvas.save(out, "JPEG", quality=84, optimize=True)
    print("fit", os.path.basename(out), "<-", os.path.basename(src))



def crop_fill(src, out, bias=0.5):
    im0 = Image.open(src).convert("RGB")
    s = max(W / im0.width, H / im0.height)
    im0 = im0.resize((max(1, int(im0.width * s)), max(1, int(im0.height * s))), Image.LANCZOS)
    x = (im0.width - W) // 2
    y = int((im0.height - H) * bias)
    im = im0.crop((x, y, x + W, y + H))
    im.save(out, "JPEG", quality=84, optimize=True)
    print("crop", os.path.basename(out), "<-", os.path.basename(src))


def tile(out, title, sub, accent=(180, 243, 107), mono="MOD"):
    im = Image.new("RGB", (W, H), (10, 11, 12))
    d = ImageDraw.Draw(im)
    # grid
    step = 40
    for x in range(0, W, step):
        d.line([(x, 0), (x, H)], fill=(18, 20, 18))
    for y in range(0, H, step):
        d.line([(0, y), (W, y)], fill=(18, 20, 18))
    # accent glow block
    for i in range(160):
        a = i / 160
        col = tuple(int(c * (1 - a) + 10 * a) for c in accent)
        d.ellipse([-260 + i, H - 260 + i, 260 + i, H + 260 - i], outline=col)
    # top-left label
    try:
        f_mono = ImageFont.truetype(FONT, 20)
        f_big = ImageFont.truetype(FONT_B, 62)
        f_small = ImageFont.truetype(FONT, 22)
    except OSError:
        f_mono = f_big = f_small = ImageFont.load_default()
    d.text((48, 40), mono.upper(), font=f_mono, fill=accent)
    # title wrap
    words = title.split()
    lines, cur = [], ""
    for wd in words:
        t = (cur + " " + wd).strip()
        if d.textlength(t, font=f_big) > W - 110:
            lines.append(cur)
            cur = wd
        else:
            cur = t
    lines.append(cur)
    y = 210 if len(lines) < 3 else 175
    for ln in lines:
        d.text((48, y), ln, font=f_big, fill=(235, 238, 232))
        y += 74
    d.text((48, H - 78), sub, font=f_small, fill=(130, 138, 128))
    im.save(out, "JPEG", quality=86, optimize=True)
    print("tile", os.path.basename(out), "<-", title)


def main():
    raw = os.path.join(THUMBS)
    for slug in ["chaos-chess", "skeptic-report", "signal", "age-of-ai", "faceit", "grind"]:
        p = os.path.join(raw, f"raw-{slug}.png")
        crop_fill(p, os.path.join(raw, f"{slug}.jpg"))
    crop_fill(os.path.join(raw, "raw-demolixion.png"), os.path.join(raw, "demolixion.jpg"), bias=0.12)

    fit_sources = {
        "completionist": os.path.join(raw, "raw-completionist.png"),
        "completionist-app": os.path.join(raw, "raw-completionist-app.png"),
        "demolink": os.path.join(CODE, "demolink", "docs", "app-panel.png"),
        "lambdanet": os.path.join(CODE, "radio", "app", "public", "icon-512.png"),
        "backrooms-pack": os.path.join(CODE, "resourcepack_update_26_2", "pack.png"),
    }
    for slug, src in fit_sources.items():
        if os.path.exists(src):
            blur_fill(src, os.path.join(raw, f"{slug}.jpg"))
        else:
            print("MISSING", src)

    tiles = {
        "mobtalk": ("MobTalk", "FABRIC · ИИ-диалоги с мобами", (140, 200, 255), "MOD"),
        "friendinvite": ("FriendInvite P2P", "FABRIC · друзья по P2P", (150, 230, 170), "MOD"),
        "minecraft-suite": ("Minecraft: сборник", "AirRaid · CountryCraft · Ecosystem", (200, 180, 255), "MODS"),
        "minecraft-plugins": ("Spigot-плагины", "PremiumGuard · FastLogIpRU · Skript", (255, 190, 120), "PLUGINS"),
        "gmod-swep": ("Roulette SWEP", "GARRY'S MOD · русская рулетка", (255, 120, 120), "ADDON"),
        "gmod-signal": ("SIGNAL // GMod", "КАМЕРЫ · ЧАСТОТЫ · КРИПИ", (255, 210, 110), "ADDON"),
        "roblox": ("Roblox / Luau", "Скрипты и модули", (235, 120, 200), "SCRIPTS"),
    }
    for slug, (t, s, a, m) in tiles.items():
        tile(os.path.join(raw, f"{slug}.jpg"), t, s, a, m)


if __name__ == "__main__":
    main()
