/**
 * 管理端接口层：与页面上普通用户的登录态完全隔离。
 * 管理员用账号密码登录后单独保存 token（ayden_admin_token），不影响当前已登录的本地账号。
 */
const API_BASE = (
  (import.meta.env?.VITE_API_BASE as string | undefined) ||
  (import.meta.env?.DEV ? 'http://127.0.0.1:3001/api' : 'https://redspiderbc.cn/Ayden-SAT/api')
).replace(/\/$/, '');

const TOKEN_KEY = 'ayden_admin_token';
/** 学员 token：与普通本地账号隔离，仅用于 /me 同步与排行榜"我的排名" */
const USER_TOKEN_KEY = 'ayden_user_token';

export function getUserToken(): string {
  return localStorage.getItem(USER_TOKEN_KEY) || '';
}

export function setUserToken(token: string) {
  if (token) localStorage.setItem(USER_TOKEN_KEY, token);
  else localStorage.removeItem(USER_TOKEN_KEY);
}

export function hasUserToken(): boolean {
  return !!getUserToken();
}

export interface AdminProfile {
  id: number;
  username: string;
  nickname: string;
  role: string;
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

/** 管理员登录态失效（401）：页面据此退回登录界面 */
export class AdminAuthError extends Error {}

export function getAdminToken(): string {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function setAdminToken(token: string) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export function hasAdminToken(): boolean {
  return !!getAdminToken();
}

async function request<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method: options.method || 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...(getAdminToken() ? { Authorization: `Bearer ${getAdminToken()}` } : {}),
      },
      ...(options.body ? { body: JSON.stringify(options.body) } : {}),
    });
  } catch {
    throw new Error('无法连接后端服务，请确认 server 与 MySQL 已启动');
  }

  const text = await res.text();
  let payload: any = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = null;
  }

  if (res.status === 401) {
    setAdminToken('');
    throw new AdminAuthError(payload?.message || '管理员登录已失效，请重新登录');
  }
  if (!res.ok) throw new Error(payload?.message || payload?.error || `请求失败（${res.status}）`);
  return payload as T;
}

export class AccountMissingError extends Error {
  constructor() {
    super('账号不存在');
  }
}

export class ServerOfflineError extends Error {
  constructor() {
    super('无法连接后端服务');
  }
}

export interface ServerLoginUser {
  id: string;
  username: string;
  nickname: string;
  role: string;
  coins?: number;
  learnedWords?: number[];
  wrongWords?: number[];
  dailyStats?: AdminDailyStat[];
  dailyGoal?: number;
  dailyTimeGoal?: number;
  todayLearnedWords?: number[];
  todayStudyMinutes?: number;
  lastStudyDate?: string;
  pet?: unknown;
  createdAt?: string;
  wordMemory?: Record<string, any>;
  reviewLimit?: number;
  examDate?: string;
  targetScore?: number;
  customWords?: any[];
  scoreHistory?: any[];
  streakRewards?: number[];
  teachBack?: Record<string, any>;
  errorTags?: Record<string, any>;
  storyHistory?: any[];
  customQuestions?: any[];
  hunts?: any[];
  dailyPass?: any[];
  proofQueue?: number[];
  matchProgress?: any;
  defenseBest?: any;
}

/** 服务端注册（best-effort）：成功返回 token + 完整用户；后端不可用/用户名冲突时抛错由调用方降级 */
export async function registerWithServer(username: string, password: string): Promise<{ token: string; user: ServerLoginUser }> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
  } catch {
    throw new ServerOfflineError();
  }
  const text = await res.text();
  let payload: { message?: string; error?: string; token?: string; user?: ServerLoginUser } | null = null;
  try { payload = text ? JSON.parse(text) : null; } catch { payload = null; }
  if (!res.ok || !payload?.token || !payload.user) {
    if (res.status === 409) throw new Error('用户名已存在');
    throw new Error(payload?.message || payload?.error || `注册失败（${res.status}）`);
  }
  setAdminToken('');
  setUserToken(payload.token); // 学员 token 用于 /me 同步与"我的排名"
  return { token: payload.token, user: payload.user };
}

