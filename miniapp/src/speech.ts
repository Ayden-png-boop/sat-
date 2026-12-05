import Taro from '@tarojs/taro';
import { USE_WECHAT_SI } from './store';

/**
 * 单词朗读。
 *
 * 优先使用微信同声传译插件（TTS，音质自然、无外网依赖），
 * 但该插件目前仅对企业主体小程序开放，因此默认走在线发音兜底（有道词典音频）。
 *
 * 启用插件：app.config.ts 里打开 plugins.WechatSI → store.ts 里 USE_WECHAT_SI 改为 true。
 */

let plugin: any = null;
let pluginChecked = false;

function getPlugin(): any {
  if (pluginChecked) return plugin;
  pluginChecked = true;
  if (!USE_WECHAT_SI) return null;
  try {
    const requirePlugin = (Taro as any).requirePlugin;
    plugin = typeof requirePlugin === 'function' ? requirePlugin('WechatSI') : null;
  } catch {
    // 插件未在 app.config.ts 声明，或当前AppID无权限：静默退化
    plugin = null;
  }
  return plugin;
}

/** 是否已成功加载同声传译插件 */
export function isPluginAvailable(): boolean {
  return !!getPlugin();
}

let audio: Taro.InnerAudioContext | null = null;

function getAudio(): Taro.InnerAudioContext {
  if (!audio) {
    audio = Taro.createInnerAudioContext();
    // 学习场景：静音键开着也应该能听到发音
    audio.obeyMuteSwitch = false;
  }
  return audio;
}

function play(src: string) {
  if (!src) return;
  try {
    const ctx = getAudio();
    ctx.stop();
    ctx.src = src;
    ctx.play();
  } catch {
    /* 播放失败不打断学习 */
  }
}

/** 有道词典音频：type=2 美音，type=1 英音 */
function remoteUrl(text: string, british = false): string {
  return `https://dict.youdao.com/dictvoice?audio=${encodeURIComponent(text)}&type=${british ? 1 : 2}`;
}

/** 朗读一段英文（单词或例句） */
export function speak(text: string, options: { british?: boolean } = {}): void {
  const content = (text || '').trim();
  if (!content) return;

  const instance = getPlugin();
  if (instance && typeof instance.textToSpeech === 'function') {
    instance.textToSpeech({
      lang: 'en_US',
      tts: true,
      content,
      success: (res: { filename?: string }) => play(res?.filename || ''),
      fail: () => play(remoteUrl(content, options.british)),
    });
    return;
  }

  play(remoteUrl(content, options.british));
}

export function stopSpeak(): void {
  try {
    audio?.stop();
  } catch {
    /* 忽略 */
  }
  // 让等待中的 speakAsync 立即结束，避免连播流程被卡住
  if (pendingFinish) pendingFinish();
}

/** 当前等待播放结束的回调（stopSpeak 时用它提前收尾） */
let pendingFinish: (() => void) | null = null;

/**
 * 朗读并等待播放结束（磨耳朵连播、跟读对比流程用）。
 * 最长等 timeout 毫秒兜底：音频回调偶尔丢失时也能继续下一步。
 */
export function speakAsync(text: string, options: { british?: boolean; timeout?: number } = {}): Promise<void> {
  const content = (text || '').trim();
  if (!content) return Promise.resolve();
  const limit = options.timeout ?? 6000;

  return new Promise<void>((resolve) => {
    const ctx = getAudio();
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const finish = () => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      pendingFinish = null;
      try {
        ctx.offEnded(onDone);
        ctx.offError(onDone);
      } catch {
        /* 忽略 */
      }
      resolve();
    };
    const onDone = () => finish();

    timer = setTimeout(finish, limit);
    pendingFinish = finish;
    try {
      ctx.stop();
      ctx.offEnded(onDone);
      ctx.offError(onDone);
      ctx.onEnded(onDone);
      ctx.onError(onDone);
    } catch {
      /* 旧版本不支持 off* 时忽略 */
    }

    const playRemote = () => {
      try {
        ctx.src = remoteUrl(content, options.british);
        ctx.play();
      } catch {
        finish();
      }
    };

    const instance = getPlugin();
    if (instance && typeof instance.textToSpeech === 'function') {
      instance.textToSpeech({
        lang: 'en_US',
        tts: true,
        content,
        success: (res: { filename?: string }) => {
          try {
            ctx.src = res?.filename || remoteUrl(content, options.british);
            ctx.play();
          } catch {
            finish();
          }
        },
        fail: playRemote,
      });
      return;
    }
    playRemote();
  });
}

/** 客户端当前使用的发音方式文案（用于「关于」页展示） */
export function speechEngineLabel(): string {
  return isPluginAvailable() ? '微信同声传译插件' : '在线发音（有道词典音频）';
}

/** 企业主体开启同声传译插件后，才能把读出的英文识别成文字 */
export function canRecognizeSpeech(): boolean {
  const instance = getPlugin();
  return !!(instance && typeof instance.getRecordRecognitionManager === 'function');
}

/** 听用户读英文，返回识别文本。插件不可用时抛出 NO_PLUGIN。 */
export function recognizeEnglish(duration = 8000): Promise<string> {
  const instance = getPlugin();
  if (!instance || typeof instance.getRecordRecognitionManager !== 'function') {
    return Promise.reject(new Error('NO_PLUGIN'));
  }
  const manager = instance.getRecordRecognitionManager();
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      fn();
    };
    manager.onStop = (res: { result?: string }) => {
      finish(() => resolve((res?.result || '').trim()));
    };
    manager.onError = (err: { msg?: string; retcode?: number }) => {
      finish(() => reject(new Error(err?.msg || '没有听清，请再读一次')));
    };
    try {
      manager.start({ duration, lang: 'en_US' });
    } catch (err) {
      finish(() => reject(err instanceof Error ? err : new Error('无法开始识别')));
    }
  });
}
