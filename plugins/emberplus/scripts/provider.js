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

function getOption (name, fallback) {
  const argument = process.argv.find(value => value.startsWith(`--${name}=`))
  return argument ? Number(argument.split('=')[1]) : fallback
}

const PORT = getOption('port', 9000)
const server = new EmberServer(PORT)

const counter = new N(1, new P(T.Integer, 'Counter', undefined, 0, 10, 0, A.Read))

function makeStressTree (groups, parameters) {
  const mutableParameters = []
  const children = {}

  for (let groupIndex = 1; groupIndex <= groups; groupIndex++) {
    const groupChildren = {}
    const groupName = `Group${String(groupIndex).padStart(3, '0')}`

    for (let parameterIndex = 1; parameterIndex <= parameters; parameterIndex++) {
      const parameterName = `Parameter${String(parameterIndex).padStart(3, '0')}`
      const parameter = new N(parameterIndex, new P(T.Integer, parameterName, undefined, 0, 100, 0, A.ReadWrite))
      groupChildren[parameterIndex] = parameter
      mutableParameters.push(parameter)
    }

    children[groupIndex] = new N(groupIndex, new Node(groupName), groupChildren)
  }

  return {
    tree: { 1: new N(1, new Node('Stress'), children) },
    mutableParameters
  }
}

server.onSetValue = async (node, value) => {
  console.log(`${node.contents.identifier} set to`, value)
  server.update(node, { value })
  return true
}

async function main () {
  const stress = process.argv.includes('--stress')
  const groups = Math.max(1, Math.floor(getOption('groups', 100)))
  const parametersPerGroup = Math.max(1, Math.floor(getOption('parameters', 100)))
  const updatesPerSecond = Math.max(0, Math.floor(getOption('updates-per-second', 10)))

  const smallTree = {
    1: new N(1, new Node('Mixer'), {
      1: new N(1, new P(T.Integer, 'Gain', 'Gain (dB)', 0, 120, -900, A.ReadWrite, undefined, undefined, 10)),
      2: new N(2, new P(T.Enum, 'Source', undefined, 0, undefined, undefined, A.ReadWrite, undefined, 'Camera 1\nCamera 2\nVT')),
      3: new N(3, new P(T.Boolean, 'OnAir', 'On air', false, undefined, undefined, A.ReadWrite)),
      4: new N(4, new P(T.String, 'Label', undefined, 'Studio 1', undefined, undefined, A.ReadWrite))
    }),
    2: new N(2, new Node('Status'), { 1: counter })
  }

  const stressTree = stress ? makeStressTree(groups, parametersPerGroup) : undefined
  await server.init(stress ? stressTree.tree : smallTree)

  if (stress) {
    const { mutableParameters } = stressTree
    const updateInterval = updatesPerSecond > 0 ? Math.max(1, Math.floor(1000 / updatesPerSecond)) : 0
    let nextParameter = 0

    if (updateInterval) {
      setInterval(() => {
        const parameter = mutableParameters[nextParameter]
        nextParameter = (nextParameter + 1) % mutableParameters.length
        server.update(parameter, { value: (parameter.contents.value + 1) % 101 })
      }, updateInterval)
    }

    console.log(`Stress provider: ${groups * parametersPerGroup} parameters, ${updatesPerSecond} updates/s`)
  } else {
    setInterval(() => server.update(counter, { value: (counter.contents.value + 1) % 11 }), 2000)
  }

  console.log(`Ember+ test device listening on port ${PORT}`)
}

main()
