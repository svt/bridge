const { randomUUID } = require('crypto')

class SessionManager {
  #sessions = new Map()
  #createSession

  constructor (createSession) {
    this.#createSession = createSession
  }

  async create () {
    const session = {
      id: randomUUID(),
      title: 'New chat',
      createdAt: Date.now(),
      updatedAt: Date.now(),
      messages: [],
      busy: false,
      pendingApproval: undefined,
      agent: await this.#createSession()
    }
    this.#sessions.set(session.id, session)
    return session
  }

  get (id) {
    return this.#sessions.get(id)
  }

  list () {
    return [...this.#sessions.values()].sort((first, second) => second.updatedAt - first.updatedAt)
  }

  async remove (id) {
    const session = this.#sessions.get(id)
    if (!session) return false
    this.#sessions.delete(id)
    if (session.pendingApproval) session.pendingApproval.resolve(false)
    await session.agent.terminate()
    return true
  }

  async terminate () {
    await Promise.all([...this.#sessions.keys()].map(id => this.remove(id)))
  }
}

module.exports = SessionManager
