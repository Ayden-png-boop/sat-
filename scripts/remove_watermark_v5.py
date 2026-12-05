"""Portrait-bust variant of the AYDEN cutout.

Same source illustration as remove_watermark.py, but the crop is tighter around
head and shoulders so the face reads larger in the intro card. The watermark is
never included: both scripts cut the source at y=1605 before matting.
"""
from pathlib import Path

from PIL import Image
from rembg import remove, new_session

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "scripts" / "ayden-source-v3.jpg"
OUT = ROOT / "public" / "ayden-cutout-v5.png"

# Drop watermark strip first, then take a head-and-shoulders crop.
source = Image.open(SRC).convert("RGBA").crop((0, 0, 1280, 1605))
source = source.crop((150, 160, 1130, 1370))

session = new_session("u2net")
cutout = remove(
    source,
    session=session,
    alpha_matting=True,
    alpha_matting_foreground_threshold=235,
    alpha_matting_background_threshold=20,
    alpha_matting_erode_size=6,
)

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

cutout.save(OUT)
print(f"portrait cutout saved -> {OUT} ({cutout.size})")
