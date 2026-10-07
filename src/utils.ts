import { User, DailyStat } from './types';

const USERS_KEY = 'sat_users';
const CURRENT_USER_KEY = 'sat_current_user';

export function getUsers(): User[] {
  const data = localStorage.getItem(USERS_KEY);
  return data ? JSON.parse(data) : [];
}

export function saveUsers(users: User[]) {
  localStorage.setItem(USERS_KEY, JSON.stringify(users));
}

export function getCurrentUser(): User | null {
  const data = localStorage.getItem(CURRENT_USER_KEY);
  return data ? JSON.parse(data) : null;
}

export function saveCurrentUser(user: User) {
  const users = getUsers();
  const idx = users.findIndex(u => u.id === user.id);
  if (idx >= 0) users[idx] = user;
  else users.push(user);
  saveUsers(users);
  localStorage.setItem(CURRENT_USER_KEY, JSON.stringify(user));
}

export function logout() {
  localStorage.removeItem(CURRENT_USER_KEY);
}

export function register(username: string, password: string): { success: boolean; message: string } {
  const name = username.trim();
  const pwd = password.trim();
  const users = getUsers();
  if (users.find(u => u.username === name)) {
    return { success: false, message: '用户名已存在' };
  }
  const newUser: User = {
    id: Date.now().toString(),
    username: name,
    password: pwd,
    coins: 100,
    learnedWords: [],
    wrongWords: [],
    dailyStats: [],
    dailyGoal: 20,
    dailyTimeGoal: 0,
    todayLearnedWords: [],
    todayStudyMinutes: 0,
    pet: null,
    createdAt: new Date().toISOString(),
  };
  saveUsers([...users, newUser]);
  localStorage.setItem(CURRENT_USER_KEY, JSON.stringify(newUser));
  return { success: true, message: '注册成功，已自动登录' };
}

export function login(username: string, password: string): { success: boolean; message: string } {
  const name = username.trim();
  const pwd = password.trim();
  const users = getUsers();
  const user = users.find(u => u.username === name);
  if (!user) {
    return { success: false, message: '当前浏览器未找到该账号。账号保存在浏览器本地：换浏览器/换窗口打开时需重新注册，或回到原来那个浏览器登录' };
  }
  if (user.password !== pwd) return { success: false, message: '密码错误' };
  localStorage.setItem(CURRENT_USER_KEY, JSON.stringify(user));
  return { success: true, message: '登录成功' };
}

export function getToday(): string {
  return new Date().toISOString().split('T')[0];
}

export function updateDailyStat(user: User, updates: Partial<DailyStat>) {
  const today = getToday();
  const idx = user.dailyStats.findIndex(s => s.date === today);
  if (idx >= 0) {
    user.dailyStats[idx] = { ...user.dailyStats[idx], ...updates };
  } else {
    user.dailyStats.push({
      date: today,
      wordsLearned: 0,
      quizCorrect: 0,
      quizTotal: 0,
      coinsEarned: 0,
      ...updates,
    });
  }
  saveCurrentUser(user);
}

export function addCoins(user: User, amount: number) {
  user.coins += amount;
  const today = getToday();
  const stat = user.dailyStats.find(s => s.date === today);
  if (stat) stat.coinsEarned += amount;
  saveCurrentUser(user);
}
