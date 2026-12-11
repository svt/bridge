const React = require('react')
const { renderToStaticMarkup } = require('react-dom/server')

jest.mock('../ChatMessage', () => ({ ChatMessage: ({ text }) => require('react').createElement('p', null, `message: ${text}`) }))
jest.mock('../ChatMessageToolUse', () => ({ ChatMessageToolUse: ({ text }) => require('react').createElement('p', null, `tool: ${text}`) }))
jest.mock('../ChatInteractionConfirm', () => ({ ChatInteractionConfirm: ({ text }) => require('react').createElement('p', null, `approval: ${text}`) }))
jest.mock('../ChatLoading', () => ({ ChatLoading: () => require('react').createElement('p', null, 'loading') }))

const { ChatConversation } = require('./index')

test('renders messages and tool approvals using the shared components', () => {
  const html = renderToStaticMarkup(React.createElement(ChatConversation, {
    busy: true,
    messages: [
      { id: 'one', type: 'user', text: 'Question' },
      { id: 'two', type: 'toolUse', text: 'Reading items' },
      { id: 'three', type: 'confirm', text: 'Allow?' }
    ]
  }))

  expect(html).toContain('message: Question')
  expect(html).toContain('tool: Reading items')
  expect(html).toContain('approval: Allow?')
  expect(html).not.toContain('loading')
})

test('renders the loading state once approval has been answered', () => {
  const html = renderToStaticMarkup(React.createElement(ChatConversation, {
    busy: true,
    messages: [{ id: 'one', type: 'confirm', text: 'Allow?', approved: true }]
  }))

  expect(html).toContain('loading')
})