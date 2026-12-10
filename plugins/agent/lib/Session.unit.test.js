const mockCallTool = jest.fn()

jest.mock('@modelcontextprotocol/sdk/client', () => ({
  Client: jest.fn().mockImplementation(() => ({
    connect: jest.fn(),
    close: jest.fn(),
    listTools: jest.fn(async () => ({ tools: [{ name: 'change', inputSchema: {} }] })),
    callTool: mockCallTool
  }))
}))

const Session = require('./Session')

test('does not execute a tool after its session is terminated during approval', async () => {
  const session = new Session()
  await session.addClient('bridge', {})
  session.setModel({ query: jest.fn(async () => ({ content: [{ type: 'tool_use', name: 'bridge_change', arguments: {} }] })) })
  let resolveApproval
  let notifyApproval
  const approvalStarted = new Promise(resolve => { notifyApproval = resolve })
  const query = session.query({ text: 'Change something' }, () => {
    notifyApproval()
    return new Promise(resolve => { resolveApproval = resolve })
  })
  await approvalStarted
  await session.terminate()
  resolveApproval(true)
  await query
  expect(mockCallTool).not.toHaveBeenCalled()
})