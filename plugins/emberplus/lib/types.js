// SPDX-FileCopyrightText: 2026 Axel Boberg
//
// SPDX-License-Identifier: MIT

/**
 * @type { import('../../../api').Api }
 */
const bridge = require('bridge')

function init (htmlPath) {
  const parameterProperty = {
    name: 'Parameter',
    type: 'string',
    'ui.group': 'Ember+',
    'ui.uri': `${htmlPath}?path=inspector`
  }

  bridge.types.registerType({
    id: 'bridge.emberPlus.setValue',
    name: 'Set value',
    category: 'Ember+',
    inherits: 'bridge.types.delayable',
    properties: {
      name: {
        default: 'Set Ember+ value'
      },
      'emberPlus.path': parameterProperty,
      'emberPlus.value': {
        name: 'Value',
        type: 'string',
        'ui.group': 'Ember+',
        allowsVariables: true
      }
    }
  })

  bridge.types.registerType({
    id: 'bridge.emberPlus.trigger',
    name: 'Parameter trigger',
    category: 'Triggers',
    inherits: 'bridge.types.trigger',
    properties: {
      name: {
        default: 'Parameter trigger'
      },
      'emberPlus.path': parameterProperty,
      'emberPlus.condition': {
        name: 'Condition',
        type: 'enum',
        enum: [
          { label: 'Any change', value: 'change' },
          { label: 'Equals', value: 'equals' },
          { label: 'Does not equal', value: 'notEquals' },
          { label: 'Rises above', value: 'above' },
          { label: 'Falls below', value: 'below' }
        ],
        default: 'change',
        'ui.group': 'Ember+'
      },
      'emberPlus.compare': {
        name: 'Compare with',
        type: 'string',
        'ui.group': 'Ember+'
      }
    }
  })
}

exports.init = init
