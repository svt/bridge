const environment = require('./shared/environment')

;(function () {
  if (environment.isNode()) {
    require('./node/secrets')
    return
  }
  if (environment.isBrowser()) {
    require('./browser/secrets')
  }
})()
