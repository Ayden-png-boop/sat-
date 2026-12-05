import { useSyncExternalStore } from 'react';
import Taro from '@tarojs/taro';
import * as api from './api';
import type { DailyStat, LibraryMeta, User } from './types';

const USER_KEY = 'ayden_user';
const BANK_IDS_KEY = 'ayden_bank_ids';
const META_KEY = 'ayden_meta';

/**
 * 是否使用微信同声传译插件做语音合成。
 * 该插件目前仅对企业主体小程序开放：个人主体请保持 false（默认走在线发音兜底）；
 * 企业主体在 app.config.ts 中启用 plugins.WechatSI 后，把这里改为 true。
 */
const USE_WECHAT_SI = false;

export interface AppState {
  /** 冷启动流程是否已完成（避免页面在数据就绪前闪空态） */
  ready: boolean;
  user: User | null;
  meta: LibraryMeta | null;
  bankIds: Record<string, number[]> | null;
  syncing: boolean;
  lastError: string;
}

let state: AppState = {
  ready: false,
  user: null,
  meta: null,
  bankIds: null,
  syncing: false,
  lastError: '',
};

const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((fn) => fn());
}

function setState(patch: Partial<AppState>) {
  state = { ...state, ...patch };
  emit();
}

export function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getState(): AppState {
  return state;
}

/** 页面中读取全局状态 */
export function useStore(): AppState {
  return useSyncExternalStore(subscribe, getState, getState);
}

export function isLoggedIn(): boolean {
  return !!state.user && !!api.getToken();
}

/* ── 工具 ────────────────────────────────────────────── */

export function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function statOf(user: User, date: string): DailyStat {
  let stat = user.dailyStats.find((s) => s.date === date);
  if (!stat) {
    stat = { date, wordsLearned: 0, quizCorrect: 0, quizTotal: 0, coinsEarned: 0 };
    user.dailyStats.push(stat);
  }
  return stat;
}

/** 跨天时重置今日数据 */
function ensureToday(user: User) {
  const t = today();
  if (user.lastStudyDate !== t) {
    user.todayLearnedWords = [];
    user.todayStudyMinutes = 0;
    user.lastStudyDate = t;
  }
}

/* ── 本地存储 ────────────────────────────────────────── */

function persistLocal(user: User | null) {
  try {
    if (user) Taro.setStorageSync(USER_KEY, user);
    else Taro.removeStorageSync(USER_KEY);
  } catch {
    /* 忽略存储异常 */
  }
}

export function setUser(user: User, options: { sync?: boolean } = {}) {
  setState({ user });
  persistLocal(user);
  if (options.sync !== false) scheduleSync();
}

/** 以「不可变更新」的方式修改用户数据：改完自动落盘 + 防抖同步到后端 */
export function updateUser(mutator: (user: User) => void, options: { sync?: boolean } = {}) {
  const current = state.user;
  if (!current) return;
  const next = clone(current);
  ensureToday(next);
  mutator(next);
  setUser(next, options);
}

/** 未登录时也能离线背单词：首次操作时创建一个本地访客账号 */
export function ensureUser(): User {
  if (state.user) return state.user;
  const guest: User = {
    id: `local_${Date.now()}`,
    username: '本地访客',
    coins: 100,
    learnedWords: [],
    wrongWords: [],
    dailyStats: [],
    dailyGoal: 20,
    dailyTimeGoal: 0,
    todayLearnedWords: [],
    todayStudyMinutes: 0,
    lastStudyDate: today(),
    pet: null,
    createdAt: new Date().toISOString(),
  };
  setUser(guest, { sync: false });
  return guest;
}

export function currentOrGuest(): User {
  return state.user || ensureUser();
}

/* ── 学习行为 ────────────────────────────────────────── */

export const COIN_PER_WORD = 1;

/** 认识该词：计入已学 + 送金币（每个词只奖励一次） */
export function learnWord(wordId: number) {
  updateUser((user) => {
    if (!user.learnedWords.includes(wordId)) {
      user.learnedWords.push(wordId);
      user.coins += COIN_PER_WORD;
      statOf(user, today()).wordsLearned += 1;
      statOf(user, today()).coinsEarned += COIN_PER_WORD;
    }
    if (!user.todayLearnedWords.includes(wordId)) user.todayLearnedWords.push(wordId);
    user.wrongWords = user.wrongWords.filter((id) => id !== wordId);
  });
}

