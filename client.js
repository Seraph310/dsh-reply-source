// Browser entry for DSH's module loader. No DOM selectors or global styles.
window.__ModuleLoader__?.load?.({
  id: 'dsh-reply-source',
  factory(require) {
    const { createElement: h } = require('react')
    const slot = 'conversation.chat.assistant-actions'
    const indexes = new WeakMap()

    // One lookup table per immutable view, shared by all visible action rows.
    function sourceFor(rows, id) {
      if (!Array.isArray(rows)) return
      if (!indexes.has(rows)) {
        const byId = new Map()
        for (const row of rows) {
          if (Array.isArray(row) && row.length === 3 &&
              row.every(item => typeof item === 'string' && item.trim())) {
            byId.set(row[0], row)
          }
        }
        indexes.set(rows, byId)
      }
      return indexes.get(rows).get(id)
    }

    const style = {
      display: 'inline-grid', alignItems: 'center', minWidth: 0,
      gridTemplateColumns: 'minmax(0, max-content) max-content minmax(0, max-content)',
      // Reserve room for the native action buttons and time in a narrow pane.
      maxWidth: 'min(34vw, 32em, max(0px, 100% - 16em))',
      overflow: 'hidden', whiteSpace: 'nowrap',
      color: 'var(--dsw-alias-label-tertiary, currentColor)',
      fontSize: 'calc(var(--dsh-content-font-size-secondary, 13px) - 1px)',
      lineHeight: '1.5', userSelect: 'text', direction: 'ltr',
    }
    const truncate = { minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }

    function Label({ useProjection, messageId }) {
      const rows = useProjection('dshReplySource')
      const source = sourceFor(rows, messageId)
      if (!source) return null
      const [, provider, model] = source
      const title = provider + '/' + model
      return h('span', { style, title, 'data-dsh-reply-source': '' },
        h('bdi', { style: truncate }, provider),
        h('span', { style: { opacity: 0.7 } }, '/'),
        h('bdi', { style: truncate }, model))
    }

    function Badge(props) {
      if (typeof props?.useProjection !== 'function' || typeof props.messageId !== 'string') return null
      return h(Label, props)
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        const slots = ctx?.slots
        if (typeof slots?.inject !== 'function' || typeof slots.register !== 'function') return
        slots.inject(slot, () => slots.register({
          name: slot, id: 'dsh-reply-source', order: 20,
        }, Badge))
      },
    }
  },
})
