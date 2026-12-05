// 临时接口冒烟测试（验证完即删）
const BASE = 'http://127.0.0.1:3001/api';
const USER = `ayden_smoke_${Date.now()}`;
const PWD = 'smoke1234';

let pass = 0, fail = 0;
function check(name, cond, extra = '') {
  if (cond) { pass++; console.log(`PASS  ${name}${extra ? ' | ' + extra : ''}`); }
  else { fail++; console.log(`FAIL  ${name}${extra ? ' | ' + extra : ''}`); }
}

const req = async (method, path, body, token) => {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { json = text; }
  return { status: res.status, body: json };
};

const health = await req('GET', '/health');
check('health', health.status === 200 && health.body.ok === true, `status=${health.status}`);

let reg = await req('POST', '/auth/register', { username: USER, password: PWD });
if (reg.status === 409) reg = await req('POST', '/auth/login', { username: USER, password: PWD });
check('注册/登录拿到 token', reg.status === 200 && typeof reg.body.token === 'string', `status=${reg.status}`);
const token = reg.body.token;
check('新用户初始金币 100', reg.body.user?.coins === 100, `coins=${reg.body.user?.coins}`);

const login = await req('POST', '/auth/login', { username: USER, password: PWD });
check('密码登录成功', login.status === 200 && !!login.body.token);

const badLogin = await req('POST', '/auth/login', { username: USER, password: 'wrong-password' });
check('错误密码被拒绝', badLogin.status === 401, `status=${badLogin.status}`);

const me1 = await req('GET', '/me', null, token);
check('GET /me 可用', me1.status === 200 && me1.body.user?.username === USER);

const now = new Date().toISOString();
const pet = {
  type: 'cat', name: '咪咪', level: 2, exp: 15, hunger: 80, thirst: 80, happiness: 90,
  affection: 6, health: 100, lastFed: now, lastDrank: now, lastOnline: now, lastInteracted: now,
  decorations: ['ball'], home: 'cozy', environment: 'spring', consecutiveDays: 3, status: 'healthy',
};
const today = now.slice(0, 10);
const state = {
  coins: 130, dailyGoal: 25, dailyTimeGoal: 20, todayStudyMinutes: 12, lastStudyDate: today,
  learnedWords: [1, 2, 3], wrongWords: [5],
  todayLearnedWords: [1, 2],
  dailyStats: [{ date: today, wordsLearned: 3, quizCorrect: 4, quizTotal: 5, coinsEarned: 30 }],
  pet,
};
const put1 = await req('PUT', '/me', state, token);
check('PUT /me 全量同步', put1.status === 200, `status=${put1.status}`);

const me2 = await req('GET', '/me', null, token);
const u = me2.body?.user || {};
check('金币已持久化', u.coins === 130, `coins=${u.coins}`);
check('已学单词已持久化', JSON.stringify(u.learnedWords) === JSON.stringify([1, 2, 3]), JSON.stringify(u.learnedWords));
check('错题本已持久化', JSON.stringify(u.wrongWords) === JSON.stringify([5]), JSON.stringify(u.wrongWords));
check('今日单词已持久化', JSON.stringify([...u.todayLearnedWords].sort()) === JSON.stringify([1, 2]), JSON.stringify(u.todayLearnedWords));
check('每日统计已持久化', u.dailyStats?.some(s => s.date === today && s.quizCorrect === 4), JSON.stringify(u.dailyStats));
check('宠物已持久化', u.pet?.name === '咪咪' && u.pet?.decorations?.[0] === 'ball', JSON.stringify(u.pet?.name));
check('学习目标已持久化', u.dailyGoal === 25 && u.dailyTimeGoal === 20, `${u.dailyGoal}/${u.dailyTimeGoal}`);

const put2 = await req('PUT', '/me', { ...state, learnedWords: [1, 3], wrongWords: [], pet: null }, token);
check('PUT 差量删除', put2.status === 200);
const me3 = await req('GET', '/me', null, token);
const u3 = me3.body?.user || {};
check('删除的已学单词生效', JSON.stringify(u3.learnedWords) === JSON.stringify([1, 3]), JSON.stringify(u3.learnedWords));
check('清空错题本生效', u3.wrongWords?.length === 0);
check('删除宠物生效', u3.pet === null);