/** 说"认识"：先进入待验证队列，不直接给金币（答题证明后才算掌握） */
export function queueForProof(wordId: number) {
  updateUser((user) => {
    user.proofQueue = user.proofQueue || [];
    if (!user.proofQueue.includes(wordId) && !user.learnedWords.includes(wordId)) {
      user.proofQueue.push(wordId);
    }
  });
}

/** 验证通过：真正掌握并发金币 */
export function verifyProof(wordId: number, coins: number) {
  updateUser((user) => {
    user.proofQueue = (user.proofQueue || []).filter((id) => id !== wordId);
    if (!user.learnedWords.includes(wordId)) {
      user.learnedWords.push(wordId);
      user.coins += coins;
      statOf(user, today()).wordsLearned += 1;
      statOf(user, today()).coinsEarned += coins;
    }
    if (!user.todayLearnedWords.includes(wordId)) user.todayLearnedWords.push(wordId);
    user.wrongWords = user.wrongWords.filter((id) => id !== wordId);
  });
}

/** 不认识该词：收入错题本 */
export function markWrong(wordId: number) {
  updateUser((user) => {
    if (!user.wrongWords.includes(wordId)) user.wrongWords.unshift(wordId);
  });
}

export function removeWrong(wordId: number) {
  updateUser((user) => {
    user.wrongWords = user.wrongWords.filter((id) => id !== wordId);
  });
}

export function addCoins(amount: number) {
  updateUser((user) => {
    user.coins += amount;
    statOf(user, today()).coinsEarned += amount;
  });
}

/** 记录一轮刷题结果（本地 + 服务端 quiz_records） */
export function recordQuizResult(result: { correct: number; total: number; coinsEarned: number; mode: string }) {
  updateUser((user) => {
    const stat = statOf(user, today());
    stat.quizCorrect += result.correct;
    stat.quizTotal += result.total;
    stat.coinsEarned += result.coinsEarned;
    user.coins += result.coinsEarned;
  });
  if (api.getToken()) {
    api.postQuiz(result).catch(() => {
      /* 失败不打断学习流程，下一次 PUT /me 仍会带上统计数据 */
    });
  }
}

export function setSelectedBank(bankId: string) {
  updateUser((user) => {
    user.selectedBank = bankId;
  });
  try {
    Taro.setStorageSync('ayden_selected_bank', bankId);
  } catch {
    /* 忽略 */
  }
}

export function getSelectedBank(): string {
  try {
    return (Taro.getStorageSync('ayden_selected_bank') as string) || '';
  } catch {
    return '';
  }
}

/* ── 与后端同步 ──────────────────────────────────────── */

let syncTimer: ReturnType<typeof setTimeout> | null = null;

function scheduleSync() {
  if (!api.getToken()) return;
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    syncTimer = null;
    void flushSync();
  }, 1200);
}

/** 立即把本地用户数据全量推给后端（服务端做差量写入） */
export async function flushSync(): Promise<void> {
  const user = state.user;
  if (!user || !api.getToken()) return;
  setState({ syncing: true });
  try {
    await api.putMe(user);
    setState({ lastError: '' });
  } catch (err) {
    setState({ lastError: (err as Error)?.message || '同步失败' });
  } finally {
    setState({ syncing: false });
  }
}

/* ── 登录 ────────────────────────────────────────────── */

/** 把登录前本地积累的进度合并进账号数据，避免“登录后进度清零” */
function mergeProgress(remote: User): User {
  const local = state.user;
  if (!local || !local.id.startsWith('local_')) return remote;
  const learned = Array.from(new Set([...remote.learnedWords, ...local.learnedWords]));
  const wrong = Array.from(new Set([...remote.wrongWords, ...local.wrongWords]));
  return {
    ...remote,
    learnedWords: learned,
    wrongWords: wrong,
    coins: Math.max(remote.coins, local.coins),
    todayLearnedWords: Array.from(new Set([...remote.todayLearnedWords, ...local.todayLearnedWords])),
  };
}

