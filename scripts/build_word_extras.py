"""从现有词表生成词条扩展数据（词根词缀 / 词族 / 搭配 / 英文释义）。
输出 src/wordExtras.ts。纯本地规则，不依赖外部下载。"""
import re
import json
from pathlib import Path

ROOT = Path('C:/Users/-/Desktop/sat')
src = (ROOT / 'src/data.ts').read_text(encoding='utf-8')
pattern = re.compile(
    r'\{\s*id:\s*(\d+),\s*word:\s*"([^"]+)",\s*phonetic:\s*"([^"]*)",\s*meaning:\s*"([^"]*)",\s*example:\s*"([^"]*)",\s*exampleMeaning:\s*"([^"]*)"'
)
words = []
for m in pattern.finditer(src):
    words.append({
        'id': int(m.group(1)), 'word': m.group(2), 'phonetic': m.group(3),
        'meaning': m.group(4), 'example': m.group(5), 'exampleMeaning': m.group(6),
    })
print('parsed words', len(words))

# 常见拉丁/希腊词根：匹配后缀词根（单词结尾或词根位于中间）
ROOTS = {
    'spect': '看（spectare）', 'vid': '看（videre）', 'vis': '看（videre）',
    'aud': '听（audire）', 'scrib': '写（scribere）', 'script': '写（scribere）',
    'duc': '引导（ducere）', 'duct': '引导（ducere）', 'port': '搬运（portare）',
    'fer': '带来（ferre）', 'mit': '送（mittere）', 'miss': '送（mittere）',
    'pos': '放置（ponere）', 'pon': '放置（ponere）', 'struct': '建造（struere）',
    'tract': '拉（trahere）', 'ject': '投掷（iacere）', 'cred': '相信（credere）',
    'sent': '感觉（sentire）', 'sens': '感觉（sentire）', 'form': '形状（forma）',
    'fort': '强壮（fortis）', 'frag': '破碎（frangere）', 'fract': '破碎（frangere）',
    'lect': '读/选（legere）', 'log': '说话/学问（logos）', 'graph': '写（graphein）',
    'phil': '爱（philos）', 'mort': '死（mors）', 'vit': '生命（vita）',
    'anim': '生命/心（anima）', 'man': '手（manus）', 'ped': '脚（pes）',
    'cap': '拿（capere）', 'cept': '拿（capere）', 'cip': '拿（capere）',
    'ven': '来（venire）', 'vert': '转（vertere）', 'vers': '转（vertere）',
    'sol': '太阳/独自（sol）', 'terra': '地（terra）', 'aqua': '水（aqua）',
    'chron': '时间（chronos）', 'gen': '产生（gignere）', 'grad': '步（gradus）',
    'gress': '步（gradus）', 'ced': '走（cedere）', 'cess': '走（cedere）',
    'mem': '记忆（memor）', 'voc': '声音（vox）', 'vok': '声音（vox）',
    'path': '感受（pathos）', 'phob': '恐惧（phobos）', 'anthrop': '人（anthropos）',
    'phyt': '植物（phyton）', 'geo': '地球（ge）', 'astro': '星（astron）',
    'bio': '生命（bios）', 'techn': '技艺（techne）', 'psych': '心理（psyche）',
    'phoenix': '凤凰', 'dem': '人民（demos）', 'crat': '统治（kratos）',
}
PREFIX = {
    'un': '不、非', 'in': '不、向内', 'im': '不、向内', 'dis': '不、分开',
    're': '再、回', 'pre': '之前', 'pro': '向前、支持', 'anti': '反对',
    'de': '向下、去除', 'mis': '错误', 'over': '过度', 'under': '不足、在下',
    'inter': '之间', 'trans': '跨越', 'sub': '在下', 'super': '在上',
    'con': '共同', 'com': '共同', 'col': '共同', 'syn': '共同',
    'ex': '向外', 'en': '使进入', 'em': '使进入', 'fore': '前面',
    'semi': '半', 'multi': '多', 'micro': '小', 'macro': '大',
}
SUFFIX = {
    'tion': '名词：动作/结果', 'sion': '名词：动作/结果', 'ment': '名词：动作/结果',
    'ness': '名词：性质/状态', 'ity': '名词：性质', 'ance': '名词：状态', 'ence': '名词：状态',
    'er': '名词：做……的人', 'or': '名词：做……的人', 'ist': '名词：……主义者',
    'ic': '形容词：……的', 'ive': '形容词：有……倾向的', 'ous': '形容词：充满……的',
    'ful': '形容词：充满……的', 'less': '形容词：没有……的', 'able': '形容词：可……的',
    'ible': '形容词：可……的', 'al': '形容词：……的', 'ary': '形容词：……的',
    'ly': '副词：以……方式', 'ize': '动词：使……化', 'ise': '动词：使……化',
    'ify': '动词：使……化', 'ate': '动词：使……', 'en': '动词：使……',
}

