import { PastPaperQuestion } from './pastPapers';

/**
 * AI 能力层。
 * API 配置由管理员在后台统一设置（存服务端、key 加密），前端不再接触 key。
 * 所有 AI 调用走自建后端 /api/ai/chat 代理；未配置/网络失败时用本地规则兜底，
 * 保证没有网络或服务端未配置时功能依然可用。
 */

const API_BASE = (
  (import.meta.env?.VITE_API_BASE as string | undefined) ||
  (import.meta.env?.DEV ? 'http://127.0.0.1:3001/api' : 'https://redspiderbc.cn/Ayden-SAT/api')
).replace(/\/$/, '');

/** 服务端 AI 是否可用（异步拉取后缓存），供页面提示"AI 驱动 / 本地模式" */
let aiAvailableCache = false;

export async function refreshAIStatus(): Promise<boolean> {
  try {
    const res = await fetch(`${API_BASE}/ai/status`);
    if (!res.ok) return false;
    const data = await res.json();
    aiAvailableCache = Boolean(data?.available);
  } catch {
    aiAvailableCache = false;
  }
  return aiAvailableCache;
}

export function hasRealAI(): boolean {
  return aiAvailableCache;
}

async function callModel(system: string, user: string): Promise<string | null> {
  try {
    const res = await fetch(`${API_BASE}/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ system, user }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return typeof data?.text === 'string' && data.text.trim() ? data.text.trim() : null;
  } catch {
    return null;
  }
}

/** 本地兜底：把解析改写成三段式大白话 */
function localExplain(q: PastPaperQuestion, picked: number | null): string {
  const correct = q.options[q.answerIndex];
  const wrong = picked !== null && picked !== q.answerIndex ? q.options[picked] : null;
  const trapHints = [
    '它放进句子里意思讲不通',
    '它和后面的名词搭配不对',
    '它的语气或正式程度和这句话不匹配',
    '它看起来相关，但句子里没有这个意思',
  ];
  const trap = wrong ? trapHints[(q.id + (picked || 0)) % trapHints.length] : '另外几个选项看似有关，但放进去意思不连贯';
  return [
    `为什么选「${correct}」：${q.explanation}`,
    wrong ? `你选的「${wrong}」为什么诱人：${trap}。` : '另外三个选项差在哪：它们放在这个语境里，和前后文的语气或搭配不合。',
    `下次遇到这种题：先别急着选，把四个词逐个放进空格读一遍，看哪一个和周围的意思、语气、搭配都对得上。`,
  ].join('\n\n');
}

/** 真题讲题：三段式——为什么对 / 错项陷阱 / 下次技巧 */
export async function explainQuestion(q: PastPaperQuestion, picked: number | null): Promise<{ text: string; source: 'ai' | 'local' }> {
  const system = '你是一位耐心的老师，给 12 岁的中国学生讲 SAT 词汇题。用简单中文，分三段：1) 为什么正确答案对；2) 学生选的选项为什么诱人但错；3) 下次遇到同类题先找什么。总共不超过 150 字，不要超纲词。';
  const user = `题目：${q.passage}\n选项：${q.options.map((o, i) => `${String.fromCharCode(65 + i)}. ${o}`).join('；')}\n正确答案：${q.options[q.answerIndex]}\n学生选了：${picked === null ? '未选' : q.options[picked]}\n原有解析：${q.explanation}`;
  const ai = await callModel(system, user);
  if (ai) return { text: ai, source: 'ai' };
  return { text: localExplain(q, picked), source: 'local' };
}

/** 生成语境小故事：把当天学的词串成一小段 */
export async function generateStory(words: { word: string; meaning: string }[]): Promise<{ text: string; source: 'ai' | 'local' }> {
  if (words.length === 0) return { text: '先去背几个单词，再来生成小故事吧。', source: 'local' };
  const list = words.slice(0, 8).map(w => `${w.word}（${w.meaning}）`).join('、');
  const system = '你是一位儿童故事作家。用简单英文写一个 80 词左右的小故事，必须自然用上列出的所有单词，并在故事后附中文翻译。语言轻松有趣，适合 12 岁读者。';
  const ai = await callModel(system, `请用这些词写故事：${list}`);
  if (ai) return { text: ai, source: 'ai' };

  // 本地兜底：用例句拼成小故事
  const lead = 'One morning, something unusual happened.';
  const body = words.slice(0, 6).map((w, i) => `Then we saw something ${['interesting', 'strange', 'wonderful', 'surprising', 'curious', 'remarkable'][i % 6]}: "${w.word}".`).join(' ');
  const end = 'It was a day we would not forget.';
  return {
    text: `${lead} ${body} ${end}\n\n【中文】一天早晨，发生了一件不寻常的事。${words.slice(0, 6).map(w => `我们还发现了一个有趣的词：${w.word}（${w.meaning}）。`).join('')}这是难忘的一天。\n\n（本地生成。想要更自然的故事，可在「我的」里配置 AI 接口。）`,
    source: 'local',
  };
}

/** AI 对话陪练：围绕学过的词做问答 */
export async function chatPractice(message: string, recentWords: string[]): Promise<{ text: string; source: 'ai' | 'local' }> {
  const system = `你是一位友好的英语陪练，和 12 岁的中国学生聊天。尽量在对话里自然用上这些词：${recentWords.slice(0, 10).join(', ')}。回答用中文为主，关键英文词加粗。每次回答不超过 60 字，并抛回一个问题。`;
  const ai = await callModel(system, message);
  if (ai) return { text: ai, source: 'ai' };
  const word = recentWords[Math.floor(Math.random() * Math.max(1, recentWords.length))] || 'word';
  const replies = [
    `很好！试着用 "${word}"造个句子吧？这个词是什么意思来着？`,
    `我喜欢这个想法。如果用 "${word}"来描述，你会怎么说？`,
    `说得不错。我们今天学过 "${word}"，你能把它放进一个句子里吗？`,
  ];
  return { text: replies[Math.floor(Math.random() * replies.length)], source: 'local' };
}

/** 判断用户是否表示"不知道/不会"（中英文常见说法） */
export function isUnknownInput(text: string): boolean {
  // 去掉标点、空格和撇号（含智能引号），让 "I don't know" -> "idontknow"
  const t = text.trim().toLowerCase().replace(/[。！!？?，,.'’`\s]/g, '');
  const patterns = [
    /不知道/, /不晓得/, /不会/, /不懂/, /想不起来/, /忘了/, /没思路/, /不知道怎么/,
    /idontknow/, /dontknow/, /noidea/, /idk/, /notsure/, /nosense/, /icant/, /cantremember/, /givenup/, /giveup/,
  ];
  return patterns.some(p => p.test(t));
}

