export interface TodoParseResult {
  items: string[]
  error: string | null
}

type ParserMode = 'plain' | 'fenced'

/**
 * Every triple backtick switches between plain lines (one todo each) and a
 * fenced block (one multi-line todo). Input that ends inside a block is rejected.
 */
export const parseTodoInput = (input: string): TodoParseResult => {
  const segments = input.replace(/\r\n?/g, '\n').split('```')
  const items: string[] = []
  let mode: ParserMode = 'plain'

  for (const [index, segment] of segments.entries()) {
    if (index > 0) mode = mode === 'plain' ? 'fenced' : 'plain'
    const lines = segment.split('\n')

    if (mode === 'plain') {
      items.push(...lines.map((line) => line.trim()).filter(Boolean))
      continue
    }

    // Only remove blank boundary lines: indentation inside a block is meaningful.
    const start = lines.findIndex((line) => line.trim() !== '')
    if (start === -1) continue

    let end = lines.length
    while (end > start && lines[end - 1]?.trim() === '') end--
    items.push(lines.slice(start, end).join('\n'))
  }

  if (mode === 'fenced') {
    return { items: [], error: '多行待办的三反引号尚未闭合，请补齐后再添加。' }
  }

  return { items, error: null }
}
