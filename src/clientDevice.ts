const KEY = 'ayden_login_client';

export type LoginClient = 'desktop' | 'mobile';

/** 用登录时浏览器上报的设备信息判断，不看窗口宽高。 */
export function detectLoginClient(): LoginClient {
  const uaData = navigator as Navigator & { userAgentData?: { mobile?: boolean } };
  if (typeof uaData.userAgentData?.mobile === 'boolean') {
    return uaData.userAgentData.mobile ? 'mobile' : 'desktop';
  }
  const ua = navigator.userAgent || '';
  if (/Android|iPhone|iPad|iPod|Mobile|IEMobile|Opera Mini|BlackBerry|webOS/i.test(ua)) return 'mobile';
  return 'desktop';
}

export function rememberLoginClient(): LoginClient {
  const client = detectLoginClient();
  sessionStorage.setItem(KEY, client);
  return client;
}

export function getLoginClient(): LoginClient | null {
  const saved = sessionStorage.getItem(KEY);
  if (saved === 'desktop' || saved === 'mobile') return saved;
  return null;
}

export function isDesktopLogin(): boolean {
  return getLoginClient() === 'desktop';
}

export function clearLoginClient() {
  sessionStorage.removeItem(KEY);
}
