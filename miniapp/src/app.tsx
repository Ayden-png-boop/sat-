import { PropsWithChildren } from 'react';
import { useLaunch } from '@tarojs/taro';
import { bootstrap } from './store';
import './app.css';

function App({ children }: PropsWithChildren<any>) {
  useLaunch(() => {
    // 冷启动：恢复本地登录态 + 尝试微信静默登录 + 拉取题库概览
    bootstrap();
  });

  return children;
}

export default App;
