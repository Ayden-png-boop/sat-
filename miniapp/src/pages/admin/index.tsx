import { useCallback, useEffect, useRef, useState } from 'react';
import { Input, ScrollView, Text, View } from '@tarojs/components';
import Taro, { useDidShow } from '@tarojs/taro';
import * as api from '../../api';
import './index.css';

const PAGE_SIZE = 20;

/** 排序项：与后端白名单一致 */
const SORTS = [
  { key: 'lastLogin', label: '最后登录' },
  { key: 'createdAt', label: '注册时间' },
  { key: 'learned', label: '学习词数' },
  { key: 'quiz', label: '刷题量' },
  { key: 'coins', label: '金币' },
];

function fmtTime(value: string): string {
  return value ? value.replace('T', ' ').slice(0, 16) : '—';
}

function isAuthError(err: unknown): boolean {
  return (err as { status?: number })?.status === 401;
}

/* ── 管理员登录 ─────────────────────────────────────── */

function LoginPanel({ onSuccess }: { onSuccess: () => void }) {
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    if (loading) return;
    if (!username.trim() || !password) {
      setError('请输入管理员账号与密码');
      return;
    }
    setLoading(true);
    setError('');
    try {
      await api.adminLogin(username.trim(), password);
      Taro.showToast({ title: '登录成功', icon: 'success' });
      onSuccess();
    } catch (err) {
      setError((err as Error)?.message || '登录失败，请确认后端服务已启动');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View className='page'>
      <View className='admin-login'>
        <Text className='admin-login__badge'>👑</Text>
        <Text className='admin-login__title'>管理员控制台</Text>
        <Text className='admin-login__desc'>仅管理员账号可查看用户数据与学习看板</Text>

        <View className='admin-field'>
          <Text className='admin-field__label'>管理员账号</Text>
          <Input
            className='admin-field__input'
            value={username}
            placeholder='请输入账号'
            onInput={e => setUsername(e.detail.value)}
          />
        </View>

        <View className='admin-field'>
          <Text className='admin-field__label'>密码</Text>
          <Input
            className='admin-field__input'
            password
            value={password}
            placeholder='请输入密码'
            onInput={e => setPassword(e.detail.value)}
          />
        </View>

        {!!error && <Text className='admin-error'>{error}</Text>}

        <View className={`btn btn-primary admin-login__submit ${loading ? 'is-disabled' : ''}`} onClick={submit}>
          {loading ? '登录中…' : '进入控制台'}
        </View>
        <Text className='admin-login__tip'>默认账号 admin · 密码 admin111</Text>
      </View>
    </View>
  );
}

/* ── 柱状图 ─────────────────────────────────────────── */

function BarChart({ values, tone }: { values: number[]; tone?: 'green' | 'amber' }) {
  const max = Math.max(1, ...values);
  const cls = tone ? `bar-chart__bar bar-chart__bar--${tone}` : 'bar-chart__bar';
  return (
    <View className='bar-chart'>
      {values.map((value, index) => (
        <View key={index} className='bar-chart__col'>
          <View className={cls} style={{ height: value > 0 ? `${Math.max((value / max) * 100, 4)}%` : '0%' }} />
        </View>
      ))}
    </View>
  );
}

/* ── 数据看板 ───────────────────────────────────────── */

