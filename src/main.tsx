import { createRoot } from 'react-dom/client'
import { App } from './App'
import './style.css'

const container = document.getElementById('root')
if (!container) {
  throw new Error('Conteneur #root introuvable.')
}

const rawStyleUrl: unknown = import.meta.env.VITE_MAP_STYLE_URL
const styleUrl =
  typeof rawStyleUrl === 'string' && rawStyleUrl.trim() !== '' ? rawStyleUrl.trim() : undefined

createRoot(container).render(<App styleUrl={styleUrl} />)
