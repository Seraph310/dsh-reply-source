// The only data crossing the plugin boundary is [messageId, provider, model].
export const name = 'dsh-reply-source'
export const inject = ['sessionProjections']
export const limit = 512

function valid(value) {
  return typeof value === 'string' && value.length <= 512 && value.trim() !== ''
    && !/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(value)
}

// DSH calls parse both for restored checkpoints and for outgoing views.
// Rebuild the rows so neither consumer can mutate a live projection.
const schema = {
  parse(value) {
    if (!Array.isArray(value) || value.length > limit) throw new TypeError('Invalid reply source list')
    const seen = new Set()
    const result = []
    for (const row of value) {
      if (!Array.isArray(row) || row.length !== 3 || !valid(row[0]) ||
          !valid(row[1]) || !valid(row[2]) || seen.has(row[0])) {
        throw new TypeError('Invalid or duplicate reply source')
      }
      seen.add(row[0])
      result.push([row[0], row[1], row[2]])
    }
    return result
  },
}

function record(rows, event) {
  if (event?.type !== 'assistant/message') return rows
  const message = event.data?.message
  if (!valid(message?.id)) return rows

  // Tool-only and reasoning-only steps do not own a reply action row.
  if (Array.isArray(message.content) && !message.content.some(block =>
    block?.type === 'text' && typeof block.text === 'string' && block.text.trim() !== ''
  )) return rows

  const { id, source } = message
  const index = rows.findIndex(row => row[0] === id)
  if (source?.kind !== 'model' || !valid(source.provider) || !valid(source.model)) {
    return index < 0 ? rows : rows.toSpliced(index, 1)
  }
  const { provider, model } = source
  if (index >= 0 && rows[index][1] === provider && rows[index][2] === model) return rows

  // Preserve arrival order even for numeric-looking IDs. Never infer a label
  // from the session's active model or from messages outside the window.
  const next = index >= 0 ? rows.toSpliced(index, 1) : rows.slice(rows.length === limit ? 1 : 0)
  next.push([id, provider, model])
  return next
}

export function definition() {
  return {
    key: 'dshReplySource',
    stateVersion: 1,
    stateSchema: schema,
    init: () => [],
    apply: record,
    wire: { summary: false, viewSchema: schema, view: rows => rows },
  }
}

export async function apply(ctx) {
  if (typeof ctx?.sessionProjections?.register !== 'function') return
  await ctx.sessionProjections.register(definition())
}
