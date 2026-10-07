import { useCallback, useEffect, useState } from 'react';
import { Page } from '../types';
import * as api from '../adminApi';
import {
  AdminAuthError,
  type AdminOverview,
  type AdminUserDetail,
  type AdminUserRow,
  type TrendPoint,
} from '../adminApi';

interface Props {
  onNavigate: (page: Page) => void;
}

/* ── 格式化工具 ──────────────────────────────────────── */

/** 后端返回 'YYYY-MM-DD HH:MM:SS'，直接裁剪到分钟 */
function fmtDateTime(v: string): string {
  return v ? v.replace('T', ' ').slice(0, 16) : '—';
}

/** 趋势图 X 轴只显示 MM-DD */
function fmtDay(v: string): string {
  return v ? v.slice(5) : '';
}

function fmtNumber(v: number): string {
  return v >= 10000 ? `${(v / 10000).toFixed(1)}万` : String(v);
}

/* ── 管理员登录 ─────────────────────────────────────── */

function AdminLogin({ onSuccess, onBack }: { onSuccess: () => void; onBack: () => void }) {
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setError('');
    try {
      await api.adminLogin(username.trim(), password);
      onSuccess();
    } catch (err) {
      setError((err as Error).message || '登录失败');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-sm mx-auto animate-fade-in">
      <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg p-6">
        <div className="text-center mb-5">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-white text-2xl flex items-center justify-center mx-auto">
            👑
          </div>
          <h2 className="text-lg font-bold text-gray-700 dark:text-gray-100 mt-3">管理员控制台</h2>
          <p className="text-xs text-gray-400 mt-1">仅限管理员账号访问，查看用户与学习数据</p>
        </div>

        <form onSubmit={submit} className="space-y-3">
          <div>
            <label className="text-xs text-gray-500 dark:text-gray-400">管理员账号</label>
            <input
              value={username}
              onChange={e => setUsername(e.target.value)}
              autoComplete="username"
              className="w-full mt-1 px-3 py-2.5 rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-100 text-sm focus:outline-none focus:border-primary-400"
              placeholder="admin"
            />
          </div>
          <div>
            <label className="text-xs text-gray-500 dark:text-gray-400">密码</label>
            <input
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              autoComplete="current-password"
              className="w-full mt-1 px-3 py-2.5 rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-100 text-sm focus:outline-none focus:border-primary-400"
              placeholder="请输入管理员密码"
            />
          </div>

          {error && <div className="text-xs text-red-500 bg-red-50 dark:bg-red-900/20 rounded-lg px-3 py-2">{error}</div>}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 bg-gradient-to-r from-amber-500 to-orange-500 text-white rounded-xl font-medium disabled:opacity-60"
          >
            {loading ? '登录中…' : '进入控制台'}
          </button>
          <button type="button" onClick={onBack} className="w-full py-2.5 text-sm text-gray-400">
            返回我的主页
          </button>
        </form>
      </div>

      <p className="text-[11px] text-gray-400 text-center mt-3 leading-relaxed">
        默认管理员：admin / admin111
        <br />
        密码可通过后端环境变量 ADMIN_PASSWORD 修改后重建账号
      </p>
    </div>
  );
}

/* ── 图表与卡片 ─────────────────────────────────────── */

/** 纯 CSS 柱状图：避免 SVG 在窄屏被拉伸变形，柱顶数字用 title 悬浮提示 */
function BarChart({
  items,
  color,
  unit,
}: {
  items: { label: string; value: number }[];
  color: string;
  unit: string;
}) {
  const max = Math.max(1, ...items.map(i => i.value));
  return (
    <div>
      <div className="flex items-end gap-[2px] h-28">
        {items.map((item, index) => (
          <div
            key={index}
            className="flex-1 h-full flex items-end"
            title={`${item.label}：${item.value}${unit}`}
          >
            <div
              className={`w-full rounded-t ${color}`}
              style={{ height: `${item.value > 0 ? Math.max((item.value / max) * 100, 4) : 0}%` }}
            />
          </div>
        ))}
      </div>
      <div className="flex justify-between text-[10px] text-gray-400 mt-1.5">
        <span>{fmtDay(items[0]?.label || '')}</span>
        {items.length > 2 && <span>{fmtDay(items[Math.floor(items.length / 2)]?.label || '')}</span>}
        <span>{fmtDay(items[items.length - 1]?.label || '')}</span>
      </div>
    </div>
  );
}

