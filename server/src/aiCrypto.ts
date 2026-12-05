import crypto from 'node:crypto';
import { config } from './config';

/** 从 JWT_SECRET 派生 32 字节 AES 密钥，避免多存一份秘密 */
function deriveKey(): Buffer {
  return crypto.createHash('sha256').update(`ai-key:${config.jwtSecret}`).digest();
}

/** 加密 API key：返回 base64(iv + tag + ciphertext)，只存库、不下发 */
export function encryptKey(plain: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', deriveKey(), iv);
  const enc = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, enc]).toString('base64');
}

/** 解密 API key；密文损坏或密钥变更时返回 null（调用方按"未配置"处理） */
export function decryptKey(cipherText: string | null | undefined): string {
  if (!cipherText) return '';
  try {
    const buf = Buffer.from(cipherText, 'base64');
    const iv = buf.subarray(0, 12);
    const tag = buf.subarray(12, 28);
    const enc = buf.subarray(28);
    const decipher = crypto.createDecipheriv('aes-256-gcm', deriveKey(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(enc), decipher.final()]).toString('utf8');
  } catch {
    return '';
  }
}

/** 脱敏：只留后 4 位 */
export function maskKey(plain: string): string {
  if (!plain) return '';
  const tail = plain.slice(-4);
  return `sk-****${tail}`;
}