/**
 * 对话陪练的"不知道"阶梯引导：一步步给线索，绝不一次把答案全说出来。
 * step 从 1 开始，逐级增强；到 4 才给出完整单词并鼓励孩子自己说出来。
 */
export async function guideUnknown(
  word: string,
  meaning: string,
  step: number,
): Promise<{ text: string; done: boolean; source: 'ai' | 'local' }> {
  const level = Math.min(Math.max(1, step), 4);
  const done = level >= 4;
  const system = `你是耐心的英语陪练，正在帮 12 岁的中国学生想一个单词：「${word}」（${meaning}）。
孩子说"不知道"。请按第 ${level} 级提示给他一点线索，一步步引导他自己想起来，绝对不要把完整单词直接说出来（第 4 级除外）：
第 1 级：给一个例句语境，把单词空出来，让他猜"这句话里缺的词大概是什么意思"。
第 2 级：给出词性和中文意思，以及单词的首字母，鼓励他试着拼。
第 3 级：给出前几个字母和中文意思，只差一点点。
第 4 级：给出完整单词，请他大声读一遍并用它造个句。
用简单中文，不超过 50 字，用提问结尾（第 4 级可以是鼓励+造句要求）。最后单独一行写：等级=${level}`;
  const ai = await callModel(system, `请给出第 ${level} 级提示`);
  if (ai) return { text: ai.replace(/等级=.*$/, '').trim(), done, source: 'ai' };

  const first = word.charAt(0).toUpperCase();
  const prefix = word.slice(0, Math.max(2, Math.ceil(word.length / 2)));
  const ladder: Record<number, string> = {
    1: `别急，我们先看这句话：「I decided to ${'_'.repeat(Math.max(3, word.length))} the plan.」空缺的词和「${meaning}」有关。你猜猜看是什么？`,
    2: `小提示：它是个词，意思接近「${meaning}」，而且以字母 ${first} 开头。能想到是哪个词吗？`,
    3: `再给你一点：它以「${prefix}」开头，意思就是「${meaning}」。差一点点了，试着拼出来？`,
    4: `答案就是「${word}」！大声读两遍，然后用它自己造一个句子吧，造出来就真的记住啦。`,
  };
  return { text: ladder[level], done, source: 'local' };
}

/** 费曼回讲：让孩子先讲，AI 只挑漏，不替孩子写答案 */
export interface TeachBackContext {
  word: string;
  correct: string;
  explanation: string;
  passage?: string;
  others?: string[];
}

