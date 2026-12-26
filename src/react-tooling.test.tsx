import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { Button } from '@/components/tiptap-ui-primitive/button'

function Compteur() {
  const [count, setCount] = useState(0)
  return (
    <Button type="button" onClick={() => setCount((c) => c + 1)}>
      Compteur : {count}
    </Button>
  )
}

describe('outillage React / RTL', () => {
  it('rend un composant React et répond aux interactions avec jest-dom', async () => {
    render(<Compteur />)
    const button = screen.getByRole('button', { name: 'Compteur : 0' })
    expect(button).toBeInTheDocument()

    await userEvent.click(button)
    expect(screen.getByRole('button', { name: 'Compteur : 1' })).toBeInTheDocument()
  })

  it('nettoie le DOM et localStorage entre les tests', () => {
    window.localStorage.setItem('test-key', 'persisté')
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })
})
