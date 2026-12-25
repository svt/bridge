// SPDX-FileCopyrightText: 2023 Sveriges Television AB
//
// SPDX-License-Identifier: MIT

require('./variables')

const DIController = require('../shared/DIController')
const types = require('./types')

test('merge properties', () => {
  const typeAProperties = {
    foo: {
      type: 'string',
      default: 'bar'
    },
    bar: {
      type: 'number',
      default: 2
    }
  }

  const typeBProperties = {
    foo: {
      default: 'baz'
    },
    qux: {
      type: 'string',
      default: 'foo'
    }
  }

  expect(types.mergeProperties(typeAProperties, typeBProperties)).toMatchObject({
    foo: {
      type: 'string',
      default: 'baz'
    },
    bar: {
      type: 'number',
      default: 2
    },
    qux: {
      type: 'string',
      default: 'foo'
    }
  })
})

test('inherited timing properties retain expression opt-in', () => {
  const manifest = require('../plugins/types/package.json')
  const definitions = manifest.contributes.types
  const duration = definitions.find(definition => definition.id === 'bridge.types.duration')
  const trimmable = definitions.find(definition => definition.id === 'bridge.types.trimmable')
  const properties = types.mergeProperties(duration.properties, trimmable.properties)

  expect(properties.duration['ui.expressionByDefault']).toBe(true)
  expect(properties.inPoint['ui.expressionByDefault']).toBe(true)
  expect(properties.outPoint['ui.expressionByDefault']).toBe(true)
})
