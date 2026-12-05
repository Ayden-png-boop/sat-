import { useState } from 'react';
import { Input, Text, View } from '@tarojs/components';
import Taro from '@tarojs/taro';
import Logo from '../../components/Logo';
import { BRAND } from '../../brand';
import {
  flushSync,
  isLoggedIn,
  loginWithPassword,
  logout,
  registerWithPassword,
  useStore,
  wxLogin,
} from '../../store';
import './index.css';
import Icon from '../../components/Icon';

type Mode = 'wx' | 'account';

export default function Login() {
  const { user } = useStore();
  const logged = isLoggedIn();

  const [mode, setMode] = useState<Mode>('wx');
  const [isRegister, setIsRegister] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const back = () => {
    Taro.navigateBack().catch(() => {
      Taro.switchTab({ url: '/pages/index/index' });
    });
  };

  const done = (message: string) => {
    Taro.showToast({ title: message, icon: 'success', duration: 1200 });
    setTimeout(back, 1200);
  };

  const onWxLogin = async () => {
    if (busy) return;
    setBusy(true);
    const result = await wxLogin({ nickname: '同学' });
    setBusy(false);
    if (result.ok) done('登录成功');
  };

  const onAccount = async () => {
    const name = username.trim();
    const pwd = password.trim();
    if (name.length < 2) {
      Taro.showToast({ title: '用户名至少 2 个字符', icon: 'none' });
      return;
    }
    if (pwd.length < 4) {
      Taro.showToast({ title: '密码至少 4 个字符', icon: 'none' });
      return;
    }
    setBusy(true);
    try {
      if (isRegister) {
        await registerWithPassword(name, pwd);
        done('注册成功');
      } else {
        await loginWithPassword(name, pwd);
        done('登录成功');
      }
    } catch (err) {
      Taro.showToast({ title: (err as Error)?.message || '操作失败', icon: 'none', duration: 2000 });
    } finally {
      setBusy(false);
    }
  };

  const onLogout = () => {
    Taro.showModal({
      title: '退出登录',
      content: '退出后本机将回到未登录状态，学习进度仍保留在服务器上。',
      success: (res) => {
        if (res.confirm) {
          logout();
          Taro.showToast({ title: '已退出登录', icon: 'none' });
        }
      },
    });
  };

  return (
    <View className='page'>
      <View className='login-hero'>
        <Logo size={140} />
        <Text className='login-hero__name'>{BRAND.name}</Text>
        <Text className='login-hero__desc'>{logged ? '欢迎回来' : '登录后学习进度自动同步到云端'}</Text>
      </View>

      {logged ? (
        <View className='card'>
          <Text className='section-title'>当前账号</Text>
          <Text className='login-info'>昵称：{user?.nickname || user?.username || '微信用户'}</Text>
          <Text className='login-info'>已学单词：{user?.learnedWords.length || 0} 个</Text>
          <Text className='login-info'>错题：{user?.wrongWords.length || 0} 个</Text>
          <Text className='login-info'>金币：{user?.coins ?? 0}</Text>
          <View className='btn btn-ghost' style={{ marginTop: '28rpx' }} onClick={() => flushSync()}>
            立即同步进度
          </View>
          <View className='btn btn-plain' style={{ marginTop: '20rpx' }} onClick={onLogout}>
            退出登录
          </View>
          <View className='btn btn-primary' style={{ marginTop: '20rpx' }} onClick={back}>
            返回继续学习
          </View>
        </View>
      ) : (
        <>
          <View className='tabs'>
            <View className={`tabs__item ${mode === 'wx' ? 'tabs__item--on' : ''}`} onClick={() => setMode('wx')}>
              <Text>微信一键登录</Text>
            </View>
            <View className={`tabs__item ${mode === 'account' ? 'tabs__item--on' : ''}`} onClick={() => setMode('account')}>
              <Text>账号密码</Text>
            </View>
          </View>

          {mode === 'wx' ? (
            <View className='card'>
              <Text className='muted' style={{ display: 'block' }}>
                使用微信登录会自动创建一个专属账号，学习进度保存在我们自己的服务器（MySQL）里，
                换手机、换设备都能继续学。
              </Text>
              <View className='btn btn-primary' style={{ marginTop: '28rpx' }} onClick={onWxLogin}>
                {busy ? '正在登录…' : '微信一键登录'}
              </View>
            </View>
          ) : (
            <View className='card'>
              <View className='field'>
                <Text className='field__label'>用户名</Text>
                <Input
                  className='field__input'
                  value={username}
                  placeholder='2 个字符以上，例：ayden2026'
                  onInput={(event) => setUsername(event.detail.value)}
                />
              </View>
              <View className='field'>
                <Text className='field__label'>密码</Text>
                <Input
                  className='field__input'
                  password
                  value={password}
                  placeholder='4 个字符以上'
                  onInput={(event) => setPassword(event.detail.value)}
                />
              </View>
              <View className='btn btn-primary' style={{ marginTop: '28rpx' }} onClick={onAccount}>
                {busy ? '处理中…' : isRegister ? '注册并登录' : '登录'}
              </View>
              <Text className='login-switch' onClick={() => setIsRegister(!isRegister)}>
                {isRegister ? '已有账号？去登录' : '第一次使用？用用户名注册'}
              </Text>
            </View>
          )}
        </>
      )}

      <View className='card'>
        <Text className='section-title'>为什么要登录</Text>
        <View className="muted icon-row" style={{ display: 'block' }}><Icon name="cloud" size={30} /><Text className='muted' style={{ display: 'block' }}>学习进度、错题本、金币存到云端，换设备不丢</Text></View>
        <View className="muted icon-row" style={{ display: 'block', marginTop: '8rpx' }}><Icon name="refresh" size={30} /><Text className='muted' style={{ display: 'block', marginTop: '8rpx' }}>登录后会把本机已有的进度合并到账号上，不会清零</Text></View>
        <View className="muted icon-row" style={{ display: 'block', marginTop: '8rpx' }}><Icon name="lock" size={28} /><Text>账号密码采用加盐哈希存储，服务器不保存明文密码</Text></View>
      </View>
    </View>
  );
}