# 简短英文释义：只覆盖最核心的一批词，其余留空由界面隐藏
EN_DEF = {
    'abandon': 'to leave something behind permanently',
    'abstract': 'existing as an idea rather than a physical thing',
    'abundant': 'more than enough; plentiful',
    'accelerate': 'to make something happen faster',
    'accommodate': 'to provide space or room for someone',
    'accomplish': 'to succeed in doing something',
    'accumulate': 'to collect or gather over time',
    'accurate': 'correct and exact',
    'acknowledge': 'to admit or accept that something is true',
    'acquire': 'to get or gain something',
    'adapt': 'to change so as to fit a new situation',
    'adequate': 'enough for what is needed',
    'adjacent': 'next to or near something',
    'advocate': 'to publicly support an idea',
    'aesthetic': 'relating to beauty or good taste',
    'affection': 'a feeling of fondness or love',
    'aggravate': 'to make a problem worse',
    'aggregate': 'a whole formed by combining several parts',
    'ambivalent': 'having mixed feelings about something',
    'ambiguous': 'open to more than one interpretation',
    'analyze': 'to study something in detail',
    'anticipate': 'to expect something before it happens',
    'apparent': 'easy to see or understand; evident',
    'appeal': 'to make a serious request; to be attractive',
    'approach': 'to come near to something',
    'appropriate': 'suitable for a particular situation',
    'approve': 'to officially agree to something',
    'arbitrary': 'based on personal choice rather than reason',
    'assess': 'to judge the value or quality of something',
    'assume': 'to believe something is true without proof',
    'attain': 'to reach or achieve something',
    'attempt': 'to try to do something',
    'attitude': 'a way of thinking or feeling about something',
    'attract': 'to draw something or someone toward you',
    'authentic': 'genuine and trustworthy',
    'autonomy': 'the right to govern oneself',
    'benefit': 'an advantage or good result',
    'bias': 'an unfair preference for one side',
    'boost': 'to increase or improve something',
    'burgeoning': 'growing rapidly',
    'campaign': 'a planned series of actions to achieve a goal',
    'capable': 'having the ability to do something',
    'capacity': 'the ability to hold or do something',
    'coherent': 'logical and consistent',
    'coincide': 'to happen at the same time',
    'commence': 'to begin',
    'commit': 'to promise to do something; to do something wrong',
    'compel': 'to force someone to do something',
    'compensate': 'to make up for something',
    'competent': 'having the necessary ability',
    'complement': 'something that completes or improves another thing',
    'complex': 'made of many connected parts; difficult',
    'component': 'a part of a larger whole',
    'conceive': 'to imagine or think of something',
    'consequence': 'a result of an action',
    'considerable': 'large or important enough to be noticed',
    'consistent': 'always behaving in the same way',
    'constitute': 'to form or make up something',
    'contemplate': 'to think deeply about something',
    'contradict': 'to say the opposite of something',
    'controversial': 'causing strong disagreement',
    'converge': 'to come together from different directions',
    'convince': 'to make someone believe something',
    'crucial': 'extremely important',
    'cumulative': 'increasing by successive additions',
    'decline': 'to become smaller or weaker',
    'deduce': 'to work out something from evidence',
    'deficit': 'a shortage or lack of something',
    'deliberate': 'done consciously and intentionally',
    'demonstrate': 'to show clearly that something is true',
    'derive': 'to obtain something from a source',
    'deteriorate': 'to become worse',
    'diminish': 'to make or become smaller',
    'discrepancy': 'a difference between two things that should match',
    'dispute': 'to argue about something',
    'distinct': 'clearly different',
    'distort': 'to change something so that it is no longer accurate',
    'diverse': 'including many different kinds',
    'dominant': 'most important or powerful',
    'dwindle': 'to become steadily smaller',
    'elaborate': 'containing many detailed parts',
    'eliminate': 'to completely remove something',
    'emerge': 'to appear or become known',
    'emphasize': 'to give special importance to something',
    'enhance': 'to improve the quality of something',
    'enormous': 'very large',
    'ensure': 'to make certain that something happens',
    'evident': 'clear or obvious',
    'exceed': 'to be greater than a limit',
    'exclude': 'to keep something out',
    'exhaust': 'to use up completely',
    'exhibit': 'to show something publicly',
    'exploit': 'to use something for your own advantage',
    'facilitate': 'to make an action easier',
    'fluctuate': 'to change frequently up and down',
    'formidable': 'very powerful or impressive',
    'founder': 'to fail or collapse completely',
    'generate': 'to produce or create something',
    'genuine': 'real and not fake',
    'gradual': 'happening slowly over time',
    'guarantee': 'to promise that something will happen',
    'hypothesis': 'an idea that can be tested',
    'identical': 'exactly the same',
    'imminent': 'about to happen very soon',
    'implement': 'to put a plan into action',
    'imply': 'to suggest something without saying it directly',
    'impose': 'to force something on someone',
    'incentive': 'something that encourages a person to act',
    'incisive': 'very clear and direct',
    'inevitable': 'certain to happen',
    'infer': 'to conclude from evidence',
    'ingredient': 'one of the parts of something',
    'inherent': 'existing as a natural part of something',
    'initial': ' occurring at the beginning',
    'innovative': 'new and creative',
    'insight': 'a deep understanding of something',
    'integrate': 'to combine parts into a whole',
    'intense': 'very strong or extreme',
    'interpret': 'to explain the meaning of something',
    'intricate': 'very detailed and complicated',
    'intriguing': 'very interesting because of being unusual',
    'invoke': 'to call on something for help or support',
    'isolate': 'to separate something from others',
    'justify': 'to show that something is right or reasonable',
    'legacy': 'something left behind by a previous time',
    'legitimate': 'allowed by law or rules',
    'maintain': 'to keep something in good condition',
    'manipulate': 'to control something skillfully or unfairly',
    'manufacture': 'to make something on a large scale',
    'marginal': 'very small or of limited importance',
    'mechanism': 'the way something works',
    'mediate': 'to help two sides reach an agreement',
    'meticulous': 'very careful about details',
    'minimize': 'to reduce something to the smallest possible amount',
    'modest': 'not large in amount or size',
    'motivate': 'to give someone a reason to act',
    'mutual': 'felt or done by each of two people toward the other',
    'negligible': 'too small to matter',
    'negotiate': 'to discuss in order to reach an agreement',
    'notion': 'an idea or belief',
    'obscure': 'not well known or hard to understand',
    'obtain': 'to get something',
    'obvious': 'easy to see or understand',
    'occupy': 'to fill or take up space',
    'offspring': 'the young of an animal or person',
    'outcome': 'the final result of an action',
    'outstanding': 'extremely good',
    'overwhelm': 'to affect someone very strongly',
    'perceive': 'to notice or understand something',
    'persist': 'to continue firmly despite difficulty',
    'perspective': 'a particular way of thinking about something',
    'phenomenon': 'something that can be observed',
    'plausible': 'seeming reasonable or probable',
    'potential': 'having the possibility of becoming something',
    'precise': 'exact and accurate',
    'predominant': 'main or most common',
    'preliminary': 'done before the main part',
    'prevalent': 'common in a particular area or time',
    'principle': 'a basic rule or belief',
    'priority': 'the thing that is most important',
    'prominent': 'important or easily noticed',
    'prompt': 'to cause or encourage something to happen',
    'prohibit': 'to forbid something officially',
    'promote': 'to help something develop or be accepted',
    'proportion': 'the relation of one part to the whole',
    'pursue': 'to try to achieve something over time',
    'radical': 'very different from the usual; extreme',
    'reinforce': 'to make something stronger',
    'reluctant': 'unwilling to do something',
    'remarkable': 'very unusual and impressive',
    'renew': 'to make something new again',
    'resilient': 'able to recover after difficulty',
    'resolve': 'to find a solution to something',
    'restrain': 'to keep something under control',
    'retain': 'to keep possession of something',
    'reveal': 'to make something known',
    'rigorous': 'very strict and thorough',
    'rival': 'a person or thing that competes with another',
    'significant': 'important or meaningful',
    'similar': 'almost the same',
    'sophisticated': 'very developed and complex',
    'substantial': 'large in amount or importance',
    'subtle': 'not obvious; difficult to notice',
    'sustain': 'to keep something going',
    'tendency': 'a natural inclination to behave in a certain way',
    'thorough': 'complete and very careful',
    'thrive': 'to grow or be successful',
    'transform': 'to change something completely',
    'transition': 'the process of changing from one state to another',
    'transmit': 'to send something from one place to another',
    'undermine': 'to weaken something gradually',
    'uniform': 'the same in all parts or cases',
    'unique': 'being the only one of its kind',
    'utilize': 'to make use of something',
    'valid': 'based on good evidence or reasoning',
    'vary': 'to be different or change',
    'vibrant': 'full of energy and life',
    'vivid': 'very bright, clear, or detailed',
    'voluntary': 'done by choice, not by force',
    'widespread': 'found over a large area',
    'withstand': 'to resist something successfully',
    'yield': 'to produce a result or give way',
}

