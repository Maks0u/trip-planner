export function handlePoiPopoverOpenAutoFocus(event: Event) {
  const content = event.currentTarget as HTMLElement | null
  const searchInput = content?.querySelector<HTMLInputElement>('input[type="search"]')

  if (!searchInput) {
    // Laisser Radix choisir son focus initial si le champ de recherche est absent.
    return
  }

  event.preventDefault()
  searchInput.focus()
}
