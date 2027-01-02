# Changelog

## 1.0.4 – [UNRELEASED]
### Added
- The ability to duplicate tabs
- A switch to deactivate individual Caspar servers
- Support for file storage within project files
- An image widget for displaying static images within the interface
- The ability to mark properties as required within type definitions and subsequent warnings
- Metadata to commands
- The ability for agents to read and execute commands
- Commands can now be run from the palette
- The ability to import legacy Caspar CG rundowns
- Search in rundowns
- Implemented a more user friendly SMPTE timecode input component in the inspector
- A new segmented input option for enums in the inspector
- The ability to change input controls for a specific type using ui.control
- The palette can now interact directly with the agent
- The ability to have multiple sessions in the agent
- The agent can now modify layouts
- A secrets api
- A shortcut for loading caspar media in the foreground, defaulting to using 'F3'
- Add support for expressions in time inputs
- Logs are now written to files on disk
- Utility commands for logging
- Allow timecode to be captured to triggers through the time widget
- Shortcut hints to buttons and context menus
- Initial support for Ember+
### Changed
- Updated dependencies
- Updated to Electron 45
- Redesigned the play and stop buttons
### Fixed
- An issue where tab names could overflow
- An issue where duplicated tabs would get ids of an invalid type
- An issue where context menu items got stuck in a hover state when selected with tab
- An issue where events were not cleaned up after plugin contexts were removed

## 1.0.3
### Added
- A browser widget for custom embeds
- A monospace font (JetBrains Mono) is now bundled with the app
- The ability to create triggers for an item from the context menu
- The ability to limit compatibility with OSes for plugins
### Changed
- Improved stability and UX of the agent plugin
- Improved UX in the OSC log widget
- Text in the OSC log widget can now be selected and copied
- The palette is now an input field directly in the header
- The timecode plugin will not show up on Windows
- Updated dependencies
### Fixed
- An issue where OSC play current main selection stopped working
- The OSC log widget can now scroll to show the full last row
- (Windows) The app menu would sometimes get cut off by the window's upper bounds

