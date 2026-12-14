import test from 'node:test'
import assert from 'node:assert/strict'
import { apply, definition, inject, limit } from '../host.js'

const unit = definition()
const event = (id, model = 'one', provider = 'demo') => ({
  type: 'assistant/message',
  data: { message: { id, content: [{ type: 'text', text: 'sample' }],
    source: { kind: 'model', provider, model, replayState: 'private' } } },
})
const fold = (...events) => events.reduce(unit.apply, unit.init())

test('activation waits for registration on the host fiber', async () => {
  assert.deepEqual(inject, ['sessionProjections'])
  const { promise, resolve } = Promise.withResolvers()
  let ready = false
  const activation = apply({ sessionProjections: { register(def) {
    assert.equal(def.key, unit.key)
    return promise
  } } }).then(() => { ready = true })
  await Promise.resolve()
  assert.equal(ready, false)
  resolve()
  await activation
  assert.equal(ready, true)
  await apply({})
  await assert.rejects(apply({ sessionProjections: { register: async () => { throw Error('not registered') } } }))
})

test('snapshots contain only exact IDs and source pairs, excluded from list summaries', () => {
  const rows = fold(event('a'), event('b', 'lab/two', 'gateway'))
  assert.equal(unit.wire.summary, false)
  assert.equal(unit.wire.view(rows), rows)
  assert.deepEqual(unit.wire.viewSchema.parse(rows), [['a','demo','one'],['b','gateway','lab/two']])
  assert.deepEqual(fold(event('a', 'child')), [['a','demo','child']])
})

test('unrelated, malformed, tool-only or reasoning-only events do not republish', () => {
  const rows = fold(event('a'))
  const tool = event('b')
  tool.data.message.content = [{ type: 'tool-call' }, { type: 'reasoning', text: 'secret' }, { type: 'text', text: ' ' }]
  for (const item of [null, {}, { type: 'user/message', data: event('b').data },
    { type: 'assistant/message' }, event('a'), event(''), event('b', ''), event('b', null),
    event('b', 'x'.repeat(513)), event('c', 'test\u202e'), event('b', 'x', ' '), tool]) {
    assert.equal(unit.apply(rows, item), rows)
  }
})

test('a correction replaces only the affected ID and an unknown source removes stale metadata', () => {
  const rows = fold(event('x'), event('y'))
  const next = unit.apply(rows, event('x','two'))
  assert.deepEqual(next, [['y','demo','one'],['x','demo','two']])
  assert.equal(rows[0][2], 'one')
  const unknown = event('x')
  unknown.data.message.source.kind = 'tool'
  assert.deepEqual(unit.apply(next, unknown), [['y','demo','one']])
})

test('the cap follows arrival order for numeric IDs and retains no implicit fallback', () => {
  let rows = fold(event('99999'), event('1'))
  for (let i = 2; i <= limit; i++) rows = unit.apply(rows, event(String(i)))
  assert.equal(rows.length, limit)
  assert.equal(rows[0][0], '1')
  assert.equal(rows.at(-1)[0], String(limit))
  assert.equal(rows.some(([id]) => id === '99999'), false)
})

test('checkpoint and tail replay equal full replay, without shared mutable rows', () => {
  const rows = fold(event('a'), event('b'))
  const restored = unit.stateSchema.parse(JSON.parse(JSON.stringify(rows)))
  assert.deepEqual(unit.apply(restored, event('c', 'two')), fold(event('a'), event('b'), event('c', 'two')))
  const copy = unit.wire.viewSchema.parse(rows)
  copy[0][2] = 'changed'
  assert.equal(rows[0][2], 'one')
  for (const invalid of [null, {}, [null], [['a','b']], [['a','b','c',{}]], [['a','b',true]],
    [['a','b','c'],['a','b','d']], new Array(limit+1).fill(['a','b','c'])]) {
    assert.throws(() => unit.stateSchema.parse(invalid), TypeError)
  }
})