function StatCard({ icon, label, value, sub }: { icon: string; label: string; value: string; sub?: string }) {
  return (
    <div className="bg-white dark:bg-gray-800 rounded-xl p-3.5 shadow-sm">
      <div className="text-[11px] text-gray-400 flex items-center gap-1">
        <span>{icon}</span>
        {label}
      </div>
      <div className="text-xl font-bold text-gray-700 dark:text-gray-100 mt-1">{value}</div>
      {sub && <div className="text-[10px] text-gray-400 mt-0.5 truncate">{sub}</div>}
    </div>
  );
}

/** 单个用户详情（模态） */
function UserDetailModal({ detail, onClose }: { detail: AdminUserDetail; onClose: () => void }) {
  const { user, dailyStats, recentQuiz, pet } = detail;
  return (
    <div className="fixed inset-0 z-[60] bg-black/40 flex items-end sm:items-center justify-center p-0 sm:p-4" onClick={onClose}>
      <div
        className="bg-white dark:bg-gray-800 w-full sm:max-w-2xl max-h-[85vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl p-5"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-full bg-primary-500 text-white flex items-center justify-center font-bold">
              {(user.username || user.nickname || '?')[0].toUpperCase()}
            </div>
            <div>
              <div className="font-bold text-gray-700 dark:text-gray-100 flex items-center gap-2">
                {user.username || user.nickname}
                {user.role === 'admin' && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-600">管理员</span>
                )}
                {user.fromWechat && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-green-100 text-green-600">微信</span>
                )}
              </div>
              <div className="text-[11px] text-gray-400 mt-0.5">
                ID {user.id} · 注册于 {fmtDateTime(user.createdAt)}
              </div>
            </div>
          </div>
          <button onClick={onClose} className="text-gray-400 text-sm px-2 py-1">
            关闭
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-4">
          {[
            { label: '已学单词', value: String(user.learnedWords) },
            { label: '错题数量', value: String(user.wrongWords) },
            { label: '刷题正确率', value: `${user.accuracy}%` },
            { label: '累计刷题', value: `${user.quizCorrect}/${user.quizTotal}` },
            { label: '当前金币', value: String(user.coins) },
            { label: '累计获得', value: String(user.coinsEarned) },
            { label: '登录次数', value: String(user.loginCount) },
            { label: '最后登录', value: fmtDateTime(user.lastLoginAt) },
          ].map(item => (
            <div key={item.label} className="bg-gray-50 dark:bg-gray-900/60 rounded-lg p-2.5 text-center">
              <div className="text-sm font-bold text-gray-700 dark:text-gray-100">{item.value}</div>
              <div className="text-[10px] text-gray-400 mt-0.5">{item.label}</div>
            </div>
          ))}
        </div>

        <div className="mt-4 text-[11px] text-gray-400 space-y-1">
          <div>每日目标：{user.dailyGoal} 词 · {user.dailyTimeGoal || '未设置'} 分钟</div>
          <div>最后学习日期：{user.lastStudyDate || '—'} · 今日已学 {user.todayStudyMinutes} 分钟</div>
          {user.openidMasked && <div>微信 openid：{user.openidMasked}</div>}
          {pet && <div>宠物：{pet.name}（Lv.{pet.level} · {pet.status}）</div>}
        </div>

        {dailyStats.length > 0 && (
          <div className="mt-5">
            <h4 className="text-sm font-semibold text-gray-600 dark:text-gray-300 mb-2">近 30 天学习记录</h4>
            <div className="max-h-52 overflow-y-auto rounded-lg border border-gray-100 dark:border-gray-700">
              <table className="w-full text-xs">
                <thead className="bg-gray-50 dark:bg-gray-900/60 text-gray-400 sticky top-0">
                  <tr>
                    <th className="text-left px-3 py-2 font-medium">日期</th>
                    <th className="text-right px-3 py-2 font-medium">学词</th>
                    <th className="text-right px-3 py-2 font-medium">刷题</th>
                    <th className="text-right px-3 py-2 font-medium">金币</th>
                  </tr>
                </thead>
                <tbody>
                  {dailyStats.map(s => (
                    <tr key={s.date} className="border-t border-gray-50 dark:border-gray-700/60">
                      <td className="px-3 py-1.5 text-gray-500">{s.date}</td>
                      <td className="px-3 py-1.5 text-right text-gray-600 dark:text-gray-300">{s.wordsLearned}</td>
                      <td className="px-3 py-1.5 text-right text-gray-600 dark:text-gray-300">
                        {s.quizCorrect}/{s.quizTotal}
                      </td>
                      <td className="px-3 py-1.5 text-right text-yellow-500">+{s.coinsEarned}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {recentQuiz.length > 0 && (
          <div className="mt-4">
            <h4 className="text-sm font-semibold text-gray-600 dark:text-gray-300 mb-2">最近刷题</h4>
            <div className="space-y-1.5">
              {recentQuiz.map(r => (
                <div
                  key={r.id}
                  className="flex items-center justify-between text-xs bg-gray-50 dark:bg-gray-900/60 rounded-lg px-3 py-2"
                >
                  <span className="text-gray-400">{fmtDateTime(r.createdAt)}</span>
                  <span className="text-gray-500">{r.mode}</span>
                  <span className={r.correct / Math.max(r.total, 1) >= 0.6 ? 'text-green-500' : 'text-red-400'}>
                    {r.correct}/{r.total}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ── 数据看板 ───────────────────────────────────────── */

function Dashboard({ onLogout, onBack }: { onLogout: () => void; onBack: () => void }) {
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [trend, setTrend] = useState<TrendPoint[]>([]);
  const [days, setDays] = useState(7);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [keyword, setKeyword] = useState('');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState('lastLogin');
  const [detail, setDetail] = useState<AdminUserDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const pageSize = 20;

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [ov, tr, list] = await Promise.all([
        api.fetchOverview(),
        api.fetchTrend(days),
        api.fetchUsers({ q: query, sort, page, pageSize }),
      ]);
      setOverview(ov);
      setTrend(tr.trend);
      setUsers(list.users);
      setTotal(list.total);
    } catch (err) {
      if (err instanceof AdminAuthError) {
        onLogout();
        return;
      }
      setError((err as Error).message || '数据加载失败');
    } finally {
      setLoading(false);
    }
  }, [days, query, sort, page, onLogout]);

  useEffect(() => {
    void load();
  }, [load]);

  const openDetail = async (id: number) => {
    try {
      setDetail(await api.fetchUserDetail(id));
    } catch (err) {
      setError((err as Error).message || '详情加载失败');
    }
  };

  const submitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    setQuery(keyword.trim());
  };

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="space-y-5 animate-fade-in">
      {/* 顶部操作条 */}
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h2 className="text-lg font-bold text-gray-700 dark:text-gray-100 flex items-center gap-2">
            <span>👑</span> 管理员控制台
          </h2>
          <p className="text-[11px] text-gray-400 mt-0.5">数据实时来自后端数据库</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => void load()}
            disabled={loading}
            className="px-3 py-2 text-xs rounded-lg border border-gray-200 dark:border-gray-600 text-gray-500 dark:text-gray-300 disabled:opacity-50"
          >
            {loading ? '加载中…' : '刷新数据'}
          </button>
          <button
            onClick={onBack}
            className="px-3 py-2 text-xs rounded-lg border border-gray-200 dark:border-gray-600 text-gray-500 dark:text-gray-300"
          >
            我的主页
          </button>
          <button onClick={onLogout} className="px-3 py-2 text-xs rounded-lg bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-300">
            退出管理
          </button>
        </div>
      </div>

      {error && (
        <div className="text-xs text-red-500 bg-red-50 dark:bg-red-900/20 rounded-lg px-3 py-2.5">{error}</div>
      )}

      {/* 总览卡片 */}
      {overview && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
            <StatCard
              icon="👥"
              label="总用户数"
              value={fmtNumber(overview.users.total)}
              sub={`其中管理员 ${overview.users.admins} 人`}
            />
            <StatCard
              icon="🆕"
              label="今日新增"
              value={fmtNumber(overview.users.newToday)}
              sub={`近 7 天新增 ${overview.users.new7d} 人`}
            />
            <StatCard
              icon="🔑"
              label="今日登录"
              value={fmtNumber(overview.users.loginToday)}
              sub={`近 7 天登录 ${overview.users.login7d} 人次`}
            />
            <StatCard
              icon="🔥"
              label="今日活跃"
              value={fmtNumber(overview.users.activeToday)}
              sub={`近 7 天活跃 ${overview.users.active7d} 人`}
            />
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
            <StatCard
              icon="📖"
              label="累计学词"
              value={fmtNumber(overview.study.wordsLearned)}
              sub={`去重已学 ${overview.study.learnedWordRows} 词`}
            />
            <StatCard
              icon="✍️"
              label="累计刷题"
              value={fmtNumber(overview.study.quizTotal)}
              sub={`正确率 ${overview.study.accuracy}%`}
            />
            <StatCard
              icon="🪙"
              label="金币发放"
              value={fmtNumber(overview.study.coinsEarned)}
              sub={`当前余额 ${overview.study.coinsBalance}`}
            />
            <StatCard
              icon="📝"
              label="错题记录"
              value={fmtNumber(overview.study.wrongWordRows)}
              sub={`宠物 ${overview.study.pets} 只`}
            />
          </div>
        </>
      )}

      {/* 趋势 */}
      <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm p-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-semibold text-sm text-gray-700 dark:text-gray-200">学习趋势</h3>
          <div className="flex rounded-lg overflow-hidden border border-gray-200 dark:border-gray-600">
            {[7, 30].map(d => (
              <button
                key={d}
                onClick={() => setDays(d)}
                className={`px-3 py-1 text-xs ${days === d ? 'bg-primary-500 text-white' : 'text-gray-400'}`}
              >
                {d} 天
              </button>
            ))}
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-5">
          <div>
            <div className="text-xs text-gray-400 mb-2">每日学习词数</div>
            <BarChart
              items={trend.map(t => ({ label: t.date, value: t.wordsLearned }))}
              color="bg-primary-400"
              unit=" 词"
            />
          </div>
          <div>
            <div className="text-xs text-gray-400 mb-2">每日活跃人数 / 新增用户</div>
            <div className="flex items-end gap-[2px] h-28">
              {trend.map(t => {
                const maxActive = Math.max(1, ...trend.map(x => x.activeUsers));
                const maxNew = Math.max(1, ...trend.map(x => x.newUsers));
                return (
                  <div key={t.date} className="flex-1 h-full flex items-end gap-[1px]">
                    <div
                      className="flex-1 rounded-t bg-green-400"
                      style={{ height: `${t.activeUsers > 0 ? Math.max((t.activeUsers / maxActive) * 100, 4) : 0}%` }}
                      title={`${t.date} 活跃 ${t.activeUsers} 人`}
                    />
                    <div
                      className="flex-1 rounded-t bg-amber-400"
                      style={{ height: `${t.newUsers > 0 ? Math.max((t.newUsers / maxNew) * 100, 4) : 0}%` }}
                      title={`${t.date} 新增 ${t.newUsers} 人`}
                    />
                  </div>
                );
              })}
            </div>
            <div className="flex justify-between text-[10px] text-gray-400 mt-1.5">
              <span>{fmtDay(trend[0]?.date || '')}</span>
              <span>{fmtDay(trend[trend.length - 1]?.date || '')}</span>
            </div>
            <div className="flex gap-3 text-[10px] text-gray-400 mt-1">
              <span className="flex items-center gap-1">
                <i className="w-2 h-2 rounded-sm bg-green-400 inline-block" /> 活跃
              </span>
              <span className="flex items-center gap-1">
                <i className="w-2 h-2 rounded-sm bg-amber-400 inline-block" /> 新增
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 用户列表 */}
      <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm p-4">
        <div className="flex items-center justify-between gap-2 flex-wrap mb-3">
          <h3 className="font-semibold text-sm text-gray-700 dark:text-gray-200">
            用户列表 <span className="text-xs text-gray-400 font-normal">共 {total} 人</span>
          </h3>
          <div className="flex items-center gap-2">
            <select
              value={sort}
              onChange={e => {
                setSort(e.target.value);
                setPage(1);
              }}
              className="text-xs px-2 py-1.5 rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-900 text-gray-500 dark:text-gray-300"
            >
              <option value="lastLogin">按最后登录</option>
              <option value="createdAt">按注册时间</option>
              <option value="learned">按学习词数</option>
              <option value="quiz">按刷题量</option>
              <option value="coins">按金币</option>
            </select>
            <form onSubmit={submitSearch} className="flex items-center gap-1.5">
              <input
                value={keyword}
                onChange={e => setKeyword(e.target.value)}
                placeholder="搜索账号 / 昵称"
                className="text-xs px-2.5 py-1.5 w-36 rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-900 text-gray-600 dark:text-gray-200"
              />
              <button type="submit" className="text-xs px-2.5 py-1.5 rounded-lg bg-primary-500 text-white">
                搜索
              </button>
            </form>
          </div>
        </div>

        <div className="overflow-x-auto -mx-4 px-4">
          <table className="w-full text-xs min-w-[640px]">
            <thead className="text-gray-400">
              <tr className="border-b border-gray-100 dark:border-gray-700">
                <th className="text-left py-2 font-medium">用户</th>
                <th className="text-right py-2 font-medium">已学</th>
                <th className="text-right py-2 font-medium">刷题（正确率）</th>
                <th className="text-right py-2 font-medium">金币</th>
                <th className="text-right py-2 font-medium">登录</th>
                <th className="text-right py-2 font-medium">最后登录</th>
              </tr>
            </thead>
            <tbody>
              {users.map(u => (
                <tr
                  key={u.id}
                  onClick={() => void openDetail(u.id)}
                  className="border-b border-gray-50 dark:border-gray-700/60 cursor-pointer hover:bg-blue-50/50 dark:hover:bg-gray-700/40"
                >
                  <td className="py-2.5">
                    <div className="flex items-center gap-2">
                      <span className="w-6 h-6 rounded-full bg-primary-100 dark:bg-primary-900 text-primary-600 dark:text-primary-300 flex items-center justify-center text-[10px] font-bold">
                        {(u.username || u.nickname || '?')[0].toUpperCase()}
                      </span>
                      <div>
                        <div className="text-gray-700 dark:text-gray-200 font-medium flex items-center gap-1">
                          {u.username || u.nickname}
                          {u.role === 'admin' && <span className="text-[9px] text-amber-500">👑</span>}
                          {u.fromWechat && <span className="text-[9px] text-green-500">微信</span>}
                        </div>
                        <div className="text-[10px] text-gray-400">{fmtDateTime(u.createdAt).slice(0, 10)} 注册</div>
                      </div>
                    </div>
                  </td>
                  <td className="text-right text-gray-600 dark:text-gray-300">{u.learnedWords}</td>
                  <td className="text-right text-gray-600 dark:text-gray-300">
                    {u.quizCorrect}/{u.quizTotal}
                    <span className="text-gray-400 ml-1">({u.accuracy}%)</span>
                  </td>
                  <td className="text-right text-yellow-500">{u.coins}</td>
                  <td className="text-right text-gray-500">{u.loginCount} 次</td>
                  <td className="text-right text-gray-400">{fmtDateTime(u.lastLoginAt)}</td>
                </tr>
              ))}
              {users.length === 0 && !loading && (
                <tr>
                  <td colSpan={6} className="text-center text-gray-400 py-6">
                    没有匹配的用户
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="flex items-center justify-center gap-2 mt-3 text-xs">
            <button
              onClick={() => setPage(p => Math.max(1, p - 1))}
              disabled={page <= 1}
              className="px-2.5 py-1.5 rounded-lg border border-gray-200 dark:border-gray-600 text-gray-500 disabled:opacity-40"
            >
              上一页
            </button>
            <span className="text-gray-400">
              {page} / {totalPages}
            </span>
            <button
              onClick={() => setPage(p => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
              className="px-2.5 py-1.5 rounded-lg border border-gray-200 dark:border-gray-600 text-gray-500 disabled:opacity-40"
            >
              下一页
            </button>
          </div>
        )}
      </div>

      {detail && <UserDetailModal detail={detail} onClose={() => setDetail(null)} />}
    </div>
  );
}

/* ── 入口组件 ───────────────────────────────────────── */

export default function Admin({ onNavigate }: Props) {
  const [authed, setAuthed] = useState(() => api.hasAdminToken());

  const handleLogout = useCallback(() => {
    api.setAdminToken('');
    setAuthed(false);
  }, []);

  const back = useCallback(() => onNavigate('profile'), [onNavigate]);

  if (!authed) return <AdminLogin onSuccess={() => setAuthed(true)} onBack={back} />;
  return <Dashboard onLogout={handleLogout} onBack={back} />;
}
