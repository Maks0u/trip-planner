import './style.css'
import { createEditor } from './editor'

const container = document.querySelector<HTMLElement>('#editor')

if (!container) {
  throw new Error('Conteneur #editor introuvable.')
}

createEditor(container)
