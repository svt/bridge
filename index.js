// SPDX-FileCopyrightText: 2022 Sveriges Television AB
//
// SPDX-License-Identifier: MIT

const platform = require('./lib/platform')

const paths = require('./lib/paths')
const logging = require('./lib/logging')

logging.initialize(paths.logs)
logging.configureLevel(paths.logLevel)

/*
Do required initialization
*/
require('./lib/init-common')
require('./lib/server')

if (platform.isElectron()) {
  require('./lib/init-electron')
} else {
  require('./lib/init-node')
}
