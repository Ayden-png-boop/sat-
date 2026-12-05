import { View } from '@tarojs/components';

interface Props {
  /** 尺寸，单位 rpx */
  size?: number;
}

/** 品牌 Logo：用原生视图绘制，无需图片资源，任意尺寸都清晰 */
export default function Logo({ size = 120 }: Props) {
  return (
    <View className='brand-logo' style={{ width: `${size}rpx`, height: `${size}rpx` }}>
      <View className='brand-logo__globe' />
      <View className='brand-logo__cards'>
        <View className='brand-logo__card'>A</View>
        <View className='brand-logo__card brand-logo__card--2'>B</View>
        <View className='brand-logo__card brand-logo__card--3'>C</View>
      </View>
      <View className='brand-logo__robot'>
        <View className='brand-logo__antenna' />
        <View className='brand-logo__face'>
          <View className='brand-logo__eye' />
          <View className='brand-logo__eye' />
        </View>
      </View>
    </View>
  );
}
