// 小程序端的 PostCSS 配置：刻意留空，用于隔离上级目录（web 端）的 tailwind 配置，
// 避免在小程序构建时误加载 tailwindcss 并对样式做多余处理。
// 单位换算（px -> rpx）由 Taro 的 pxtransform 插件在 config/index.ts 中统一处理。
module.exports = {
  plugins: {},
};
