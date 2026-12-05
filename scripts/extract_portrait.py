"""Extract the portrait from the source photo into a transparent PNG for the intro animation."""
from pathlib import Path
from PIL import Image
from rembg import remove, new_session

ROOT = Path(__file__).resolve().parents[1]
SRC = Path(r"D:\xwechat_files\wxid_7890bogvhkdh22_1a59\temp\RWTemp\2026-11\840936fe50e3f796cbff5c75cdfbb602\04c5430d360c5f7729be8a6c80adbbfd.jpg")
OUT = ROOT / "public" / "ayden-cutout.png"

img = Image.open(SRC).convert("RGBA")
print(f"source size: {img.size}")

session = new_session("u2net")
cutout = remove(
    img,
    session=session,
    alpha_matting=True,
    alpha_matting_foreground_threshold=240,
    alpha_matting_background_threshold=15,
    alpha_matting_erode_size=8,
)

# Crop tightly around visible pixels while keeping a small breathing room.
bbox = cutout.getchannel("A").getbbox()
if bbox:
    pad = 12
    bbox = (
        max(0, bbox[0] - pad),
        max(0, bbox[1] - pad),
        min(cutout.width, bbox[2] + pad),
        min(cutout.height, bbox[3] + pad),
    )
    cutout = cutout.crop(bbox)

OUT.parent.mkdir(parents=True, exist_ok=True)
cutout.save(OUT)
print(f"saved: {OUT} ({cutout.size})")