const quiz = await req('POST', '/me/quiz', { mode: 'past', correct: 7, total: 10, coinsEarned: 3 }, token);
check('刷题记录写入', quiz.status === 200 && quiz.body.ok === true);

const meta = await req('GET', '/library/meta');
check('题库统计', meta.body.wordCount === 2752 && meta.body.paperCount === 360, `words=${meta.body.wordCount} papers=${meta.body.paperCount}`);
check('真题年份跨度', meta.body.yearRange === '1996-2025', meta.body.yearRange);
check('年份数量 30', meta.body.years?.length === 30, `years=${meta.body.years?.length}`);
check('题库词数映射', meta.body.banks?.core === 1000 && meta.body.banks?.basic === 500, JSON.stringify(meta.body.banks));

const words = await req('GET', '/library/words?bank=core&pageSize=3');
check('按题库取词', words.body.words?.length === 3 && words.body.total === 1000, `total=${words.body.total}`);
check('单词字段完整', !!words.body.words?.[0]?.word && !!words.body.words?.[0]?.meaning);

const bankIds = await req('GET', '/library/bank-ids');
const bankKeys = Object.keys(bankIds.body.ids || {});
check('题库 id 列表', bankKeys.length === 6 && bankIds.body.ids?.core?.length === 1000, `banks=${bankKeys.length} core=${bankIds.body.ids?.core?.length}`);
check('题库 id 为数字数组', Array.isArray(bankIds.body.ids?.past) && bankIds.body.ids.past.every(v => typeof v === 'number'), `past=${bankIds.body.ids?.past?.length}`);

const papers2003 = await req('GET', '/library/papers?year=2003&limit=2');
check('按年份取真题', papers2003.body.papers?.length === 2 && papers2003.body.papers[0].year === 2003, `${papers2003.body.papers?.length} 题`);
check('真题选项为数组', Array.isArray(papers2003.body.papers?.[0]?.options) && papers2003.body.papers[0].options.length === 4);

const byWord = await req('GET', '/library/papers?wordId=1');
check('按 wordId 查真题', byWord.body.papers?.length >= 1 && byWord.body.papers.every(p => p.wordId === 1), `${byWord.body.papers?.length} 题`);

const noAuth = await req('GET', '/me');
check('未登录访问被拦截', noAuth.status === 401, `status=${noAuth.status}`);

/* ── 管理员接口 ──────────────────────────────────────── */
check('新注册用户角色为 user', reg.body.user?.role === 'user', `role=${reg.body.user?.role}`);

const adminLogin = await req('POST', '/auth/login', { username: 'admin', password: 'admin111' });
check('管理员账号可登录', adminLogin.status === 200 && adminLogin.body.user?.role === 'admin', `role=${adminLogin.body.user?.role}`);
const adminToken = adminLogin.body.token || '';

const adminNoAuth = await req('GET', '/admin/overview');
check('管理员接口未登录返回 401', adminNoAuth.status === 401, `status=${adminNoAuth.status}`);

const adminForbidden = await req('GET', '/admin/overview', null, token);
check('普通用户访问管理接口返回 403', adminForbidden.status === 403, `status=${adminForbidden.status}`);

const overview = await req('GET', '/admin/overview', null, adminToken);
check(
  '看板总览可用',
  overview.status === 200 && overview.body.users?.total >= 1 && typeof overview.body.study?.accuracy === 'number',
  `users=${overview.body.users?.total} accuracy=${overview.body.study?.accuracy}`,
);

const adminUsers = await req('GET', '/admin/users?pageSize=10', null, adminToken);
check('用户列表可用', adminUsers.status === 200 && adminUsers.body.users?.length >= 1, `total=${adminUsers.body.total}`);
const adminRow = adminUsers.body.users?.find(x => x.username === 'admin');
check(
  '列表含登录足迹字段',
  !!adminRow && typeof adminRow.loginCount === 'number' && typeof adminRow.lastLoginAt === 'string',
  `loginCount=${adminRow?.loginCount} lastLoginAt=${adminRow?.lastLoginAt}`,
);

const search = await req('GET', `/admin/users?q=${USER}`, null, adminToken);
check('用户搜索可用', search.body.users?.some(x => x.username === USER), `hits=${search.body.users?.length}`);