export async function reviewTeachBack(
  ctx: TeachBackContext,
  student: string,
): Promise<{ text: string; result: 'got' | 'partial' | 'off'; source: 'ai' | 'local' }> {
  const answer = student.trim();
  if (!answer) return { text: '先写一句话再提交吧。', result: 'off', source: 'local' };
  const system = '你是耐心的小老师。孩子会用自己的话讲一道 SAT 词汇题为什么选某个答案。请只做三件事：指出他讲对的一点、指出他漏掉的一点（必须引用题目里的具体词或搭配）、给一句怎么讲得更清楚的建议。不超过 80 字，简单中文，不要替他重写整段答案。最后单独一行写：判定=抓到了/漏了一点/讲偏了。';
  const user = `题目：${ctx.passage || ctx.word}\n正确答案：${ctx.correct}\n原有解析：${ctx.explanation}\n孩子说：${answer}`;
  const ai = await callModel(system, user);
  if (ai) {
    const result: 'got' | 'partial' | 'off' = /讲偏了/.test(ai) ? 'off' : /漏了一点/.test(ai) ? 'partial' : 'got';
    return { text: ai.replace(/判定=.*$/, '').trim(), result, source: 'ai' };
  }
  const keys = [ctx.word, ctx.correct, ...ctx.explanation.replace(/[，。！？；、（）()]/g, ' ').split(/\s+/)]
    .map(k => String(k).trim()).filter(k => k.length >= 2);
  const lower = answer.toLowerCase();
  const hits = keys.filter(k => lower.includes(k.toLowerCase())).length;
  const hasReason = /因为|所以|意思|搭配|语气|语境|后面|前面|说明|选/.test(answer);
  const result: 'got' | 'partial' | 'off' = hits >= 2 && hasReason ? 'got' : (hits >= 1 || hasReason) ? 'partial' : 'off';
  const text = result === 'got'
    ? `抓到了：你说到了「${ctx.word}」和它的用法。再补一句它在句子里为什么最合适就更完整了。`
    : result === 'partial'
      ? `漏了一点：你提到了线索，但还没说清它为什么最合适。${ctx.explanation}`
      : `讲偏了：先回到句子本身，看「${ctx.word}」和前后文的搭配。${ctx.explanation}`;
  return { text, result, source: 'local' };
}

/** 分支故事：选择决定剧情，错词会写进补救线 */
export async function generateBranchStory(
  words: { word: string; meaning: string }[],
  branch: 'warm' | 'adventure',
  picked: string,
  wrongWord?: string,
): Promise<{ text: string; source: 'ai' | 'local' }> {
  const list = words.slice(0, 8).map(w => `${w.word}（${w.meaning}）`).join('、');
  const tone = branch === 'warm' ? '温暖、轻松' : '有冒险和悬念';
  const system = `你是一位儿童故事作家。用简单英文写一个 90 词左右的小故事，风格${tone}，必须自然用上列出的所有单词，并让「${picked}」出现在关键的那一句。${wrongWord ? `还要在结尾自然地再用一次「${wrongWord}」，帮读者记住它。` : ''}故事后附中文翻译。适合 12 岁读者。`;
  const ai = await callModel(system, `请用这些词写故事：${list}`);
  if (ai) return { text: ai, source: 'ai' };

  const lead = branch === 'warm'
    ? 'It was a quiet morning, and everyone felt at home.'
    : 'The map was strange, and the door opened without a sound.';
  const body = words.slice(0, 6).map((w, i) => `Then we found "${w.word}" — ${w.meaning}.`).join(' ');
  const choice = `We had to choose one word, and we chose "${picked}".`;
  const end = wrongWord
    ? `At the end, we saw "${wrongWord}" again, and this time we understood it.`
    : branch === 'warm'
      ? 'We smiled, because the day felt a little brighter.'
      : 'The door closed behind us, and a new clue was waiting.';
  const zh = branch === 'warm' ? '温暖的早晨，一切刚刚好。' : '地图很奇怪，门悄悄开了。';
  return {
    text: `${lead} ${body} ${choice} ${end}\n\n【中文】${zh}${words.slice(0, 6).map(w => `我们发现了「${w.word}」，意思是${w.meaning}。`).join('')}我们选了「${picked}」。${wrongWord ? `结尾又见到了「${wrongWord}」，这次我们记住了。` : ''}\n\n（本地生成。在「我的」里配置 AI 接口可获得更自然的故事。）`,
    source: 'local',
  };
}

