# API documentation
Bridge provides a JavaScript api for use in plugins and their widgets. 

## Table of contents  
- [Getting started](#getting-started)
- [Styling](#styling)
- [Commands](#commands)
- [Events](#events)
  - [Available events](#available-events)
- [State](#state)
- [Secrets](#secrets)
- [Server](#server)
- [Widgets](#widgets)
- [Settings](#settings)
- [Types](#types)
- [Items](#items)
- [Client](#client)
  - [Clipboard](#clipboard)
- [Variables](#variables)
- [Keyboard shortcuts](#keyboard-shortcuts)
- [System](#system)
- [Messages](#messages)
- [UI](#ui)
  - [Context menus](#context-menus)
- [Time](#time)

## Getting started  
The api is available for plugins and widgets running in either the main process or browser processes of Bridge and can be included as follows. The module will be provided by Bridge at runtime.

### Using CommonJS
`const bridge = require('bridge')`

### Using ES6 imports
**Note: ES6 modules must be transpiled to CommonJS**  
`import bridge from 'bridge'`

## Commands  
Commands are a way of interacting with Bridge and other plugins. They are a form of RPC. Any data returned from a command handler will be returned as a Promise to `executeCommand`.

### `bridge.commands.registerCommand(id, handler[, returns])`  `bridge.commands.registerCommand(id, handler, metadata[, returns])`
Register a new command

This is a global operation as commands can only be registered once per workspace. Therefore, prefer registering commands in your plugin's main process.

The third argument is either a boolean `returns`, indicating whether the handler returns a value (defaults to `true`), or a `metadata` object. When `metadata` is provided, `returns` becomes the fourth argument.

#### Metadata
Metadata describes a command to other consumers, such as the agent plugin, which discovers commands through `commands.listCommands`.

| Key | Type | Description |
| --- | ---- | ----------- |
| `label` | `string` | A short, human-readable name for the command, shown in the palette. Defaults to an empty string, in which case the id is shown |
| `description` | `string` | A short description of what the command does, defaults to an empty string |
| `args` | `object` | A [JSON schema](https://json-schema.org) describing the array of positional arguments, see the example below |
| `exposed` | `boolean` | Whether the command is listed by `commands.listCommands`, defaults to `false` |
| `withContext` | `boolean` | Pass server-provided caller context as the handler's first argument, defaults to `false` |

Commands are not exposed unless `exposed` is explicitly set to `true`.

```javascript
import bridge from 'bridge'

bridge.commands.registerCommand('my-plugin.addTarget', addTarget, {
  label: 'Add target',
  description: 'Add a new target. Returns the id of the target',
  args: {
    type: 'array',
    prefixItems: [
      {
        type: 'object',
        properties: {
          name: { type: 'string' },
          port: { type: 'number' }
        },
        required: ['name', 'port']
      }
    ],
    minItems: 1,
    maxItems: 1
  },
  exposed: true,
  withContext: false
})
```

With `withContext: true`, the handler receives a context object before its command arguments:

```javascript
bridge.commands.registerCommand('my-plugin.inspect', (context, value) => {
  console.log(context.caller, value)
}, { withContext: true })
```

The context contains the server-provided `caller` when available. Its `instanceId` identifies the socket or plugin worker, and its `type` identifies whether the caller is a client or plugin.

### `bridge.commands.executeCommand('commands.listCommands'): Promise<{ id, label, description, args }[]>`
List all commands registered with `exposed: true`. Commands without metadata are never included.

### `bridge.commands.executeCommand(id[, ...parameters]): Promise<unknown>`
Execute a command

### `bridge.commands.removeCommand(id)`
Unregister a command


## Events
Events are similar to commands however multiple handlers can listen for one event and they cannot return any data to the caller. 

Events are useful when listening for global operations such as state updates or play states. Such as:

```javascript
import bridge from 'bridge'

bridge.events.on('item.play', item => {
  console.log('Item', item, 'is now playing')
  // React to the event
})

bridge.events.on('item.stop', item => {
  console.log('Item', item, 'is now stopped')
  // React to the event
})
```

### Available events
| Event | Description | Availability |
| ----- | ----------- | ------------ |
| `state.change` | Emitted every time the remote state changes | Everywhere |
| `item.play` | Emitted when an item is played, after an optional delay | Everywhere |
| `item.stop` | Emitted when an item is stopped | Everywhere |
| `item.end` | Emitted when an item ends, this will not trigger when an item is stopped | Everywhere |
| `item.change` | Emitted when an item data is applied to an item using the item.apply api, this can be used to react to item changes | Everywhere |
| `shortcuts.change` | Emitted after a shortcut or its override is registered or removed | Everywhere |
| `shortcut` | Emitted when a shortcut is triggered | Browser |
| `selection` | Emitted when the selection of the current client changes | Browser |
| `ui.contextMenu.open` | A context menu was opened | Browser |
| `ui.contextMenu.close` | A context menu was closed | Browser |

### `bridge.events.emit(event, ...parameters)`
Emit an event with or without any data

### `bridge.events.emitLocally(event, ...parameters)`
Emit an event with or without any data but only to handlers registered in the local context  
Events emitted this way will not reach other processes

### `bridge.events.on(event, handler)`
Listen for an event

### `bridge.events.once(event, handler)`
Listen for an event but only fire the handler once

### `bridge.events.off(event, handler)`
Remove a listener for an event

## State
The state is a shared object representing the workspace, this is used to render the UI as well as keeping track of settings

### `bridge.state.apply(set|sets)`  `bridge.state.apply(path, set)`
Apply an object to the state using a deep apply algorithm. Listeners for the event `state.change` will be immediately called.

**Note**  
Plugins have full access to the state and it's your responsibility as a developer to not overwrite any data needed for Bridge or other plugins. Each plugin have a reserved path (`plugins.plugin-name`) where data can be stored without impacting other plugins. 

It's encouraged to abstract state operations behind custom commands in order to minimize the risk of doing unwanted operations and for better readability.

**Operations**  
Some special operations are available apart from adding data. Most of these can be replicated with logic in your plugin, however, utilizing them usually results in less data being sent between processes and will contribute to a faster end product.

Operation | Example | Description
--- | --- | ---
`-` | `{key: 'new value'}` | Set a key to a new value
`$delete` | `{key: {$delete: true}}` | Delete a key completely, works for both objects and arrays
`$replace` | `{myArr: {$replace: ['new', 'values']}}` | Replace a value without trying to merge this key any deeper, this is useful for replacing complete arrays
`$insert` | `{myArr: {$insert: 'my new value', $index: 2}}` | Insert a value at an index in an array - items will be pushed back and not deleted, this is using a splice operation under the hood
`$push` | `{myArr: {$push: ['foo', 'bar']}}` | Merge an array with an already existing array by pushing all new values to the current array's tail
`$invert` | `{myBoolean: {$invert: true}}` | Inverts the current value at the key as if it was a boolean such that the new value is `!oldValue`

**Example usage**
```javascript
import bridge from 'bridge'

/*
Apply an object { "foo": "bar" } to
the path of my-plugin
*/
bridge.state.apply({
  plugins: {
    'my-plugin': {
      foo: 'bar'
    }
  }
})

/*
Apply multiple objects in the same call.
Operations are guaranteed to be executed in order.

The following call will add { "baz": "qux" } to the plugin object and immediately remove it before notifying listeners that the state was changed.
*/
bridge.state.apply([
  {
    plugins: {
      'my-plugin': {
        baz: 'qux'
      }
    }
  }, {
    plugins: {
      'my-plugin': {
        baz: { $delete: true }
      }
    }
  }
])
```

### `bridge.state.get([path]): Promise<any>`  
Get the current state directly from the main process. The only argument is an optional dot-notation path specifying the part of the state to be returned. If omitted, the whole state will be returned. Calling this function may also update the local representation of the state.

**Example usage**
```javascript
import bridge from 'bridge'

/*
Getting the full state will also update the local state representation
*/
const fullState = await bridge.state.get()

/*
Partial calls does not update the local state representation
*/
const myPlugin = await bridge.state.get('plugins.my-plugin')
```

### `bridge.state.getLocalState(): any?`  
Get the full local state without going to the main process. This is useful for rendering the UI and for places where async operations aren't possible.

**Example usage**
```javascript
import bridge from 'bridge'

/*
emptyState will be undefined as the state has
not yet been fetched from the main process
*/
const emptyState = bridge.state.getLocalState()

/*
fullState will contain the full and
updated state as it was just fetched
*/
await bridge.state.get()
const fullState = bridge.state.getLocalState()
```

## Secrets
Plugin backends can store string secrets separately from shared state. Each plugin has its own namespace, derived from its host-created plugin context. The current policy allows a plugin to read, write, and delete its own secrets; it does not support sharing secrets between plugins.

```javascript
await bridge.secrets.set('api-key', 'example-secret')
const apiKey = await bridge.secrets.get('api-key')
await bridge.secrets.delete('api-key')
```

`get` returns `undefined` if the secret does not exist. These methods are not available in widgets or browser code. Secrets are not part of project files and may not be readable on another machine or OS account.

## Server
The server api provides methods for serving files through Bridge's internal web server. This allows the frontend to load static resources even when running as a server deployment. It's often used together with [widgets](#widgets).

### `bridge.server.serveFile(filePath): Promise<String>`
Serve a file through the web server. Returns a Promise resolving to the path of the file as it should be requested from the server.

### `bridge.server.serveString(string): Promise<String>`
Serve a string as a file throught the web server. Returns a Promise resolving to the path of the file as it should be requested from the server.

### `bridge.server.unserve(id)`
Stop serving a file by its id

## Widgets
Widgets are web views controlled by plugins. They can provide additional functionality to the UI.

### `bridge.widgets.registerWidget(spec)`
Register a new widget, it will immediately be made available in the UI

```javascript
import bridge from 'bridge'

bridge.widgets.registerWidget({
  id: 'myplugin.widget',
  name: 'My widget',
  uri: '/server/id-of-widget-entry',
  description: 'A widget meant for demo purposes',
  supportsFloat: true
})
```

## Settings  
Settings are controls bound to a specific property in the shared state that appear under the plugins section in the settings menu.

There are several types of inputs available for settings. A setting and its type is declared through the [setting definition](/lib/schemas/setting.schema.json).

### `bridge.settings.registerSetting(specification): Promise<Boolean>`
Register a new setting definition to a group name, that is the name that will appear in the settings panel's navigation.

## Types  
Types are blueprints for items, they can be created and extended using the `contributes` property of your plugin manifest.

```js
...in package.json

"contributes": {
  "types": [
    {
      /*
      The type id must be globally unique
      */
      "id": "my-plugin.types.my-type",
      "name": "My type",
      "category": "My plugin",

      /*
      Inherit properties from
      another type
      */
      "inherits": "bridge.types.media",
      "properties": {

        /*
        The property key must be globally unique and will
        be used as the binding point for the value

        It can, but is not required to be,
        a dot-notation path

        The key my-plugin.my-property will result
        in the value being bound to item.data.my-plugin.my-property
        */
        "my-plugin.my-property": {
          "name": "My property",
          "type": "string",
          "default": "A default value",

          /*
          Whether or not to allow variables,
          setting this to true will replace
          any variable string in the property's
          value with the variable value on play

          Defaults to false
          */
          "allowsVariables": true,

          /*
          All properties with the same group
          will be shown together in the
          inspector
          */
          "ui.group": "My plugin",

          /*
          Set to true to signal that widgets should show this
          information when presenting the item, such as the rundown

          Defaults to false
          */
          "ui.readable": true
        },

        /*
        Plugins can can provide their own
        inputs in the form of an inspector
        widget using 'ui.uri'.

        Note that using a custom inspector widget makes you
        responsible for rendering both the UI as well as
        binding the input to the state.

        It's most often preferred to use
        the functional api when registering
        a type with 'ui.uri' as you can then
        calculate the path.
        */
        "my-plugin.my-second-property": {
          "name": "My second property",
          "type": "string",
          "ui.uri": "/path/to/custom/input"
        }
      }
    }
  ]
}
```

### `bridge.types.getType(id): Promise<TypeSpec>`
Render a full type specification from its id

### `bridge.types.registerType(spec): Promise<Boolean>`
Register a type

## Items
Items are playable objects containing the metadata of a certain type.

### `bridge.items.createItem(typeId[, initialData]): Promise<String>`
Create a new item of a specific type, its id will be returned as a promise.

### `bridge.items.applyItem(id, item)`  
Perform an apply operation to an item by its id - this can be seen as a save, or update, method for an item.

### `bridge.items.getItem(id): Promise<any>`  
Get an item by its id.

### `bridge.items.getLocalItem(id): any`  
Get an item from the local state representation by its id. This is useful when rendering the UI although it is not guaranteed to be up-to-date with the main process.

### `bridge.items.deleteItem(id)`  
Delete an item by its id.

### `bridge.items.playItem(id[, opts]): Promise<Void>`
Play an item and set its state to `playing`.

| Option | Type | Description |
| ------ | ---- | ----------- |
| `immediate` | `boolean` | Skip any `delay` set on the item and play it immediately |

### `bridge.items.getEffectiveDuration(item): number`
Get the effective playback duration of an item in milliseconds, taking `data.inPoint` and `data.outPoint` into account.

Falls back to `data.duration` when trim points are not set, so items without `inPoint`/`outPoint` behave exactly as before.

| Property | Type | Description |
| -------- | ---- | ----------- |
| `data.duration` | `number` | Total source media length in milliseconds |
| `data.inPoint` | `number` | Start offset into the source media in milliseconds (defaults to `0`) |
| `data.outPoint` | `number` | End offset into the source media in milliseconds (defaults to `data.duration`) |

**Example**
```javascript
const item = await bridge.items.getItem('6jI2')
const playbackDuration = bridge.items.getEffectiveDuration(item)
// For an item with duration=10000, inPoint=2000, outPoint=7000 → returns 5000
```

### `bridge.items.stopItem(id): Promise<Void>`
Stop an item and set its state to `stopped`.

### `bridge.items.abortItem(id): Promise<Void>`
Silently abort an item that's currently scheduled or running.
This will prevent any onEnd-actions to fire.

### `bridge.items.applyIssue(itemId, issueId, issueSpec): Promise<Void>`  
Add an issue to an item.

**Example**
```javascript
bridge.items.applyIssue('6jI2', 'myIssue', {
  description: 'Item is incorrectly configured'
})
```

### `bridge.items.removeIssue(itemId, issueId): Promise<Void>`  
Remove an issue from an item

**Example**
```javascript
bridge.items.removeIssue('6jI2', 'myIssue')
```

### `bridge.items.renderValue(itemId, path): Promise<String | any | undefined>`  
Render a specific value for an item.

## Client  
**The client api between the renerer and main processes**  
Control aspects of clients

### `bridge.client.awaitIdentity(): Promise<String>`  
**Only available within the render process**  
Await the current identity to be set, will return as soon as the identity is set or immediately if it's already set

### `bridge.client.getIdentity(): String?`  
**Only available within the render process**  
Get the client's identity as set by the host app. This may be undefined if it has not yet been set. It's useful for manually getting client parameters if optimizing queries to the state.

### `bridge.client.selection.setSelection(itemIds[, state])`  
**Only available within the render process**  
Select one or multiple items, will clear the current selection.

A state object can be included which will be forwarded to event handlers of the `selection` event, currently only in the browser process. The state object looks like the following, where caller is the identity of the component that set the selection, which is useful for determining behaviour for listeners.

```javascript
{
  caller: String
}
```

### `bridge.client.selection.addSelection(itemId|itemIds)`  
**Only available within the render process**  
Add one or more items to the selecton by their ids.

### `bridge.client.selection.subtractSelection(itemId|itemIds)`  
**Only available within the render process**  
Subtract one or more items to the selecton by their ids.

### `bridge.client.selection.isSelected(itemId): Promise<Boolean>`  
**Only available within the render process**  
Check whether or not an item is selected by the current client.  

### `bridge.client.selection.clearSelection()`  
**Only available within the render process**  
Clear the current selection

### `bridge.client.selection.getSelection(): Promise<String[]>`  
**Only available within the render process**  
Get the current selection

### `bridge.client.openExternalUrl(string): Promise<void>`  
**Only available within the render process**  
Open an URL in a new browser tab, if called from Electron the default browser will open

### `bridge.client.selection.getSelection(connectionId): Promise<String[]>`  
**Only available within main processes**  
Get the current selection of a connection by its id  

### `bridge.client.setRole(id, role)`   
Set the role of a specified connection, if assigning the main role to a connection, any other main connection will be denoted to a satellite 

### `bridge.client.getAllConnections(): Promise<Connection[]>`  
Get an array of all current connections  

### `bridge.client.getAllConnectionsByRole(role): Promise<Connection[]>`  
Get an array of all current connections with a specific role

### Clipboard

**Note: this API is only available in widgets (browser process)**

#### `bridge.client.clipboard.writeText(string): Promise.<any?>`
Write a string to the clipboard

#### `bridge.client.clipboard.readJson(): Promise<object?>`
Retrieve the contents of the clipboard as an object

#### `bridge.client.clipboard.readText(): Promise<object?>`
Retrieve the contents of the clipboard as a string

## Variables

### `bridge.variables.stringContainsVariable(string): Boolean`   
Check whether or not a string contains at least one variable

### `bridge.variables.setVariable(key, value): Promise.<void>`   
Set a variable to a value

### `bridge.variables.getVariable(key): Promise.<any>`   
Get a variable's value

### `bridge.variables.getAllVariables(key): Promise.<any>`   
Get the values for all variables

## Keyboard shortcuts  
Keyboard shortcuts SHOULD be registered with the API to give the user an index of which commands are available.
Shortcut triggers can be overridden by the user in the settings panel.

### Listening to keyboard shortcuts
Listen to a registered shortcut by subscribing to the `shortcut` event.  
When triggered the action will be provided as the listeners first argument as such:

**Note: The shortcut event will ONLY be fired inside widgets, not in the plugin's main script.**

```javascript
import bridge from 'bridge'

bridge.events.on('shortcut', action => {
  /*
  It's your responibility to abort actions if they're not
  expected to be triggered if the widget isn't in focus

  Check the `bridgeFrameHasFocus` property on the window
  object before reacting to the action
  */
  if (!window.bridgeFrameHasFocus) {
    return
  }

  console.log('Shortcut was triggered for action:', action)
  // React to action
})
```

### Registering a shortcut using `contributes`
A shortcut can be registered using `contributes.shortcuts` in a plugin's `package.json`.
The field should be set to an array of shortcut-specification objects. Such as:

```json
{
  "name": "my-plugin",
  "version": "1.0.0",
  "description": "",
  "engines": {
    "bridge": "^0.0.1"
  },
  "contributes": {
    "shortcuts": [
      {
        "id": "bridge.shortcuts.play",
        "action": "play",
        "description": "My custom shortcut",
        "trigger": ["Shift", "A"]
      },
      {
        "id": "bridge.shortcuts.stop",
        "action": "stop",
        "description": "My second custom shortcut",
        "trigger": ["Shift", "B"]
      }
    ]
  }
}
```

### `bridge.shortcuts.registerShortcut(spec)`
Register a new keyboard shortcut using a shortcut specification.  
See the [shortcut schema](/lib/schemas/shortcuts.schema.json) for available keys to use as triggers.

```javascript
import bridge from 'bridge'

bridge.shortcuts.registerShortcut({
  id: 'myPlugin.shortcuts.myShortcut',
  action: 'myPlugin.myAction',
  description: 'Trigger my command',
  trigger: ['Shift', 'CommandOrControl', 'A']
})
```

### `bridge.shortcuts.getClientSpecificTriggerString(id): String`
Get a registered shortcut's trigger as a display string for the current client, including any shortcut override. Returns an empty string when the shortcut or its trigger is unavailable. This method is available in browser clients only.

```javascript
import bridge from 'bridge'

const label = bridge.shortcuts.getClientSpecificTriggerString('bridge.rundown.search')
// For the default trigger: '⌘F' on macOS, 'Ctrl+F' on Windows
```

## System  

### `bridge.system.getVersion(): Promise.<String>`
Get the system version, that is, the release version of Bridge currently in use

```javascript
import bridge from 'bridge'

const version = await bridge.system.getVersion()
// version = '1.0.0'
```

## Messages  
Status messages can be shown to notify the user of background activity. Use wisely and sparingly to avoid spamming the user.

Text, success, and warning message specifications accept `local: true` to show a message only in the current client, and `force: true` to show it even when messages are hidden. Both default to `false`.

### `bridge.messages.createTextMessage(spec): void`
Create a simple text message

```javascript
import bridge from 'bridge'

bridge.messages.createTextMessage({
  text: 'MyPlugin: My message',
  ttl: 5000 // Default, optional, hides the message after 5s
})
```

### `bridge.messages.createSuccessMessage(spec): void`
Create a success message, such that a background activity succeeded

```javascript
import bridge from 'bridge'

bridge.messages.createSuccessMessage({
  text: 'MyPlugin: My success message',
  ttl: 5000 // Default, optional, hides the message after 5s
})
```

### `bridge.messages.createWarningMessage(spec): void`
Create a warning message

```javascript
import bridge from 'bridge'

bridge.messages.createWarningMessage({
  text: 'MyPlugin: My warning',
  ttl: 5000 // Default, optional, hides the message after 5s
})
```

## UI

### Context menus

**Note: this API is only available in widgets (browser process)**

#### `bridge.ui.contextMenu.open(spec, opts): void`
Open a context menu at the screen x and screen y position specified in the options object

This api is designed to be used together with the native contextmenu event

Opening a context menu while there's already one open will automatically close the first one

```javascript
import bridge from 'bridge'

/*
Define items and
their actions
*/
const spec = [
  {
    {
      type: 'item',
      label: 'My first item',
      onClick: () => {} // Do something when the item is activated
    },
    { type: 'divider' },
    {
      type: 'item',
      label: 'My submenu',
      children: [
        {
          type: 'item',
          label: 'Another item',
          onClick: () => {}
        },
        {
          type: 'item',
          label: 'A third item',
          onClick: () => {}
        }
      ]
    }
  }
]

window.addEventListener('contextmenu', e => {
  bridge.ui.contextMenu.open(spec, {
    searchable: true // Optional, defaults to false, whether or not to show a search field and allow the user to search for any items in the menu,

    // Coordinates must be required either by
    // 1. Auto populating coordinates (recommended)
    ...bridge.ui.contextMenu.getPositionFromEvent(e),

    // 2. Manually defining coordinates
    y: 10, 
    x: 10
  })
})
```

**Tip!**  
Use the `ui.contextMenu.close` and `ui.contextMenu.open` events to act when a menu is closed or opened by the user or the system

```javascript
import bridge from 'bridge'

bridge.events.on('ui.contextMenu.close', () => {
  // Do something when the context menu closed
})

bridge.events.on('ui.contextMenu.open', () => {
  // Do something when the context menu opened
})
```

#### `bridge.ui.contextMenu.close(): void`
Close any opened context menus, this does not need to be called as a response to the `ui.contextMenu.close` event but is to be used should you, the developer, want to close the menu programatically

```javascript
import bridge from 'bridge'
bridge.ui.contextMenu.close()
```

## Time  

### `bridge.time.now(): Promise.<number>`
Get the current server time, consider this a replacement for Date.now().
This function compensates for roundtrip latency and local clock drift.

```javascript
import bridge from 'bridge'
const now = await bridge.time.now()
```