const { expect: expectResult, jest: jestMock, test: it } = require('@jest/globals')

jestMock.mock('openai', () => jestMock.fn().mockImplementation(() => ({
  models: {
    list: async function * () {
      yield { id: 'gpt-6.2' }
      yield { id: 'o5' }
      yield { id: 'ft:gpt-6.2-custom' }
      yield { id: 'gpt-4o-realtime-preview' }
      yield { id: 'gpt-image-1' }
      yield { id: 'text-embedding-3-small' }
      yield { id: 'gpt-4o-mini-tts' }
      yield { id: 'gpt-4o-search-preview' }
    }
  }
})))

const OpenAIModel = require('./OpenAIModel')

it('lists general-purpose GPT and o-series models, excluding specialized models', async () => {
  const model = new OpenAIModel()
  await model.initialize({ openai: { apiKey: 'test-key' } })

  await expectResult(model.listModels()).resolves.toEqual([
    { id: 'gpt-6.2', name: 'gpt-6.2' },
    { id: 'o5', name: 'o5' },
    { id: 'ft:gpt-6.2-custom', name: 'ft:gpt-6.2-custom' }
  ])
})