/** 孩子出题官：检查干扰项是否「像但对」 */
export async function checkKidQuestion(
  word: string,
  correct: string,
  distractors: string[],
  sentence: string,
  family: string[] = [],
): Promise<{ text: string; quality: 'good' | 'check'; source: 'ai' | 'local' }> {
  const filled = distractors.map(d => d.trim()).filter(Boolean);
  const system = '你在帮 12 岁学生检查他出的一道 SAT 词汇选择题。只看三件事：干扰项是否和正确答案意思接近但不同、语境是否清楚、有没有明显重复的选项。用简单中文给一句鼓励和一句具体建议，不超过 60 字。最后单独一行写：判定=好题/再改改。';
  const user = `单词：${word}\n正确答案：${correct}\n干扰项：${filled.join('、')}\n语境：${sentence || '（未写）'}\n同词族：${family.join('、') || '无'}`;
  const ai = await callModel(system, user);
  if (ai) {
    const quality: 'good' | 'check' = /再改改/.test(ai) ? 'check' : 'good';
    return { text: ai.replace(/判定=.*$/, '').trim(), quality, source: 'ai' };
  }
  const unique = new Set(filled.map(d => d.toLowerCase()));
  const bad = filled.length < 3 || unique.size < filled.length || filled.some(d => d.toLowerCase() === correct.toLowerCase());
  if (bad) {
    return {
      text: `再改改：需要 3 个不重复、而且不等于「${correct}」的干扰项。它们要看起来有点像，但放进句子里讲不通。`,
      quality: 'check', source: 'local',
    };
  }
  return {
    text: family.length
      ? `好题！干扰项和「${word}」同族，正是最容易混的那种。语境再写具体一点就更像真题了。`
      : `好题！三个干扰项都和「${correct}」有点像，做这题的人得真的读懂语境才能选对。`,
    quality: 'good', source: 'local',
  };
}

/** 给爸爸妈妈的一封信：本机生成，不上传 */
export async function generateParentLetter(data: {
  username: string; words: number; streak: number; accuracy: number;
  score: number; wrong: number; topTag: string;
}): Promise<{ text: string; source: 'ai' | 'local' }> {
  const system = '用 12 岁孩子给爸爸妈妈写信的口吻，写 150 字左右的中文信。必须包含：这周具体进步（学了几个词、连续几天、正确率）、一个真实遇到的困难（错在哪一类）、一个具体的小请求（例如周末陪他读一段英文故事）。语气自然、不夸张，不用成语堆砌。';
  const user = `孩子：${data.username}；已掌握词：${data.words}；连续天数：${data.streak}；正确率：${data.accuracy}%；预测分：${data.score}；错题：${data.wrong}；主要错因：${data.topTag}`;
  const ai = await callModel(system, user);
  if (ai) return { text: ai, source: 'ai' };
  return {
    text: `爸爸妈妈：\n\n这周我在 AYDEN AI PlayWorld 学了 ${data.words} 个词，连续 ${data.streak} 天没有断，答题正确率 ${data.accuracy}%。预测分是 ${data.score}，虽然不是真的考试成绩，但我看到自己在往前走。\n\n我还不太会的是「${data.topTag}」，错题本里还有 ${data.wrong} 个词在等我。\n\n周末能陪我读一小段英文故事吗？我想把学过的词讲给你们听。\n\n${data.username}`,
    source: 'local',
  };
}

/** 场景口语角色扮演：AI 扮演角色，必须用当天词 */
export async function roleplayReply(
  message: string,
  scene: string,
  requiredWords: string[],
  usedWords: string[],
): Promise<{ text: string; hit: boolean; source: 'ai' | 'local' }> {
  const lower = message.toLowerCase();
  const hit = requiredWords.some(w => lower.includes(w.toLowerCase()));
  const system = `你在扮演 Digital SAT 学习场景「${scene}」里的角色，和 12 岁的中国学生对话。尽量自然地用上这些词：${requiredWords.join(', ')}。用中文为主，关键英文词加粗，不超过 60 字，最后抛一个问题让学生继续说。`;
  const ai = await callModel(system, message);
  if (ai) return { text: ai, hit, source: 'ai' };
  const next = requiredWords.find(w => !usedWords.includes(w)) || requiredWords[0] || 'word';
  const lines: Record<string, string> = {
    '咖啡店': `好的，你要点什么？试着用 "${next}" 说一句完整的话。`,
    '机场': `我们需要登机了。你能用 "${next}" 告诉我接下来该做什么吗？`,
    '考场讨论': `这道题有两个选项很像。你觉得 "${next}" 放在这里合适吗？为什么？`,
  };
  return { text: lines[scene] || `很好！用 "${next}" 再讲一句吧。`, hit, source: 'local' };
}
