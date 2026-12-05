/** 拼接 public 资源路径，兼容 GitHub Pages 的 base（如 /sat-/） */
export function assetUrl(path: string): string {
  const base = import.meta.env.BASE_URL || '/';
  return `${base}${String(path).replace(/^\//, '')}`;
}
