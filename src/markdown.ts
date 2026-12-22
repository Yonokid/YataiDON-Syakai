export const MARKDOWN_CLASS =
  '[&_a]:underline [&_h3]:text-lg [&_h3]:font-bold [&_h4]:text-base [&_h4]:font-bold [&_h5]:font-bold [&_ul]:list-disc [&_ul]:pl-5'

const LINK = /\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)|https?:\/\/[^\s<>"]*[^\s<>".,:;!?'*)\]]/g

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function emphasis(html: string): string {
  return html
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*\s](?:[^*]*[^*\s])?)\*/g, '<em>$1</em>')
}

function inline(text: string): string {
  const links: string[] = []
  const rest = text.replaceAll('\0', '').replace(LINK, (url: string, label?: string, href?: string) => {
    const anchor = `<a href="${escapeHtml(href ?? url)}" target="_blank" rel="noopener noreferrer">`
    links.push(`${anchor}${label ? emphasis(escapeHtml(label)) : escapeHtml(url)}</a>`)
    return `\0${links.length - 1}\0`
  })
  return emphasis(escapeHtml(rest)).replace(/\0(\d+)\0/g, (_, index: string) => links[Number(index)]!)
}

export function renderMarkdown(source: string): string {
  let html = ''
  let inList = false
  for (const line of source.split('\n')) {
    const item = /^\s*[-*]\s+(.*)/.exec(line)
    if (inList !== !!item) html += item ? '<ul>' : '</ul>'
    inList = !!item
    const header = /^(#{1,3})\s+(.*)/.exec(line)
    if (item) html += `<li>${inline(item[1]!)}</li>`
    else if (header) html += `<h${header[1]!.length + 2}>${inline(header[2]!)}</h${header[1]!.length + 2}>`
    else html += line.trim() ? `<p>${inline(line)}</p>` : '<br>'
  }
  return inList ? `${html}</ul>` : html
}
