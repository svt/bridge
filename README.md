<img src="./media/appicon.png" width="90px">

# Bridge  
![Test](https://github.com/svt/bridge/actions/workflows/.github/workflows/test.yml/badge.svg?branch=main)
[![JavaScript Style Guide](https://img.shields.io/badge/code_style-standard-brightgreen.svg)](https://standardjs.com)
[![REUSE status](https://api.reuse.software/badge/github.com/svt/bridge)](https://api.reuse.software/info/github.com/svt/bridge)  

AI-powered playout control software that can be customized to fit your needs.  
Developed for CasparCG but can control anything that supports OSC.

![Screenshot](/media/screenshot.png)
![Screenshot with timeline](/media/screenshot-2.png)

<p align="center">
  <img src="media/agent-1.gif" alt="Agent example 1" width="49%" />
  <img src="media/agent-2.gif" alt="Agent example 2" width="49%" />
</p>


## Goals
- [x] ⚡️ To be a server agnostic, lightweight and quick playout client
- [x] 🧑‍💻 To be easily extendable with plugins and encourage contribution 
- [x] 💪 To provide a reliable backbone for productions

## Roadmap
The roadmap is available on Notion  
[View roadmap](https://bridge-playout.notion.site/2833cf582c13809d933edb438e165a0c?v=2833cf582c138040afe3000c90f38fb0)

## Table of contents
- [Goals](#goals)
- [Roadmap](#roadmap)
- [Features](#features)
- [Bundled control protocols](#bundled-control-protocols)
- [Community plugins](#community-plugins)
- [Compatibility](#compatibility-notes)
- [Download and install](#download-and-install)
- [Documentation and API](#full-documentation-and-api)
- [Security](#security)
- [License](#license)
- [Maintainers](#primary-maintainer)

## Features
- HTTP web interface for remote use
- A fully customizable grid layout
- Variables
- Item references
- Sub-frame accurate timing
- Multi-threaded architecture
- Nested groups
- Multiple rundowns per project
- Shotbox-style buttons
- OSC API and triggers
- HTTP triggers
- CasparCG library, playout and templates
- LTC timecode triggers
- Keyboard triggers
- Built in AI-agent
- Timelines
- Import rundowns from the CasparCG Client
- Ember+ integration with parameter browsing

## Bundled control protocols  
The app comes with bundled support for the following protocols, more can be added through plugins

- AMCP  
- OSC  
- HTTP  
- LTC (currently mac only)
- Ember+

## Community plugins  
- [CRON - triggers based on the time of day](https://github.com/axelboberg/bridge-plugin-cron)

## Compatibility notes  
- Bridge works best with CasparCG server 2.3 and up, although a compatibility mode is available for older setups.
- Bridge provides data to HTML templates as JSON.

## Download and install  
Built binaries are available on the releases page.

[Releases and downloads](https://github.com/svt/bridge/releases)

## Full documentation and API

The full documentation is hosted in this repository under the [`docs`](/docs/README.md) directory. Whether you want to build your own extension or learn more about the internal structure of Bridge - that's probably where you should head to start your journey.

[Full documentation](/docs/README.md)

## Security  
We do our best to keep this software secure and its dependencies up-to-date.  
Be careful when installing and running third party plugins.  
Please see our security policy for instructions on how to report security issues. 

## License

Bridge source code is released under the [MIT License](LICENSE.md)

Most of the other material as icons are relased under a Creative Commons License, see .reuse/dep5 for further information about them.

----

## Primary Maintainer

[Axel Boberg](https://github.com/axelboberg)