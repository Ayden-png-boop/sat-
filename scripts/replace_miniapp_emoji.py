# -*- coding: utf-8 -*-
"""把小程序里的 emoji 迁移成统一 Icon 组件（与网页端同一套 Lucide 图形）。

用法：python scripts/replace_miniapp_emoji.py
处理四类：
1. 数据字段 icon/emoji 的 emoji 值 -> 语义图标名
2. 字符串字面量里的 emoji（toast/提示）-> 去掉（纯文本 toast 放不了图标）
3. JSX Text 节点里的 emoji -> Icon 组件（外层 Text 按需改 View）
4. 动态渲染 {xxx.icon} / {xxx.emoji} -> Icon 组件
"""
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MINI = os.path.join(ROOT, 'miniapp', 'src')

EMOJI_MAP = {
    '📖': 'book', '✍️': 'pen', '✍': 'pen', '📚': 'library', '📕': 'book',
    '🎮': 'gamepad', '🎙️': 'mic-vocal', '🎧': 'headphones', '🎯': 'target',
    '🐾': 'paw', '✨': 'sparkles', '🙋': 'user', '🎈': 'party', '🌏': 'globe',
    '🔊': 'volume', '☁️': 'cloud', '☁': 'cloud', '🤖': 'bot', '🌱': 'sprout',
    '⭐': 'star', '🔍': 'search', '🎓': 'graduation', '🔥': 'flame', '📄': 'file',
    '✅': 'check', '💡': 'lightbulb', '⏱️': 'clock', '⏱': 'clock', '⏰': 'alarm',
    '🏆': 'trophy', '🎉': 'party', '💪': 'dumbbell', '🪙': 'coins',
    '⚠️': 'warning', '⚠': 'warning', '❌': 'x', '📋': 'clipboard',
    '🛠️': 'tools', '🛠': 'tools', '👆': 'hand', '🤚': 'hand', '🔁': 'repeat',
    '⏸': 'pause', '▶': 'play', '👀': 'eye', '🙈': 'eye-off', '🔄': 'refresh',
    '🎤': 'mic', '⏹': 'stop', '🔴': 'circle', '🍖': 'drumstick', '💧': 'water',
    '😊': 'smile', '🩺': 'health', '🛍️': 'shopping-bag', '🛍': 'shopping-bag',
    '🍎': 'apple', '🐟': 'fish', '🎂': 'cake', '🥩': 'beef', '🍣': 'sushi',
    '🥛': 'milk', '🧃': 'juice', '🥤': 'juice', '🎩': 'crown', '🎀': 'bow',
    '👓': 'glasses', '🧣': 'scarf', '👑': 'crown', '🌸': 'flower', '❤️': 'heart',
    '❤': 'heart', '🚀': 'rocket', '🤔': 'brain', '✓': 'check', '✗': 'x',
    '🎁': 'gift', '📝': 'pen',
}
EMOJI_KEYS = sorted([k for k in EMOJI_MAP if k], key=len, reverse=True)


def has_emoji(s):
    return any(k in s for k in EMOJI_KEYS)


def strip_emoji(s):
    for k in EMOJI_KEYS:
        s = s.replace(k, '')
    return s


def icon_name_at(s, i):
    """在 s 的 i 位置开始，若有 emoji 返回 (name, 长度)。"""
    for k in EMOJI_KEYS:
        if s.startswith(k, i):
            return EMOJI_MAP[k], len(k)
    return None, 0


DATA_FIELD_RE = re.compile(r"(icon|emoji): '([^']+)'")
TEXT_RE = re.compile(r'<Text(\s[^>]*?)?>((?:(?!</Text>).)*)</Text>', re.S)


def process_data_fields(src):
    def repl(m):
        name = EMOJI_MAP.get(m.group(2))
        return f"{m.group(1)}: '{name}'" if name else m.group(0)
    return DATA_FIELD_RE.sub(repl, src)