const detail = await req('GET', `/admin/users/${u3.id}`, null, adminToken);
check(
  '单用户详情可用',
  detail.status === 200 && detail.body.user?.username === USER && Array.isArray(detail.body.dailyStats),
  `dailyStats=${detail.body.dailyStats?.length} quiz=${detail.body.recentQuiz?.length}`,
);
check('详情不泄露凭证字段', detail.body.user?.password_hash === undefined && detail.body.user?.openid === undefined, 'masked');

const detail404 = await req('GET', '/admin/users/99999999', null, adminToken);
check('不存在的用户返回 404', detail404.status === 404, `status=${detail404.status}`);

const trend7 = await req('GET', '/admin/trend?days=7', null, adminToken);
check('趋势 7 天且已补齐日期', trend7.status === 200 && trend7.body.trend?.length === 7 && !!trend7.body.trend[0]?.date, `days=${trend7.body.trend?.length}`);

const trend30 = await req('GET', '/admin/trend?days=30', null, adminToken);
check('趋势可切到 30 天', trend30.body.trend?.length === 30, `days=${trend30.body.trend?.length}`);

/* ── 新模块：宠物 / 打字 / 听力 / 考试 的取词与结算路径 ────── */

// 词池主路径：按 id 批量取词（小程序 wordPool.ts，上限 100 个 id）
const coreIds = bankIds.body.ids.core.slice(0, 100);
const byIds = await req('GET', `/library/words?ids=${coreIds.join(',')}`);
check('ids 批量取词 100 个', byIds.status === 200 && byIds.body.words?.length === 100, `got=${byIds.body.words?.length}`);

const byFewIds = await req('GET', '/library/words?ids=1,2,3');
check('ids 批量取词 3 个', byFewIds.body.words?.length === 3 && byFewIds.body.words.every(w => !!w.meaning));

const badIds = await req('GET', '/library/words?ids=abc,,0,-5');
check('ids 非法值被忽略不报错', badIds.status === 200 && (badIds.body.words?.length || 0) === 0, `got=${badIds.body.words?.length}`);

// 词池退化路径：按题库分页取词
const pool100 = await req('GET', '/library/words?bank=core&page=1&pageSize=100');
check('题库分页取 100 词', pool100.body.words?.length === 100 && pool100.body.total === 1000, `got=${pool100.body.words?.length}`);
const oversize = await req('GET', '/library/words?bank=core&pageSize=1000');
check('pageSize 超上限被夹到 200', oversize.body.words?.length === 200, `got=${oversize.body.words?.length}`);

// 宠物：多件装饰 + 环境切换（宠物页商店/环境写入）
const petMulti = { ...pet, level: 3, affection: 260, decorations: ['hat', 'scarf'], environment: 'rainbow' };
const putPet = await req('PUT', '/me', { ...state, pet: petMulti }, token);
check('宠物多装饰/环境可写入', putPet.status === 200, `status=${putPet.status}`);
const mePet = await req('GET', '/me', null, token);
check(
  '宠物装饰与环境已持久化',
  JSON.stringify(mePet.body.user?.pet?.decorations) === JSON.stringify(['hat', 'scarf']) && mePet.body.user?.pet?.environment === 'rainbow',
  `${mePet.body.user?.pet?.environment}/${mePet.body.user?.pet?.level}`,
);

// 听力闯关 / 模拟考试 结算（含不及格 0 金币的情况）
const listenQuiz = await req('POST', '/me/quiz', { mode: 'listen', correct: 8, total: 10, coinsEarned: 10 }, token);
check('听力闯关结算写入', listenQuiz.status === 200 && listenQuiz.body.ok === true);
const examQuiz = await req('POST', '/me/quiz', { mode: 'exam', correct: 20, total: 20, coinsEarned: 40 }, token);
check('模拟考试满分结算写入', examQuiz.status === 200 && examQuiz.body.ok === true);
const examFail = await req('POST', '/me/quiz', { mode: 'exam', correct: 12, total: 20, coinsEarned: 0 }, token);
check('模拟考试不及格（0 金币）可写入', examFail.status === 200 && examFail.body.ok === true);

const detailQuiz = await req('GET', `/admin/users/${u3.id}`, null, adminToken);
const modes = (detailQuiz.body.recentQuiz || []).map(r => r.mode);
check('看板可见 listen/exam 记录', modes.includes('listen') && modes.includes('exam'), modes.join(','));

console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
