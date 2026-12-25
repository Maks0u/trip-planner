import './style.css'
import { mountApp } from './app'

const container = document.querySelector<HTMLElement>('.app')

if (!container) {
  throw new Error('Conteneur .app introuvable.')
}

mountApp(container)
