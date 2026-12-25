import './style.css'
import { mountApp } from './app'

const container = document.querySelector<HTMLElement>('.app')

if (!container) {
  throw new Error('Conteneur .app introuvable.')
}

const rawStyleUrl: unknown = import.meta.env.VITE_MAP_STYLE_URL
const styleUrl =
  typeof rawStyleUrl === 'string' && rawStyleUrl.trim() !== '' ? rawStyleUrl.trim() : undefined

mountApp(container, { styleUrl })
