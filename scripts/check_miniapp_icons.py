# -*- coding: utf-8 -*-
"""检查小程序 Icon 组件用到的名字是否都在 iconPaths 里。"""
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MINI = os.path.join(ROOT, 'miniapp', 'src')
paths = open(os.path.join(MINI, 'components/iconPaths.ts'), encoding='utf-8').read()
avail = set(re.findall(r"'([a-z-]+)':\s*\{", paths))
print('available icons:', len(avail))

used = set()
for dp, _, fs in os.walk(MINI):
    for fn in fs:
        if not fn.endswith('.tsx'):
            continue
        txt = open(os.path.join(dp, fn), encoding='utf-8').read()
        # name="xxx" 或 name='xxx'
        used |= set(re.findall(r'name=["\']([a-z-]+)["\']', txt))
        # name={'xxx'} / name={"xxx"} / 三元里的字面量
        used |= set(re.findall(r"""name=\{[^{}]*?["']([a-z-]+)["']""", txt))
        # 数据字段 icon/emoji 值（语义名）
        used |= set(re.findall(r"(?:icon|emoji): '([a-z-]+)'", txt))
        # 动态传值无法静态确定，跳过

missing = sorted(used - avail)
print('statically used:', len(used))
print('MISSING:', ', '.join(missing) if missing else 'none')
