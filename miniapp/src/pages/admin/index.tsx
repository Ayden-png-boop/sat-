import { Text, View } from '@tarojs/components';
import './index.css';

/** 后台只在电脑网页提供，小程序里不再登录、也不展示数据。 */
export default function AdminPage() {
  return (
    <View className='page'>
      <View className='card'>
        <Text className='title'>后台管理只在电脑上使用</Text>
        <Text className='muted' style={{ display: 'block', marginTop: '12rpx' }}>
          请用电脑上的浏览器登录网站。手机会话和小程序不进入后台。
        </Text>
      </View>
    </View>
  );
}