function Dashboard({ onLogout }: { onLogout: () => void }) {
  const [tab, setTab] = useState<'overview' | 'users'>('overview');
  const [days, setDays] = useState(7);
  const [overview, setOverview] = useState<api.AdminOverview | null>(null);
  const [trend, setTrend] = useState<api.TrendPoint[]>([]);
  const [users, setUsers] = useState<api.AdminUserRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [keyword, setKeyword] = useState('');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState('lastLogin');
  const [detail, setDetail] = useState<api.AdminUserDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');

  const handleAuthError = useCallback(() => {
    api.setAdminToken('');
    Taro.showToast({ title: '登录已失效', icon: 'none' });
    onLogout();
  }, [onLogout]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [ov, tr, list] = await Promise.all([
        api.getAdminOverview(),
        api.getAdminTrend(days),
        api.getAdminUsers({ q: query, sort, page: 1, pageSize: PAGE_SIZE }),
      ]);
      setOverview(ov);
      setTrend(tr.trend);
      setUsers(list.users);
      setTotal(list.total);
      setPage(1);
    } catch (err) {
      if (isAuthError(err)) {
        handleAuthError();
        return;
      }
      setError((err as Error)?.message || '数据加载失败');
    } finally {
      setLoading(false);
    }
  }, [days, query, sort, handleAuthError]);

  /** 首次进入用 useEffect，之后每次页面重新显示时刷新（拿到最新的实时数据） */
  useEffect(() => {
    void load();
  }, [load]);

  const loadRef = useRef(load);
  loadRef.current = load;
  const firstShow = useRef(true);
  useDidShow(() => {
    if (firstShow.current) {
      firstShow.current = false;
      return;
    }
    void loadRef.current();
  });

  const loadMore = async () => {
    if (loadingMore || users.length >= total) return;
    setLoadingMore(true);
    try {
      const next = page + 1;
      const res = await api.getAdminUsers({ q: query, sort, page: next, pageSize: PAGE_SIZE });
      setUsers(prev => [...prev, ...res.users.filter(u => !prev.some(x => x.id === u.id))]);
      setTotal(res.total);
      setPage(next);
    } catch (err) {
      if (isAuthError(err)) {
        handleAuthError();
        return;
      }
      Taro.showToast({ title: '加载失败', icon: 'none' });
    } finally {
      setLoadingMore(false);
    }
  };

  const openDetail = async (id: number) => {
    try {
      setDetail(await api.getAdminUser(id));
    } catch (err) {
      if (isAuthError(err)) {
        handleAuthError();
        return;
      }
      Taro.showToast({ title: '详情加载失败', icon: 'none' });
    }
  };

  const submitSearch = () => {
    setQuery(keyword.trim());
  };

  return (
    <View className='page'>
      {/* 顶部 */}
      <View className='admin-head'>
        <Text className='admin-head__title'>👑 数据看板</Text>
        <View className='admin-head__actions'>
          <View className='admin-chip' onClick={() => void load()}>
            {loading ? '加载中…' : '刷新'}
          </View>
          <View className='admin-chip admin-chip--danger' onClick={onLogout}>
            退出
          </View>
        </View>
      </View>

      {/* Tab */}
      <View className='admin-tabs'>
        <View className={`admin-tab ${tab === 'overview' ? 'is-active' : ''}`} onClick={() => setTab('overview')}>
          总览与趋势
        </View>
        <View className={`admin-tab ${tab === 'users' ? 'is-active' : ''}`} onClick={() => setTab('users')}>
          用户列表（{total}）
        </View>
      </View>

      {!!error && <Text className='admin-error' style={{ margin: '20rpx 30rpx 0' }}>{error}</Text>}

      {tab === 'overview' ? (
        <View>
          {overview && (
            <View className='admin-grid'>
              <View className='admin-stat'>
                <View className='admin-stat__box'>
                  <Text className='admin-stat__label'>总用户数</Text>
                  <Text className='admin-stat__value'>{overview.users.total}</Text>
                  <Text className='admin-stat__sub'>管理员 {overview.users.admins} 人</Text>
                </View>
              </View>
              <View className='admin-stat'>
                <View className='admin-stat__box'>
                  <Text className='admin-stat__label'>今日新增</Text>
                  <Text className='admin-stat__value'>{overview.users.newToday}</Text>
                  <Text className='admin-stat__sub'>近 7 天 {overview.users.new7d} 人</Text>
                </View>
              </View>
              <View className='admin-stat'>
                <View className='admin-stat__box'>
                  <Text className='admin-stat__label'>今日登录</Text>
                  <Text className='admin-stat__value'>{overview.users.loginToday}</Text>
                  <Text className='admin-stat__sub'>近 7 天 {overview.users.login7d} 人次</Text>
                </View>
              </View>
              <View className='admin-stat'>
                <View className='admin-stat__box'>
                  <Text className='admin-stat__label'>今日活跃</Text>
                  <Text className='admin-stat__value'>{overview.users.activeToday}</Text>
                  <Text className='admin-stat__sub'>近 7 天 {overview.users.active7d} 人</Text>
                </View>
              </View>
              <View className='admin-stat'>
                <View className='admin-stat__box'>
                  <Text className='admin-stat__label'>累计学词</Text>
                  <Text className='admin-stat__value'>{overview.study.wordsLearned}</Text>
                  <Text className='admin-stat__sub'>去重 {overview.study.learnedWordRows} 词</Text>
                </View>
              </View>
              <View className='admin-stat'>
                <View className='admin-stat__box'>
                  <Text className='admin-stat__label'>累计刷题</Text>
                  <Text className='admin-stat__value'>{overview.study.quizTotal}</Text>
                  <Text className='admin-stat__sub'>正确率 {overview.study.accuracy}%</Text>
                </View>
              </View>
              <View className='admin-stat'>
                <View className='admin-stat__box'>
                  <Text className='admin-stat__label'>金币发放</Text>
                  <Text className='admin-stat__value'>{overview.study.coinsEarned}</Text>
                  <Text className='admin-stat__sub'>余额 {overview.study.coinsBalance}</Text>
                </View>
              </View>
              <View className='admin-stat'>
                <View className='admin-stat__box'>
                  <Text className='admin-stat__label'>错题记录</Text>
                  <Text className='admin-stat__value'>{overview.study.wrongWordRows}</Text>
                  <Text className='admin-stat__sub'>宠物 {overview.study.pets} 只</Text>
                </View>
              </View>
            </View>
          )}

          <View className='admin-chart'>
            <View className='admin-chart__head'>
              <Text className='admin-chart__title'>学习趋势</Text>
              <View className='admin-chart__switch'>
                {[7, 30].map(d => (
                  <Text
                    key={d}
                    className={`admin-chart__switch-item ${days === d ? 'is-active' : ''}`}
                    onClick={() => setDays(d)}
                  >
                    {d} 天
                  </Text>
                ))}
              </View>
            </View>

            <Text className='admin-chart__label'>每日学习词数</Text>
            <BarChart values={trend.map(t => t.wordsLearned)} />
            <View className='bar-chart__axis'>
              <Text>{trend[0]?.date?.slice(5) || ''}</Text>
              <Text>{trend[trend.length - 1]?.date?.slice(5) || ''}</Text>
            </View>

            <Text className='admin-chart__label' style={{ marginTop: '32rpx' }}>
              每日活跃人数 / 新增用户
            </Text>
            <View className='bar-chart'>
              {trend.map(t => {
                const maxActive = Math.max(1, ...trend.map(x => x.activeUsers));
                const maxNew = Math.max(1, ...trend.map(x => x.newUsers));
                return (
                  <View key={t.date} className='bar-chart__col' style={{ gap: '2rpx' }}>
                    <View
                      className='bar-chart__bar bar-chart__bar--green'
                      style={{ height: t.activeUsers > 0 ? `${Math.max((t.activeUsers / maxActive) * 100, 4)}%` : '0%' }}
                    />
                    <View
                      className='bar-chart__bar bar-chart__bar--amber'
                      style={{ height: t.newUsers > 0 ? `${Math.max((t.newUsers / maxNew) * 100, 4)}%` : '0%' }}
                    />
                  </View>
                );
              })}
            </View>
            <View className='bar-chart__axis'>
              <Text>{trend[0]?.date?.slice(5) || ''}</Text>
              <Text>{trend[trend.length - 1]?.date?.slice(5) || ''}</Text>
            </View>
            <View className='admin-legend'>
              <Text>
                <Text className='admin-legend__dot' style={{ background: '#4ade80' }} />
                活跃人数
              </Text>
              <Text>
                <Text className='admin-legend__dot' style={{ background: '#fbbf24' }} />
                新增用户
              </Text>
            </View>
          </View>
        </View>
      ) : (
        <View>
          <View className='admin-search'>
            <Input
              className='admin-search__input'
              value={keyword}
              placeholder='搜索账号 / 昵称'
              confirmType='search'
              onInput={e => setKeyword(e.detail.value)}
              onConfirm={submitSearch}
            />
            <View className='admin-search__btn' onClick={submitSearch}>
              搜索
            </View>
          </View>

          <ScrollView scrollX className='admin-sorts'>
            {SORTS.map(item => (
              <Text
                key={item.key}
                className={`admin-sort ${sort === item.key ? 'is-active' : ''}`}
                onClick={() => setSort(item.key)}
              >
                {item.label}
              </Text>
            ))}
          </ScrollView>

          <Text className='admin-total'>
            共 {total} 人{query ? `（搜索：${query}）` : ''}
          </Text>

          {users.map(u => (
            <View key={u.id} className='user-card' onClick={() => void openDetail(u.id)}>
              <View className='user-card__top'>
                <View>
                  <Text className='user-card__name'>{u.username || u.nickname || `用户 ${u.id}`}</Text>
                  {u.role === 'admin' && <Text className='user-card__tag'>管理员</Text>}
                  {u.fromWechat && <Text className='user-card__tag'>微信</Text>}
                </View>
                <Text className='user-card__stat-label'>{fmtTime(u.lastLoginAt)}</Text>
              </View>
              <Text className='user-card__time'>注册于 {fmtTime(u.createdAt)}</Text>
              <View className='user-card__stats'>
                <View className='user-card__stat'>
                  <Text className='user-card__stat-value'>{u.learnedWords}</Text>
                  <Text className='user-card__stat-label'>已学</Text>
                </View>
                <View className='user-card__stat'>
                  <Text className='user-card__stat-value'>
                    {u.quizCorrect}/{u.quizTotal}
                  </Text>
                  <Text className='user-card__stat-label'>正确率 {u.accuracy}%</Text>
                </View>
                <View className='user-card__stat'>
                  <Text className='user-card__stat-value'>{u.coins}</Text>
                  <Text className='user-card__stat-label'>金币</Text>
                </View>
                <View className='user-card__stat'>
                  <Text className='user-card__stat-value'>{u.loginCount}</Text>
                  <Text className='user-card__stat-label'>登录次数</Text>
                </View>
              </View>
            </View>
          ))}

          {users.length === 0 && !loading && <Text className='admin-empty'>没有匹配的用户</Text>}

          {users.length < total && (
            <View className='admin-more' onClick={() => void loadMore()}>
              {loadingMore ? '加载中…' : '加载更多'}
            </View>
          )}
        </View>
      )}

      {/* 用户详情 */}
      {detail && (
        <View className='admin-modal'>
          <View className='admin-modal__panel'>
            <View className='user-card__top'>
              <Text className='admin-modal__title'>{detail.user.username || detail.user.nickname}</Text>
              <Text className='admin-modal__close' onClick={() => setDetail(null)}>
                关闭
              </Text>
            </View>
            <Text className='admin-detail-meta'>
              ID {detail.user.id} · 注册 {fmtTime(detail.user.createdAt)} · 最后登录 {fmtTime(detail.user.lastLoginAt)}
            </Text>

            <View className='admin-detail-grid'>
              {[
                { label: '已学单词', value: String(detail.user.learnedWords) },
                { label: '错题数量', value: String(detail.user.wrongWords) },
                { label: '刷题总数', value: String(detail.user.quizTotal) },
                { label: '正确率', value: `${detail.user.accuracy}%` },
                { label: '当前金币', value: String(detail.user.coins) },
                { label: '累计获得', value: String(detail.user.coinsEarned) },
                { label: '登录次数', value: String(detail.user.loginCount) },
                { label: '每日目标', value: `${detail.user.dailyGoal} 词` },
              ].map(item => (
                <View key={item.label} className='admin-detail-cell'>
                  <View className='admin-detail-cell__box'>
                    <Text className='admin-detail-cell__value'>{item.value}</Text>
                    <Text className='admin-detail-cell__label'>{item.label}</Text>
                  </View>
                </View>
              ))}
            </View>

            <Text className='admin-detail-meta'>
              最后学习：{detail.user.lastStudyDate || '—'} · 今日已学 {detail.user.todayStudyMinutes} 分钟
              {detail.user.openidMasked ? ` · openid ${detail.user.openidMasked}` : ''}
              {detail.pet ? ` · 宠物 ${detail.pet.name}（Lv.${detail.pet.level}）` : ''}
            </Text>

            {detail.dailyStats.length > 0 && (
              <View>
                <Text className='admin-chart__label'>近 30 天学习记录</Text>
                {detail.dailyStats.slice(0, 14).map(s => (
                  <View key={s.date} className='admin-row'>
                    <Text>{s.date}</Text>
                    <Text>学 {s.wordsLearned} 词</Text>
                    <Text>
                      答 {s.quizCorrect}/{s.quizTotal}
                    </Text>
                    <Text>+{s.coinsEarned} 币</Text>
                  </View>
                ))}
              </View>
            )}

            {detail.recentQuiz.length > 0 && (
              <View>
                <Text className='admin-chart__label'>最近刷题</Text>
                {detail.recentQuiz.map(r => (
                  <View key={r.id} className='admin-row'>
                    <Text>{fmtTime(r.createdAt)}</Text>
                    <Text>{r.mode}</Text>
                    <Text>
                      {r.correct}/{r.total}
                    </Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        </View>
      )}
    </View>
  );
}

/* ── 入口 ───────────────────────────────────────────── */

export default function Admin() {
  const [authed, setAuthed] = useState(() => api.hasAdminToken());

  const logout = useCallback(() => {
    api.setAdminToken('');
    setAuthed(false);
  }, []);

  if (!authed) return <LoginPanel onSuccess={() => setAuthed(true)} />;
  return <Dashboard onLogout={logout} />;
}