## 1.0.2
### Added
- Support for using the whole state in variables
- Auto save functionality
### Changed
- Context menus of rundown items are now searchable
- Updated dependencies
- "Divider" cues have been renamed to "Comments"
### Fixed
- Select options now render in the system default color (#137)
- Context menus now align themselvses with respect to the top and bottom of the viewport
- An issue where the role popover had the wrong text size
- The playhead of timelines now change color with the theme
### Removed
- Support for days in LTC

## 1.0.1
### Added
- `bridge.client.openExternalUrl()` for opening URLs with the default browser
- A link to the OSC reference within settings
- A new play mode for groups, Random, which will trigger a random child on play
- A counter showing selected items in the footer
- A shortcut for aborting an item silently (Shift + F1)
- References and triggers can now target the main client's selection
### Changed
- Added 'Stop' as an option when setting default on end actions in settings
- Electron now bypasses proxies on requests to localhost
- Updated dependencies
### Fixed
- Added a check for undefined items in item.change in the type plugin
- Regular Electron accelerators now work even though a widget isn't focused (CMD+Q e.t.c.)
- Icons for rundown items became misaligned when the items grew in height
- An issue causing deleted items not to be removed from the selection
- An issue where caspar template data wouldn't completely overwrite old data

## 1.0.0
### Added
- An AI agent
- A `bridge.time.now` api for getting the current server time
- The ability to bypass delay and play an item immediately through the api
- A new on end action to force stop
- In and out points on trimmable items
- A timeline widget
- In and out points for trimmable items
- A quick way to change caspar targets
- An API for opening modals
- Loop detection and prevention
- Support for the PRINT command in AMCP for taking snapshots
- Logic for discovering caspar channels automatically
- The new ui.glyph field for inlining glyphs within the inspector's inputs
- Additional glyphs to the bridge glyphs font
### Changed
- Make margins in the inspector smaller
- Improved spacing in rundown items
### Fixed
- An issue where context menues wouldn't be properly placed when running in a web browser
- An issue where time displays in the rundown didn't sync with the server time
- The clipboard isn't available in insecure contexts
- An issue where variable autocomplete wouldn't sync with the input field horisontal scroll
- A bug where there were no guards for placing a group, or timeline, within itself
- A memory leak occuring within caspar widgets hooking onto the state
- UI issues with the caspar library widget
- An issue preventing nested groups from being 'stepped into'
- An issue where the menus of window buttons became misaligned on Windows
- Updated dependencies
- Updated Electron to 41.1.1
- Implemented bridge.caspar.transform
- Made select elements support the light theme
- Incorrect margins and alignment of switch-controls
- Styles scroll bars on macOS when a mouse is connected

## 1.0.0-beta.10
### Added
- Human/AI readable descriptors for types
- Free wheel for LTC inputs
- Reference items now show a warning if they're missing a target id
- Keyboard triggers
- Drag and drop on references and triggers to automatically set target id
- Ability to create a new workspace from an existing file
- Ability to close the window with CommandOrControl+W
- Checks if a reference is targeting itself
### Fixed
- An issue where invalid types could crash the rundown widget
- An issue where 0 (or falsy values) could not be used as ids for options in preferences of the select type
- Preferences can no longer be opened in floating widget windows
- Confirm dialogs now abort on escape
- The shortcut for opening settings now works as intented
- Settings no longer collide with other modals
- An issue where children weren't removed when their parent group was removed
- Updated dependencies
### Changed
- Keyboard shortcuts now use hotkeys-js for better stability
- The item.apply event has been changed to item.change
- Improved ux when dropping items on references, triggers and groups

## 1.0.0-beta.9
### Added
- Support for named urls when sharing links to workspaces
- Ability to convert items to other types by right-clicking
- Ancestor items in context menus now stay tinted when their child menus are opened
- A shortcut to open preferences (CMD/CTRL+,)
- Support for lists in settings
- Support for custom ids in select inputs in settings
- Support for LTC timecode and triggers
- A state evaluation API
- Granular type inheritance
- Default names to types
- Functionality for making windows stay on top
- Support for Caspar CGs HTML producer
- Support for SCALE_MODE for Caspar media for Caspar 2.5.x
- Support for Caspar CGs image scroller
### Changed
- Some features have moved to the footer of the app window
- Context menus now follow the color theme
- Windows builds now use a custom window header
### Fixed
- An issue where the inspector started to scroll horisontally on overflow
- Closing electron windows may cause a loop preventing user defaults from being saved
- An issue where settings didn't render after reload

## 1.0.0-beta.8
### Fixed
- The space key can now be used for keyboard shortcuts
- An issue where items in the rundown couldn't rapidly be selected and de-selected
- An issue where context menus were cut off in the rundown
- An issue with the palette not setting proper keys
- An issue with the palette not removing event listeners
- The escape key causes weird behaviour when editing a shortcut
- Closing shortcuts with the escape key prevents context menus in the edit mode
- An issue that crashed the app in windows when opened with an invalid file path as runtime argument
### Added
- Support for selecting multiple items at once with the shift key
- An API for managing context menus
- An API for managing the clipboard
- Search in context menus
- Keyboard control in context menus
- Allow for setting default on play and on end actions
- A modal stack for controlling the order in which modals are closed
- A prompt to save if unsaved changes are detected

## 1.0.0-beta.7
### Changed
- Worker errors now show as messages in the UI
- Refactored websocket logic
### Added
- Buttons for reload and the palette to the header
- Floating widgets
- A compact option for rundown items
- Authorization for commands

## 1.0.0-beta.6
### Changed
- item.data.caspar.data replaces item.data.templateData for structured template data
- Update dependencies
- react-router has been removed in favor of a custom component
### Fixed
- Security patches
### Added
- The `item.apply` event
- A volume item type for the Caspar plugin
- Support for additional frame rates when calculating durations of items in the Caspar plugin
- Status messages that indicate background activity to the user
- A compatibility mode for servers running versions of CasparCG prior to 2.1.0

## 1.0.0-beta.5
### Changed
- Updated caniuse db
- Updated Babel dependencies
- UX improvements
- Stability improvements
### Fixed
- An issue resulting in event handlers not being properly dropped by owner
- An issue where large responses from Caspar were cut off
### Added
- Listing of templates in the Caspar library widget

## 1.0.0-beta.4
### Added
- HTTP plugin with support for GET requests
- A system api for getting the current release version
### Changed
- The server API is now using dependency injection
- The default font is now Inter

## 1.0.0-beta.3
### Fixed
- An issue where context menus would get stuck when triggered by rundown items
### Added
- Time indicators in the rundown when items are scheduled or triggered
- On end actions for playable items
- An onEnd event
- A note regarding supported Caspar server versions in settings

## 1.0.0-beta.2
### Changed
- Updated UI
### Fixed
- General bug fixes

## 1.0.0-beta.1
### Changed
- Initial development version