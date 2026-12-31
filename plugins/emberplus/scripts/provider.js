// SPDX-FileCopyrightText: 2026 Axel Boberg
//
// SPDX-License-Identifier: MIT

/**
 * @description
 * A simulated Ember+ device for manual testing,
 * run with: node plugins/emberplus/scripts/provider.js
 */

const { EmberServer, Model } = require('emberplus-connection')
const { NumberedTreeNodeImpl: N, EmberNodeImpl: Node, ParameterImpl: P, ParameterType: T, ParameterAccess: A } = Model

const PORT = 9000
const server = new EmberServer(PORT)

const counter = new N(1, new P(T.Integer, 'Counter', undefined, 0, 10, 0, A.Read))

server.onSetValue = async (node, value) => {
  console.log(`${node.contents.identifier} set to`, value)
  server.update(node, { value })
  return true
}

async function main () {
  await server.init({
    1: new N(1, new Node('Mixer'), {
      1: new N(1, new P(T.Integer, 'Gain', 'Gain (dB)', 0, 120, -900, A.ReadWrite, undefined, undefined, 10)),
      2: new N(2, new P(T.Enum, 'Source', undefined, 0, undefined, undefined, A.ReadWrite, undefined, 'Camera 1\nCamera 2\nVT')),
      3: new N(3, new P(T.Boolean, 'OnAir', 'On air', false, undefined, undefined, A.ReadWrite)),
      4: new N(4, new P(T.String, 'Label', undefined, 'Studio 1', undefined, undefined, A.ReadWrite))
    }),
    2: new N(2, new Node('Status'), { 1: counter })
  })

  // Counts 0-10 so that triggers have something to react to
  setInterval(() => server.update(counter, { value: (counter.contents.value + 1) % 11 }), 2000)

  console.log(`Ember+ test device listening on port ${PORT}`)
}

main()
