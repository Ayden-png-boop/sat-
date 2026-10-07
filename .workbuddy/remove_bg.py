# -*- coding: utf-8 -*-
"""去除 Minecraft 宠物图片的棋盘格背景，输出透明 PNG。
原理：棋盘格（白/浅灰）及投影为低饱和度亮色像素，从图片边缘做洪水填充，
只会清除与边缘连通的背景区域，宠物本体有深色描边不会泄漏。"""
from PIL import Image, ImageFilter
from collections import deque
import sys

def process(src, dst):
    im = Image.open(src).convert('RGB')
    w, h = im.size
    px = im.load()

    def is_bg(x, y):
        r, g, b = px[x, y]
        mx, mn = max(r, g, b), min(r, g, b)
        sat = mx - mn
        bright = (r + g + b) / 3
        return sat < 28 and bright > 100

    visited = bytearray(w * h)
    dq = deque()
    for x in range(w):
        for y in (0, h - 1):
            if is_bg(x, y) and not visited[y * w + x]:
                visited[y * w + x] = 1
                dq.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            if is_bg(x, y) and not visited[y * w + x]:
                visited[y * w + x] = 1
                dq.append((x, y))
    while dq:
        x, y = dq.popleft()
        for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
            if 0 <= nx < w and 0 <= ny < h and not visited[ny * w + nx] and is_bg(nx, ny):
                visited[ny * w + nx] = 1
                dq.append((nx, ny))

    out = im.convert('RGBA')
    alpha = Image.new('L', (w, h), 255)
    ap = alpha.load()
    for i in range(w * h):
        if visited[i]:
            ap[i % w, i // w] = 0
    # 轻微羽化边缘，消除锯齿
    alpha = alpha.filter(ImageFilter.GaussianBlur(0.8))
    out.putalpha(alpha)
    bbox = alpha.point(lambda a: 255 if a > 8 else 0).getbbox()
    if bbox:
        out = out.crop(bbox)
    out.save(dst)
    print(f'{dst}: size={out.size}')

if __name__ == '__main__':
    process(sys.argv[1], sys.argv[2])
