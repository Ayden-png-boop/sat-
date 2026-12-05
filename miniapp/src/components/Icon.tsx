/** 全站统一图标（小程序版）：与网页端同一套 Lucide 图形，导出位图供 Taro 渲染。 */
import { Image } from '@tarojs/components';
import { ICON_PATHS } from './iconPaths';

type Tone = 'deep' | 'light' | 'brand' | 'success' | 'warn';

interface IconProps {
  name: string;
  size?: number;          // rpx
  tone?: Tone;
  className?: string;
}

export default function Icon({ name, size = 32, tone = 'deep', className = '' }: IconProps) {
  const variants = ICON_PATHS[name] || ICON_PATHS.help;
  const src = variants[tone] || variants.deep;
  return (
    <Image
      className={`mini-icon ${className}`}
      src={src}
      style={{ width: `${size}rpx`, height: `${size}rpx` }}
      mode='aspectFit'
    />
  );
}