/** 统一登录：管理员会记下后台 token，学员不会占用管理员登录态 */
export async function loginWithServer(username: string, password: string): Promise<{ token: string; user: ServerLoginUser }> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
  } catch {
    throw new ServerOfflineError();
  }
  const text = await res.text();
  let payload: { message?: string; error?: string; token?: string; user?: ServerLoginUser } | null = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = null;
  }
  if (res.status === 404) throw new AccountMissingError();
  if (res.status === 401) throw new Error(payload?.message || '密码错误');
  if (!res.ok || !payload?.token || !payload.user) {
    throw new Error(payload?.message || payload?.error || `登录失败（${res.status}）`);
  }
  if (payload.user.role === 'admin') {
    setAdminToken(payload.token);
    setUserToken('');
  } else {
    setAdminToken('');
    setUserToken(payload.token);
  }
  return { token: payload.token, user: payload.user };
}

export function fetchOverview() {
  return request<AdminOverview>('/admin/overview');
}

export function fetchUsers(params: { q?: string; sort?: string; page?: number; pageSize?: number } = {}) {
  const query = new URLSearchParams();
  if (params.q) query.set('q', params.q);
  if (params.sort) query.set('sort', params.sort);
  query.set('page', String(params.page || 1));
  query.set('pageSize', String(params.pageSize || 20));
  return request<{ total: number; page: number; pageSize: number; users: AdminUserRow[] }>(`/admin/users?${query}`);
}

export function fetchUserDetail(id: number) {
  return request<AdminUserDetail>(`/admin/users/${id}`);
}

export function fetchTrend(days: number) {
  return request<{ days: number; trend: TrendPoint[] }>(`/admin/trend?days=${days}`);
}

/** ===== 后台 AI 配置（管理员） ===== */

export interface AIConfigInfo {
  provider: string;
  endpoint: string;
  model: string;
  keyMasked: string;
  hasKey: boolean;
  enabled: boolean;
  updatedAt: string;
}

export function fetchAIConfig() {
  return request<AIConfigInfo>('/ai/config');
}

export function saveAIConfig(payload: { endpoint: string; model: string; key?: string; enabled: boolean }) {
  return request<AIConfigInfo>('/ai/config', { method: 'PUT', body: payload });
}

export function testAIConfig() {
  return request<{ ok: boolean; reply: string }>('/ai/test', { method: 'POST' });
}

/** ===== 排行榜（学员接口） ===== */

export interface LeaderboardEntry {
  rank: number;
  displayName: string;
  petType: string;
  value: string;
  detail: string;
}

export interface LeaderboardResponse {
  type: string;
  period: string;
  updatedAt: string;
  totalUsers: number;
  mine: { rank: number; value: string; detail: string; qualified: boolean; hint: string } | null;
  list: LeaderboardEntry[];
}

/** 拉取榜单；带学员 token 时可返回"我的排名"。失败抛错由页面降级处理。 */
export async function fetchLeaderboard(type: string, period: string, limit = 50): Promise<LeaderboardResponse> {
  const query = new URLSearchParams({ type, period, limit: String(limit) });
  const token = getUserToken();
  let res: Response;
  try {
    res = await fetch(`${API_BASE}/leaderboard?${query}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
  } catch {
    throw new ServerOfflineError();
  }
  const text = await res.text();
  let payload: any = null;
  try { payload = text ? JSON.parse(text) : null; } catch { payload = null; }
  if (!res.ok) throw new Error(payload?.message || `排行榜加载失败（${res.status}）`);
  return payload as LeaderboardResponse;
}

/** 把本地进度 best-effort 同步到服务端（供榜单统计），失败静默 */
export async function syncUserForLeaderboard(user: Record<string, unknown>): Promise<boolean> {
  const token = getUserToken();
  if (!token) return false;
  try {
    const res = await fetch(`${API_BASE}/me`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(user),
    });
    return res.ok;
  } catch {
    return false;
  }
}
