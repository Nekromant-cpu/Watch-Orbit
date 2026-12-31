export const repository = 'Nekromant-cpu/Watch-Orbit'
export const addonId = 'orbit@movie-discovery.local'
export const updateBranch = 'firefox-updates'
export const updateFile = 'updates.json'
export const updateURL = 'https://raw.githubusercontent.com/' + repository + '/' + updateBranch + '/' + updateFile
export const archive = (target) => 'Watch-Orbit-' + target + '.zip'
export const signedName = 'Watch-Orbit-firefox.xpi'
export const assetURL = (version) =>
  'https://github.com/' + repository + '/releases/download/v' + version + '/' + signedName
export function checkVersion(version) {
  if (
    typeof version !== 'string' ||
    !/^(?:0|[1-9]\d{0,4})(?:\.(?:0|[1-9]\d{0,4})){2}$/.test(version) ||
    version.split('.').some((n) => Number(n) > 65535) ||
    version === '0.0.0'
  )
    throw Error('Expected three numeric version components in the Chromium range.')
  return version
}
export function compareVersions(a, b) {
  const x = checkVersion(a).split('.'),
    y = checkVersion(b).split('.')
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]
}
