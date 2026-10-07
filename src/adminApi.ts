/**
 * 管理端接口层：与页面上普通用户的登录态完全隔离。
 * 管理员用账号密码登录后单独保存 token（ayden_admin_token），不影响当前已登录的本地账号。
 */
const API_BASE = (
  (import.meta.env?.VITE_API_BASE as string | undefined) || 'http://127.0.0.1:3001/api'
).replace(/\/$/, '');

const TOKEN_KEY = 'ayden_admin_token';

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

/** 管理员登录：成功后返回 token 与账号信息 */
export async function adminLogin(username: string, password: string): Promise<{ token: string; profile: AdminProfile }> {
  const data = await request<{ token: string; user: { id: string; username: string; nickname: string; role: string } }>(
    '/auth/login',
    { method: 'POST', body: { username, password } },
  );
  if (data.user?.role !== 'admin') {
    throw new Error('该账号不是管理员账号');
  }
  setAdminToken(data.token);
  return {
    token: data.token,
    profile: { id: Number(data.user.id), username: data.user.username, nickname: data.user.nickname, role: data.user.role },
  };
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
