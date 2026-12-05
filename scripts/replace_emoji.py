"""One-off migration: replace emoji glyphs in the UI with Lucide <Icon /> components.

Run from the repo root. Rewrites .tsx/.ts files under src/.
"""
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'src')

# emoji -> semantic icon name (must exist in src/icons.tsx)
M = {
    '📖': 'book', '📚': 'library', '📄': 'file', '✍️': 'pen', '✍': 'pen',
    '📝': 'clipboard', '📒': 'notebook', '📋': 'clipboard', '📊': 'chart',
    '📈': 'chart-up', '🔍': 'search', '🧠': 'brain', '🎯': 'target',
    '🎓': 'graduation', '📷': 'camera', '✅': 'check-circle', '✓': 'check',
    '❌': 'x-circle', '✕': 'x', '✨': 'sparkles', '🎉': 'party',
    '🎈': 'party', '⚠️': 'warning', '⚠': 'warning', '💡': 'lightbulb',
    '🏆': 'trophy', '🔥': 'flame', '🎁': 'gift', '👑': 'crown',
    '🪙': 'coins', '🔑': 'key', '🔒': 'lock', '⚙️': 'settings', '⚙': 'settings',
    '🤖': 'bot', '🎙️': 'mic-vocal', '🎤': 'mic', '🔊': 'volume',
    '🎧': 'headphones', '🏠': 'home', '🎮': 'gamepad', '🐾': 'paw',
    '👥': 'users', '👦': 'user', '💬': 'message', '🚀': 'rocket',
    '☀️': 'sun', '🌙': 'moon', '🌏': 'globe', '🌱': 'sprout', '🌳': 'tree',
    '🌸': 'flower', '❤️': 'heart', '❤': 'heart', '🤚': 'hand', '👋': 'wave',
    '👍': 'thumbs-up', '👀': 'eye', '🙈': 'eye-off', '👂': 'ear',
    '😊': 'smile', '😵': 'help', '🤔': 'help', '😎': 'smile',
    '👓': 'glasses', '🛍️': 'shopping-bag', '💪': 'dumbbell', '🔤': 'type',
    '🔴': 'circle', '🔁': 'repeat', '🔄': 'refresh', '💧': 'water',
    '🥛': 'milk', '🧃': 'juice', '🥤': 'juice', '🍎': 'apple', '🐟': 'fish',
    '🎂': 'cake', '🥩': 'beef', '🍣': 'sushi', '🍖': 'drumstick',
    '🎩': 'crown', '🎀': 'gift', '🧣': 'glasses', '⏳': 'clock',
}
EMOJI = sorted(M.keys(), key=len, reverse=True)
ANY = re.compile('|'.join(re.escape(e) for e in EMOJI))
# plain string text mapping (used when emoji is inside a JS string literal)
TEXT = {e: ('金币' if e == '🪙' else '') for e in EMOJI}


def in_string(line: str, idx: int) -> bool:
    before = line[:idx]
    # naïve but sufficient for the single-line literals in this codebase
    for q in ("'", '"', '`'):
        if before.count(q) % 2 == 1:
            return True
    return False


def convert_line(line: str) -> str:
    # 1) data fields: icon: '📖' / emoji: '🎩' -> semantic name
    def field(m):
        return f"{m.group(1)}: '{M.get(m.group(2), m.group(2))}'"
    line = re.sub(r"(icon|emoji): '([^']+)'", field, line)

    # 2) <span className="...">EMOJI</span> -> <Icon ... />
    def span_cls(m):
        emo = m.group(2).strip()
        name = M.get(emo)
        if not name:
            return m.group(0)
        return f'<Icon name="{name}" className="{m.group(1)}" />'
    line = re.sub(r'<span className="([^"]*)">([^<]*)</span>', span_cls, line)

    def span_plain(m):
        emo = m.group(1).strip()
        name = M.get(emo)
        if not name:
            return m.group(0)
        return f'<Icon name="{name}" />'
    line = re.sub(r'<span>([^<]*)</span>', span_plain, line)

    # 3) remaining emoji
    out = []
    i = 0
    changed = False
    while i < len(line):
        m = ANY.match(line, i)
        if not m:
            out.append(line[i]); i += 1; continue
        emo = m.group(0)
        changed = True
        if in_string(line, i):
            out.append(TEXT.get(emo, ''))
        else:
            out.append(f'<Icon name="{M[emo]}" />')
        i = m.end()
    if not changed:
        return line
    result = ''.join(out)
    # tidy doubled spaces created by removed emoji
    result = re.sub(r'(?<=\S) {2,}(?=\S)', ' ', result)
    return result


def add_import(text: str, path: str) -> str:
    if '<Icon' not in text or "from './icons'" in text or "from '../icons'" in text:
        return text
    rel = './icons' if os.path.dirname(path).endswith('src') else '../icons'
    imp = f"import {{ Icon }} from '{rel}';\n"
    lines = text.split('\n')
    idx = 0
    for n, l in enumerate(lines):
        if l.startswith('import '):
            idx = n + 1
    lines.insert(idx, imp)
    return '\n'.join(lines)


changed_files = []
for dirpath, _, files in os.walk(SRC):
    for fn in files:
        if not fn.endswith(('.tsx', '.ts')):
            continue
        p = os.path.join(dirpath, fn)
        with open(p, encoding='utf-8') as f:
            src = f.read()
        if not ANY.search(src):
            continue
        new = '\n'.join(convert_line(l) for l in src.split('\n'))
        if fn.endswith('.tsx') and '<Icon' in new:
            new = add_import(new, p)
        if new != src:
            with open(p, 'w', encoding='utf-8') as f:
                f.write(new)
            changed_files.append(os.path.relpath(p, ROOT))

print('changed:', len(changed_files))
for f in changed_files:
    print(' ', f)