def process_string_literals(src):
    """只清理引号字符串里的 emoji；toast 等纯文本无法放图标，直接去掉。"""
    def clean(m):
        body = m.group(2)
        if not has_emoji(body):
            return m.group(0)
        cleaned = re.sub(r'\s{2,}', ' ', strip_emoji(body)).strip()
        return m.group(1) + cleaned + m.group(1)
    # 单引号：保留首尾引号
    src = re.sub(r"(')((?:[^'\\]|\\.)*)\1", clean, src)
    # 模板字符串
    src = re.sub(r'(`)((?:[^`\\]|\\.)*)`', clean, src)
    return src


def process_jsx_text(src):
    """Text 节点里的 emoji -> Icon。emoji 在开头则拆为 View>Icon+Text；纯 emoji 则换 Icon。"""
    out, pos = [], 0
    for m in TEXT_RE.finditer(src):
        out.append(src[pos:m.start()])
        attrs = m.group(1) or ''
        inner = m.group(2)
        # 找第一个 emoji（允许前导空白）
        idx = 0
        while idx < len(inner) and inner[idx].isspace():
            idx += 1
        name, elen = icon_name_at(inner, idx)
        if not name:
            out.append(m.group(0))
            pos = m.end()
            continue
        rest = inner[idx + elen:]
        cls_m = re.search(r"className='([^']*)'", attrs)
        cls = cls_m.group(1) if cls_m else ''
        big = '__icon' in cls or '__emoji' in cls
        size = 72 if big else 30
        other = re.sub(r"\s*className='[^']*'", '', attrs)
        if '<' in rest:
            # 含嵌套 JSX 标签，跳过交给手工
            out.append(m.group(0))
            pos = m.end()
            continue
        if not rest.strip():
            # 纯图标
            out.append(f'<Icon name="{name}" size={{{size}}} className="{cls}" />')
        else:
            cls2 = (cls + ' icon-row').strip()
            out.append(f'<View className="{cls2}"{other}><Icon name="{name}" size={{{size}}} />'
                       f'<Text{attrs}>{rest.lstrip()}</Text></View>')
        pos = m.end()
    out.append(src[pos:])
    return ''.join(out)


def process_dynamic(src):
    """动态渲染点：Text 包裹 {xxx.icon}/{xxx.emoji} -> Icon。"""
    def repl(m):
        attrs, expr = m.group(1) or '', m.group(2)
        cls_m = re.search(r"className='([^']*)'", attrs)
        cls = cls_m.group(1) if cls_m else ''
        return f'<Icon name={{{expr}}} size={{48}} className="{cls}" />'
    src = re.sub(r'<Text(\s[^>]*?)?>\{([A-Za-z_$][\w$.]*\.(?:icon|emoji))\}</Text>', repl, src)
    # {bank.icon} {bank.name} 组合
    src = re.sub(
        r'<Text(\s[^>]*?)?>\{([A-Za-z_$][\w$.]*\.icon)\} (\{[^}]+\})</Text>',
        lambda m: f'<View className="row"><Icon name={{{m.group(2)}}} size={{30}} />'
                  f'<Text{m.group(1) or ""}>{m.group(3)}</Text></View>',
        src,
    )
    return src


def add_import(src):
    if '<Icon' in src and "from '../../components/Icon'" not in src and "from '../../components/icon' " not in src:
        lines = src.split('\n')
        idx = 0
        for i, line in enumerate(lines):
            if line.startswith('import '):
                idx = i + 1
        lines.insert(idx, "import Icon from '../../components/Icon';")
        src = '\n'.join(lines)
    return src


def main():
    changed = []
    for dp, _, fs in os.walk(MINI):
        for fn in fs:
            if not fn.endswith(('.tsx', '.ts')) or fn in ('iconPaths.ts',):
                continue
            p = os.path.join(dp, fn)
            src = open(p, encoding='utf-8').read()
            if not has_emoji(src):
                continue
            orig = src
            src = process_data_fields(src)
            src = process_string_literals(src)
            src = process_jsx_text(src)
            src = process_dynamic(src)
            src = add_import(src)
            if src != orig:
                open(p, 'w', encoding='utf-8').write(src)
                changed.append(os.path.relpath(p, ROOT))
    print('changed files:', len(changed))
    for c in changed:
        print(' -', c)


if __name__ == '__main__':
    main()
