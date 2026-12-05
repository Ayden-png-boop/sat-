"""Swap in the new illustration: drop the watermarked bottom strip, then extract the person.

The '豆包AI生成' watermark sits in the bottom-right corner over the jacket.
Local inpainting (Telea / biharmonic) left a visible smudge on this flat illustration,
so the cleanest result is to crop the watermark strip away before matting. The cut
lands just above the text, removing only the bottom ~6% of the image.
"""
from pathlib import Path

from PIL import Image
from rembg import remove, new_session

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "scripts" / "ayden-source-v3.jpg"
OUT = ROOT / "public" / "ayden-cutout.png"

# Original is 1280x1706; watermark occupies roughly y=1612..1675.
source = Image.open(SRC).convert("RGBA").crop((0, 0, 1280, 1605))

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
    pad = 10
    bbox = (
        max(0, bbox[0] - pad),
        max(0, bbox[1] - pad),
        min(cutout.width, bbox[2] + pad),
        min(cutout.height, bbox[3] + pad),
    )
    cutout = cutout.crop(bbox)

cutout.save(OUT)
print(f"cutout saved -> {OUT} ({cutout.size})")