async function applyAuth(auth: api.AuthResult) {
  api.setToken(auth.token);
  const merged = mergeProgress(auth.user);
  setState({ user: merged, lastError: '' });
  persistLocal(merged);
  await flushSync();
}

export async function loginWithPassword(username: string, password: string) {
  const auth = await api.login(username, password);
  await applyAuth(auth);
  return auth.user;
}

export async function registerWithPassword(username: string, password: string) {
  const auth = await api.register(username, password);
  await applyAuth(auth);
  return auth.user;
}

/**
 * 微信一键登录：wx.login 拿 code → 服务端 code2session 换 openid → 自动建号
 * 静默模式下（silent = true）失败不提示，用于冷启动自动恢复登录态。
 */
export async function wxLogin(options: { silent?: boolean; nickname?: string } = {}) {
  try {
    const loginRes = await Taro.login({ timeout: 8000 });
    if (!loginRes.code) throw new Error('未获取到微信登录凭证 code');
    const auth = await api.wxLogin(loginRes.code, options.nickname || '同学');
    await applyAuth(auth);
    return { ok: true as const, message: '微信登录成功' };
  } catch (err) {
    const message = (err as Error)?.message || '微信登录失败';
    if (!options.silent) {
      Taro.showToast({ title: message.slice(0, 20), icon: 'none' });
    }
    return { ok: false as const, message };
  }
}

export function logout() {
  api.setToken('');
  setState({ user: null });
  persistLocal(null);
  try {
    Taro.removeStorageSync(USER_KEY);
  } catch {
    /* 忽略 */
  }
}

/* ── 题库缓存 ────────────────────────────────────────── */

export async function loadMeta(force = false): Promise<LibraryMeta | null> {
  if (state.meta && !force) return state.meta;
  try {
    const meta = await api.getMeta();
    setState({ meta });
    try {
      Taro.setStorageSync(META_KEY, meta);
    } catch {
      /* 忽略 */
    }
    return meta;
  } catch {
    try {
      const cached = Taro.getStorageSync(META_KEY) as LibraryMeta | '';
      if (cached && typeof cached === 'object') {
        setState({ meta: cached });
        return cached;
      }
    } catch {
      /* 忽略 */
    }
    return null;
  }
}

export async function loadBankIds(force = false): Promise<Record<string, number[]> | null> {
  if (state.bankIds && !force) return state.bankIds;
  try {
    const { ids } = await api.getBankIds();
    setState({ bankIds: ids });
    try {
      Taro.setStorageSync(BANK_IDS_KEY, ids);
    } catch {
      /* 忽略 */
    }
    return ids;
  } catch {
    try {
      const cached = Taro.getStorageSync(BANK_IDS_KEY) as Record<string, number[]> | '';
      if (cached && typeof cached === 'object') {
        setState({ bankIds: cached });
        return cached;
      }
    } catch {
      /* 忽略 */
    }
    return null;
  }
}

/* ── 冷启动 ──────────────────────────────────────────── */

let booting = false;

export async function bootstrap(): Promise<void> {
  if (booting || state.ready) return;
  booting = true;
  try {
    let cachedUser: User | null = null;
    try {
      const raw = Taro.getStorageSync(USER_KEY) as User | '';
      if (raw && typeof raw === 'object' && raw.id) cachedUser = raw;
    } catch {
      /* 忽略 */
    }
    if (cachedUser) setState({ user: cachedUser });

    const token = api.getToken();
    if (token) {
      try {
        const { user } = await api.getMe();
        setState({ user });
        persistLocal(user);
      } catch {
        // token 失效：清掉登录态，回落到本地进度
        api.setToken('');
      }
    } else if (!cachedUser) {
      // 首次启动且没有本地数据：尝试微信静默登录
      await wxLogin({ silent: true });
    }
  } finally {
    booting = false;
    setState({ ready: true });
  }

  void loadMeta();
  void loadBankIds();
}

export { USE_WECHAT_SI };
