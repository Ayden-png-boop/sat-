import Taro from '@tarojs/taro';
import type { LibraryMeta, PastPaper, User, Word } from './types';

/**
 * 后端接口地址。
 * - 开发调试：本地 Express（已在 server/ 中启动），需在微信开发者工具
 *   「详情 → 本地设置」勾选“不校验合法域名、web-view…”，否则 http 请求会被拦截。
 * - 正式发布：必须换成已备案的 https 域名，并在「公众平台 → 开发管理 → 服务器域名」
 *   把它加入 request 合法域名（小程序只允许 https）。
 */
export const API_BASE = 'http://127.0.0.1:3001/api';

const TOKEN_KEY = 'ayden_token';

export function getToken(): string {
  try {
    return (Taro.getStorageSync(TOKEN_KEY) as string) || '';
  } catch {
    return '';
  }
}

export function setToken(token: string) {
  try {
    if (token) Taro.setStorageSync(TOKEN_KEY, token);
    else Taro.removeStorageSync(TOKEN_KEY);
  } catch {
    /* 存储失败不影响使用 */
  }
}

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  data?: Record<string, unknown> | undefined;
  /** 是否携带登录态，默认携带 */
  auth?: boolean;
  /** 指定 token（管理端接口用）：传了就优先用它，401 时清的也是管理端 token */
  token?: string;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const header: Record<string, string> = { 'Content-Type': 'application/json' };
  const useOverride = options.token !== undefined;
  const token = useOverride ? options.token! : options.auth === false ? '' : getToken();
  if (token) header.Authorization = `Bearer ${token}`;

  const res = await Taro.request({
    url: `${API_BASE}${path}`,
    method: options.method || 'GET',
    data: options.data,
    header,
    timeout: 15000,
  });

  const status = res.statusCode;
  if (status >= 200 && status < 300) return res.data as T;

  if (status === 401) {
    if (useOverride) setAdminToken('');
    else setToken('');
  }
  const body = res.data as { error?: string; message?: string } | undefined;
  const message = body?.error || body?.message || `请求失败（${status}）`;
  throw new ApiError(status, message);
}

/* ── 登录 / 用户 ─────────────────────────────────────── */

export interface AuthResult {
  token: string;
  user: User;
}

export function register(username: string, password: string) {
  return request<AuthResult>('/auth/register', { method: 'POST', data: { username, password }, auth: false });
}

export function login(username: string, password: string) {
  return request<AuthResult>('/auth/login', { method: 'POST', data: { username, password }, auth: false });
}

export function wxLogin(code: string, nickname?: string) {
  return request<AuthResult>('/auth/wx-login', { method: 'POST', data: { code, nickname }, auth: false });
}

export function getMe() {
  return request<{ user: User }>('/me');
}

export function putMe(user: User) {
  return request<{ user: User }>('/me', { method: 'PUT', data: user as unknown as Record<string, unknown> });
}

export function postQuiz(payload: { mode: string; correct: number; total: number; coinsEarned: number }) {
  return request<{ ok: boolean }>('/me/quiz', { method: 'POST', data: payload });
}

/* ── 题库 ────────────────────────────────────────────── */

export function getMeta() {
  return request<LibraryMeta>('/library/meta', { auth: false });
}

export function getWords(params: { bank?: string; page?: number; pageSize?: number; ids?: number[] }) {
  const query: string[] = [];
  if (params.bank) query.push(`bank=${encodeURIComponent(params.bank)}`);
  if (params.page) query.push(`page=${params.page}`);
  if (params.pageSize) query.push(`pageSize=${params.pageSize}`);
  if (params.ids && params.ids.length) query.push(`ids=${params.ids.join(',')}`);
  return request<{ total: number; page: number; pageSize: number; words: Word[] }>(
    `/library/words?${query.join('&')}`,
  );
}

export function getPapers(params: { year?: number; wordId?: number; limit?: number; random?: boolean }) {
  const query: string[] = [];
  if (params.year) query.push(`year=${params.year}`);
  if (params.wordId) query.push(`wordId=${params.wordId}`);
  if (params.limit) query.push(`limit=${params.limit}`);
  if (params.random) query.push('random=1');
  return request<{ papers: PastPaper[] }>(`/library/papers?${query.join('&')}`, { auth: false });
}

