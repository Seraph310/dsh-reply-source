import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { definition } from '../host.js'

const script = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url)))
const slot = 'conversation.chat.assistant-actions'

function load() {
  let plugin
  runInNewContext(script, { window: { __ModuleLoader__: { load({ id, factory }) {
    assert.equal(id, pkg.name)
    plugin = factory(dep => {
      assert.equal(dep, 'react')
      return { createElement: (type, props, ...children) =>
        typeof type === 'function' ? type(props) : { type, props, children } }
    })
  } } } })
  return plugin
}

function render() {
  let component
  const plugin = load()
  assert.deepEqual([...plugin.inject], ['slots'])
  plugin.apply({ slots: {
    inject(key, register) { assert.equal(key, slot); register() },
    register(entry, view) {
      assert.equal(entry.name, slot)
      assert.equal(entry.id, pkg.name)
      component = view
    },
  } })
  return (id, rows) => component({ messageId: id, useProjection(key) {
    assert.equal(key, definition().key)
    return rows
  } })
}

test('mixed replies and separate session views never inherit the active model', () => {
  const badge = render()
  const rows = [['a', 'first', 'x'], ['b', 'second', 'y']]
  assert.equal(badge('a', rows).props.title, 'first/x')
  assert.equal(badge('b', rows).props.title, 'second/y')
  assert.equal(badge('a', [['a', 'child', 'z']]).props.title, 'child/z')
  assert.equal(badge('a', rows).props.title, 'first/x')
  assert.equal(badge('unknown', rows), null)
  assert.equal(badge('constructor', rows), null)
  assert.equal(badge('__proto__', [['__proto__','demo','model']]).props.title, 'demo/model')
})

test('render full text nodes and a hover title, including model paths and markup-like names', () => {
  const badge = render()
  const model = 'lab/' + 'ab'.repeat(64) + '<test>'
  const el = badge('a', [['a','gateway',model]])
  assert.equal(el.type, 'span')
  assert.equal(el.props.title, 'gateway/' + model)
  assert.equal(el.children.map(child => child.children[0]).join(''), el.props.title)
  assert.equal(el.children[2].props.style.textOverflow, 'ellipsis')
  assert.equal(el.props.style.minWidth, 0)
})

test('unsupported APIs or an unavailable view contribute no content', () => {
  runInNewContext(script, { window: {} })
  load().apply({ slots: {} })
  load().apply({ slots: { inject(_, cb) { cb() }, register(_, view) {
    assert.equal(view({messageId: 'a'}), null)
    assert.equal(view({useProjection() { throw Error('unexpected read') }}), null)
  } } })
  const badge = render()
  for (const data of [null, undefined, {}, [], [null], [['a','x']], [['a','x',true]]]) {
    assert.equal(badge('a', data), null)
  }
})

test('bundle and translated metadata are included in the published files', () => {
  assert.equal(pkg.dsh.bundle.patch, pkg.exports['./cordis.patch.yml'])
  assert.equal(pkg.icon, pkg.exports['./icon'])
  for (const path of [pkg.main, pkg.exports['./client'], pkg.icon, pkg.dsh.bundle.patch]) {
    assert.ok(pkg.files.includes(path.slice(2)))
    assert.ok(readFileSync(new URL('../' + path, import.meta.url)).length > 30)
  }
  for (const lang of ['zh', 'en', 'ja', 'de', 'es', 'fr', 'pt', 'ru']) {
    const { meta } = JSON.parse(readFileSync(new URL('../locale/' + lang + '.json', import.meta.url)))
    assert.ok(meta.title && meta.description)
  }
})
