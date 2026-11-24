import DOMPurify from 'dompurify'

export function renderBookHtml(html: string, bookId: string, standalone = false): string {
  const fragment = DOMPurify.sanitize(html, {
    RETURN_DOM_FRAGMENT: true,
    FORBID_TAGS: ['style', 'iframe', 'form'],
  })
  for (const image of fragment.querySelectorAll('img[src]')) {
    if (standalone) image.classList.add('book-image')
    const source = image.getAttribute('src') ?? ''
    if (!source || /^(?:https?:|\/)/i.test(source)) continue
    const name = source.split('/').pop()
    if (name) image.setAttribute('src', `/api/v1/books/${encodeURIComponent(bookId)}/images/${encodeURIComponent(name)}`)
  }
  const container = document.createElement('div')
  container.append(fragment)
  return container.innerHTML
}
