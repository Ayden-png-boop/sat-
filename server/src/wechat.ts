import { config, wxEnabled } from './config';

export interface WxSession {
  openid: string;
  unionid?: string;
  session_key: string;
}

/** 用小程序 wx.login 拿到的 code 换取 openid（服务端调用，secret 不下发到客户端） */
export async function code2session(code: string): Promise<WxSession> {
  if (!wxEnabled) throw new Error('服务端未配置 WX_APPID / WX_SECRET，无法使用微信登录');
  const url =
    'https://api.weixin.qq.com/sns/jscode2session' +
    `?appid=${config.wx.appid}&secret=${config.wx.secret}` +
    `&js_code=${encodeURIComponent(code)}&grant_type=authorization_code`;
  const res = await fetch(url);
  const data = (await res.json()) as WxSession & { errcode?: number; errmsg?: string };
  if (!data.openid) throw new Error(data.errmsg || '微信登录失败，请重试');
  return data;
}