def analyze(word):
    w = word.lower()
    roots = []
    for root, desc in ROOTS.items():
        if len(root) >= 4 and root in w:
            roots.append(f'{root} = {desc}')
    affixes = []
    for pre, desc in PREFIX.items():
        if len(pre) >= 2 and w.startswith(pre) and len(w) - len(pre) >= 3:
            affixes.append(f'{pre}- = {desc}')
    for suf, desc in SUFFIX.items():
        if len(suf) >= 3 and w.endswith(suf) and len(w) - len(suf) >= 3:
            affixes.append(f'-{suf} = {desc}')
    return roots[:2], affixes[:3]

extras = {}
for item in words:
    w = item['word']
    roots, affixes = analyze(w)
    # 搭配：从例句中抽取 "单词 + 介词" 或 "介词 + 单词"
    collocations = []
    ex = item['example'].lower().replace('.', '').replace(',', '')
    tokens = ex.split()
    wl = w.lower()
    for i, t in enumerate(tokens):
        tclean = t.strip('"“”')
        if tclean == wl or tclean.startswith(wl[:max(3, len(wl) - 2)]):
            for j in (i - 1, i + 1):
                if 0 <= j < len(tokens):
                    near = tokens[j].strip('"“”')
                    if near in {'of', 'to', 'in', 'on', 'for', 'with', 'from', 'by', 'at', 'into', 'about', 'as'}:
                        collocations.append(f'{w} {near}' if j > i else f'{near} {w}')
    collocations = list(dict.fromkeys(collocations))[:2]
    extras[str(item['id'])] = {
        'root': roots,
        'affix': affixes,
        'en': EN_DEF.get(w, ''),
        'collocation': collocations,
    }

# 词族：共享同一词根的单词
families = {}
for item in words:
    roots, _ = analyze(item['word'])
    for r in roots:
        key = r.split(' ')[0]
        families.setdefault(key, []).append(item['word'])
families = {k: v[:12] for k, v in families.items() if len(v) > 1}

out = (
    '// 自动生成，勿手改。来源：scripts/build_word_extras.py\n'
    'export interface WordExtra { root: string[]; affix: string[]; en: string; collocation: string[]; }\n\n'
    'export const WORD_EXTRAS: Record<string, WordExtra> = ' + json.dumps(extras, ensure_ascii=False, indent=1) + ';\n\n'
    'export const WORD_FAMILIES: Record<string, string[]> = ' + json.dumps(families, ensure_ascii=False, indent=1) + ';\n'
)
(ROOT / 'src/wordExtras.ts').write_text(out, encoding='utf-8')
print('wordExtras.ts written', len(out), 'bytes; families', len(families))