/** 各题库的单词 id 列表（用于计算每个题库的学习进度，只需拉取一次） */
export function getBankIds() {
  return request<{ ids: Record<string, number[]> }>('/library/bank-ids', { auth: false });
}

/* ── 管理端（token 与普通用户登录态相互独立，互不覆盖） ── */

const ADMIN_TOKEN_KEY = 'ayden_admin_token';

export function getAdminToken(): string {
  try {
    return (Taro.getStorageSync(ADMIN_TOKEN_KEY) as string) || '';
  } catch {
    return '';
  }
}

export function setAdminToken(token: string) {
  try {
    if (token) Taro.setStorageSync(ADMIN_TOKEN_KEY, token);
    else Taro.removeStorageSync(ADMIN_TOKEN_KEY);
  } catch {
    /* 存储失败不影响使用 */
  }
}

export function hasAdminToken(): boolean {
  return !!getAdminToken();
}

export interface AdminUserRow {
  id: number;
  username: string;
  nickname: string;
  role: string;
  fromWechat: boolean;
  coins: number;
  createdAt: string;
  lastLoginAt: string;
  loginCount: number;
  learnedWords: number;
  wrongWords: number;
  wordsLearned: number;
  quizTotal: number;
  quizCorrect: number;
  accuracy: number;
  coinsEarned: number;
}

export interface AdminOverview {
  users: {
    total: number;
    admins: number;
    newToday: number;
    new7d: number;
    loginToday: number;
    login7d: number;
    activeToday: number;
    active7d: number;
  };
  study: {
    learnedWordRows: number;
    wrongWordRows: number;
    wordsLearned: number;
    quizTotal: number;
    quizCorrect: number;
    accuracy: number;
    coinsEarned: number;
    coinsBalance: number;
    pets: number;
  };
  today: { wordsLearned: number; quizTotal: number; quizCorrect: number; coinsEarned: number };
}

export interface TrendPoint {
  date: string;
  newUsers: number;
  logins: number;
  activeUsers: number;
  wordsLearned: number;
  quizTotal: number;
  quizCorrect: number;
}

export interface AdminDailyStat {
  date: string;
  wordsLearned: number;
  quizCorrect: number;
  quizTotal: number;
  coinsEarned: number;
}

export interface AdminUserDetail {
  user: AdminUserRow & {
    dailyGoal: number;
    dailyTimeGoal: number;
    todayStudyMinutes: number;
    lastStudyDate: string;
    selectedBank: string;
    openidMasked: string;
    hasUnionid: boolean;
  };
  dailyStats: AdminDailyStat[];
  recentQuiz: { id: number; mode: string; correct: number; total: number; coinsEarned: number; createdAt: string }[];
  pet: { type: string; name: string; level: number; exp: number; status: string } | null;
}

/** 管理员登录：账号密码换取 token（与微信登录态互不影响） */
export async function adminLogin(username: string, password: string): Promise<AuthResult> {
  const data = await request<AuthResult>('/auth/login', {
    method: 'POST',
    data: { username, password },
    auth: false,
  });
  if (data.user?.role !== 'admin') throw new ApiError(403, '该账号不是管理员账号');
  setAdminToken(data.token);
  return data;
}

/** 数据看板总览 */
export function getAdminOverview() {
  return request<AdminOverview>('/admin/overview', { token: getAdminToken() });
}

/** 用户列表（支持搜索 / 排序 / 分页） */
export function getAdminUsers(params: { q?: string; page?: number; pageSize?: number; sort?: string } = {}) {
  const query: string[] = [];
  if (params.q) query.push(`q=${encodeURIComponent(params.q)}`);
  if (params.sort) query.push(`sort=${params.sort}`);
  query.push(`page=${params.page || 1}`);
  query.push(`pageSize=${params.pageSize || 20}`);
  return request<{ total: number; page: number; pageSize: number; users: AdminUserRow[] }>(
    `/admin/users?${query.join('&')}`,
    { token: getAdminToken() },
  );
}

/** 单个用户详情 */
export function getAdminUser(id: number) {
  return request<AdminUserDetail>(`/admin/users/${id}`, { token: getAdminToken() });
}

/** 学习趋势（逐日） */
export function getAdminTrend(days: number) {
  return request<{ days: number; trend: TrendPoint[] }>(`/admin/trend?days=${days}`, { token: getAdminToken() });
}
