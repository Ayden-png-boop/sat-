export default defineAppConfig({
  pages: [
    'pages/index/index',
    'pages/learn/index',
    'pages/quiz/index',
    'pages/wrong/index',
    'pages/about/index',
    'pages/bank/index',
    'pages/login/index',
    'pages/profile/index',
    'pages/pet/index',
    'pages/typing/index',
    'pages/listen/index',
    'pages/voice/index',
    'pages/exam/index',
    'pages/admin/index',
  ],
  window: {
    backgroundTextStyle: 'light',
    backgroundColor: '#f0f9ff',
    navigationBarBackgroundColor: '#0ea5e9',
    navigationBarTitleText: 'AYDEN AI PlayWorld',
    navigationBarTextStyle: 'white',
  },
  tabBar: {
    color: '#94a3b8',
    selectedColor: '#0284c7',
    backgroundColor: '#ffffff',
    borderStyle: 'black',
    list: [
      { pagePath: 'pages/index/index', text: '首页' },
      { pagePath: 'pages/learn/index', text: '背单词' },
      { pagePath: 'pages/quiz/index', text: '刷真题' },
      { pagePath: 'pages/wrong/index', text: '错题本' },
      { pagePath: 'pages/about/index', text: '关于' },
    ],
  },
  lazyCodeLoading: 'requiredComponents',

  // 录音权限：听力复习的「跟读录音对比」会用到麦克风，
  // 个人主体即可申请，首次录音时弹窗授权。
  permission: {
    'scope.record': { desc: '用于单词跟读录音，方便对比自己的发音' },
  },

  // ── 微信同声传译插件（语音朗读 / 跟读评测）────────────────────────────
  // 重要：插件 wx069ba97219f66d99 目前仅对企业主体小程序开放，
  //       个人主体在「公众平台 → 设置 → 第三方设置 → 插件管理」中搜不到该插件。
  // 企业主体启用步骤：添加插件后，取消下方 plugins 的注释，
  //       并把 src/speech.ts 的 USE_WECHAT_SI 置为 true。
  // 个人主体无需任何改动：程序会自动退化为在线发音（有道词典音频）兜底。
  //
  // plugins: {
  //   WechatSI: { version: '0.3.6', provider: 'wx069ba97219f66d99' },
  // },

  sitemapLocation: 'sitemap.json',
});
