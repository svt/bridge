jest.mock('../Icon', () => ({ Icon: () => null }))
jest.mock('./style.css', () => ({}))

const { SessionList } = require('./index')

test('shows an empty state when there are no sessions', () => {
  const list = SessionList({ sessions: [] })
  expect(list.props.children[0].props.children).toBe('No sessions yet')
})

test('selects and deletes the chosen session', () => {
  const session = { id: 'one', title: 'Rundown review' }
  const onSelect = jest.fn()
  const onDelete = jest.fn()
  const list = SessionList({ sessions: [session], onSelect, onDelete })
  const row = list.props.children[1][0]
  const [selectButton, deleteButton] = row.props.children

  expect(selectButton.props.children).toBe(session.title)
  selectButton.props.onClick()
  deleteButton.props.onClick()
  expect(onSelect).toHaveBeenCalledWith(session)
  expect(onDelete).toHaveBeenCalledWith(session)
})