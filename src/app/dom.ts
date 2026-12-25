export function createField(name: string, labelText: string, type = 'text') {
  const wrapper = document.createElement('label')
  wrapper.className = 'poi-field'

  const span = document.createElement('span')
  span.textContent = labelText

  const input = document.createElement('input')
  input.type = type
  input.name = name

  wrapper.append(span, input)
  return { wrapper, input }
}
