// 品牌信息与产品介绍文案：与 web 端 src/brand.ts 保持一致，改动时请同步两端
export const BRAND = {
  name: 'AYDEN AI PlayWorld',
  nameShort: 'AYDEN',
  tagline: '玩转单词 · 探索世界',
  sloganEn: 'Play words, Play the world.',
  sloganZh: '玩转单词，探索世界。',
  sloganAlt: '在单词的玩乐之中，奔赴更大的世界。',
  footerWords: '以少年之力，玩转单词，奔赴广阔世界。',
  author: 'AYDEN',
  authorAge: 12,
  version: '1.0.0',
};

// 名字寓意：Play-Word 与 Play-World 的谐音双关
export const NAME_MEANING = [
  {
    icon: 'party',
    title: 'Play-Word · 玩转单词',
    desc: '把背单词变成一件好玩的事，用卡片游戏与真题闯关的方式记住 SAT 词汇。',
  },
  {
    icon: 'globe',
    title: 'Play-World · 玩转世界',
    desc: '学好语言，用知识去探索更大的世界；语言是通往世界的钥匙。',
  },
];

// 小程序首页 / 介绍页简短介绍
export const INTRO_PARAGRAPHS = [
  '大家好，我是 AYDEN，今年12岁。',
  '之前在准备 SAT 单词的时候，我发现市面上学习工具很分散，背单词、做练习要来回切换不同软件。学习AI之后，我萌生了一个想法：能不能做属于我们同龄人的背词工具。',
  '于是就有了 AYDEN AI PlayWorld。',
  '希望大家不只是机械地记忆单词，在玩乐当中掌握词汇；借由语言，去看见、探索更大的世界。我想用自己学到的AI，帮助更多小伙伴，玩转单词，也奔赴属于自己的广阔世界。',
];

// 完整品牌故事
export const STORY_TITLE = '一个12岁少年，为什么要做一款背单词小程序？';
export const STORY_PARAGRAPHS = [
  'AYDEN 今年12岁，热爱编程与AI。在自己备考 SAT 单词的过程里，他有很深的体会：现有的各类学习软件相互割裂。记单词是一个App，刷题练习又换到另外一个，来回切换很耗精力。很多产品站在成年人视角设计，并不完全贴合少年的学习节奏。',
  '当他开始系统学习AI开发，一个想法慢慢萌发：同龄人，也可以为同龄人打造学习工具。',
  '做完学校作业之后，AYDEN 挤出课余时间写代码、反复调试。自己就是第一位测试用户，一遍一遍体验，修改枯燥的环节，调整单词难度。AYDEN AI PlayWorld 就这样诞生了。',
  '名字里面藏着一层小心思：Play-Word，是快乐地玩转单词；Play-World，则寓意学好语言之后，去探索广阔的世界。',
  '这款AI背词小程序，不只是用来刷单词打卡。借助AI适配少年的学习节奏，用闯关、卡片游戏的形式记忆 SAT 词汇。',
];
export const STORY_QUOTE = '也许我现在能力有限，但希望用我学到的AI力量，陪伴更多同学。先玩转单词，再去拥抱更大的世界。';

/** 自我介绍：设计理念与开发原因。与网页端 src/brand.ts 保持一致 */
export const SELF_INTRO_TITLE = '自我介绍';
export const SELF_INTRO_LEAD = '我是 AYDEN，12 岁。这个小网站是我为自己和同龄人做的 SAT 背单词工具。';
export const SELF_INTRO_WHY = {
  title: '为什么要做它',
  paragraphs: [
    '准备 SAT 单词的时候，我要在好几个软件之间跳来跳去：一个负责背词，一个负责做题，听发音又要再打开一个。来回切换很费劲，也容易把刚记住的词弄丢。',
    '很多学习软件是按成年人的习惯做的，任务一堆上来，断一天就像欠了一笔账。我还是学生，写完作业才有时间学。我想要的是打开就能学一会儿，而不是先被进度吓到。',
    '后来我开始学着用 AI 写程序。我就想：同龄人遇到的问题，也可以由同龄人来做一个小网站解决。自己先用，不好用就改，AYDEN AI PlayWorld 就是这样一点一点长出来的。',
  ],
};
export const SELF_INTRO_IDEA = {
  title: '设计理念',
  points: [
    {
      title: '玩，是为了记得住',
      desc: '金币、关卡和宠物是每天打开的理由，不是为了比谁刷得更多。听不懂的词先留在这一轮结束页，由你决定要不要再背，而不是自动堆进错题本。',
    },
    {
      title: '背单词和做题放在一起',
      desc: '看见一个词，就能看到它在句子里怎么考。不用背完词再换一个软件找题目。',
    },
    {
      title: '耳朵也要参加',
      desc: '可以先听发音再想意思，也可以看着中文把单词读出来。发音尽量用同一种声音，免得越听越混。',
    },
    {
      title: '按少年的节奏来',
      desc: '词库从易到难，每天的目标自己定。学一会儿就停，也算完成。语言先玩转，再拿去看更大的世界。',
    },
  ],
};

// 功能一览
export const FEATURES = [
  { icon: 'library', title: '六大词库', desc: '基础保底 / 高频核心 / 熟词僻义 / 学科主题 / 冲刺难题 / 历年真题词汇' },
  { icon: 'pen', title: '近三十年真题', desc: '1996-2025 共计 360 道真题，标注来源场次，逐题解析' },
  { icon: 'volume', title: '单词朗读', desc: '点一下就能听发音，边听边记，读音与释义同时入脑' },
  { icon: 'book', title: '错题本', desc: '做错的词自动收录，随时回看复习，直到真正掌握' },
  { icon: 'headphones', title: '听力复习', desc: '只听发音选释义的听音闯关，加磨耳朵连播与跟读录音对比' },
  { icon: 'mic-vocal', title: '语音背词', desc: '听发音想意思，或看中文把单词读出来，一轮 10 个词' },
  { icon: 'target', title: '模拟考试', desc: '20 题混合题型测验，全对赢 40 金币，成绩计入刷题统计' },
  { icon: 'gamepad', title: '打字游戏', desc: '看中文释义抢选单词，五个关卡逐步加难，过关得金币' },
  { icon: 'paw', title: '宠物养成', desc: '用金币领养专属宠物，喂食喂水、换装打扮、陪伴每日学习' },
  { icon: 'cloud', title: '云端同步', desc: '账号登录后学习进度存入服务器，换设备也不丢' },
  { icon: 'bot', title: 'AI 适配节奏', desc: '按少年的学习节奏设计难度梯度，循序渐进不枯燥' },
];
