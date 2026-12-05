import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// 发布路径：
// - 本地开发：/
// - 自有服务器（redspiderbc.cn）：/Ayden-SAT/
// - GitHub Pages：/sat-/
const pagesBase =
  process.env.VITE_BASE ||
  (process.env.GITHUB_PAGES === 'true' ? '/sat-/' : process.env.SERVER_DEPLOY === 'true' ? '/Ayden-SAT/' : '/')

export default defineConfig({
  plugins: [react()],
  base: pagesBase,
})


