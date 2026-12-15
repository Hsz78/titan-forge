import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

/**
 * GitHub Pages 项目站点通过 VITE_BASE 指定子路径（如 `titan-forge` 或 `/titan-forge/`），
 * 本地开发与默认构建仍使用根路径 `/`。
 */
function resolveBase(raw: string | undefined): string {
  if (!raw || raw === '/') return '/'
  if (raw === '.' || raw === './') return './'
  if (/^https?:\/\//.test(raw)) return raw.endsWith('/') ? raw : `${raw}/`
  const trimmed = raw.replace(/^\/+|\/+$/g, '')
  return trimmed ? `/${trimmed}/` : '/'
}

export default defineConfig({
  base: resolveBase(process.env.VITE_BASE),
  plugins: [react(), tailwindcss()],
})
