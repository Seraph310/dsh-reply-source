// Local deterministic responses for the integration test. No model credentials.
import { LlmAdapter } from '@deepseek-ai/dsh-llm'
export const name = 'reply-source-fixture'
export const inject = ['llm']
class Sample extends LlmAdapter {
  providerInfo(provider) { return { id: provider, name: 'Demo' } }
  async listModels(provider) {
    return [
      ['willow-mini', 'Willow Mini'],
      ['cedar-pro', 'Cedar Pro'],
      ['example-lab/long-name-with-multiple-segments-for-layout-and-ellipsis', 'Long model'],
    ].map(([id, name]) => ({ provider, id, name, inputModalities: ['text'] }))
  }
  async resolveModel(provider, id) {
    const model = (await this.listModels(provider)).find(item => item.id === id)
    return { ...model, context: { contextWindow: 256000 } }
  }
  async * stream(options) {
    const text = options.model === 'cedar-pro'
      ? '“海上生明月，天涯共此时。”  —— 张九龄《望月怀远》'
      : '“明月松间照，清泉石上流。”  —— 王维《山居秋暝》'
    yield { type: 'block-start', index: 0, blockType: 'text' }
    yield { type: 'text-delta', index: 0, text }
    yield { type: 'block-end', index: 0, block: { type: 'text', text } }
    yield { type: 'finish', reason: { kind: 'stop' } }
  }
}
export function apply(ctx) { ctx.llm.registerAdapter(['demo'], new Sample()) }
