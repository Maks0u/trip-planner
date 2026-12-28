export function handlePoiPopoverOpenAutoFocus(
  event: Event,
  searchInput: HTMLInputElement | null,
) {
  event.preventDefault()
  searchInput?.focus()
}
