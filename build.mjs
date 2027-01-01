import { build } from 'esbuild'
import { readFileSync as read, writeFileSync as write, mkdirSync } from 'node:fs'
import { zipSync } from 'fflate'
import sharp from 'sharp'
import { addonId, updateURL, archive } from './release/config.mjs'

const storeBuild = process.argv.includes('--store')
const destination = storeBuild ? 'dist/store' : 'dist'

// Stable extension IDs keep storage.sync associated with the same add-on across devices.
const publicKey =
  'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAoVNKPbplYeRxS44WAGMUQFQVSSEJG6OqqB8KjwJ+9Acz7D+fVlgjuTmwyGga9/eOGJQruTTO8JZ7+88JJD9Qd6BTs8Nu7vvF5vB9TNkD64gsYQCnogPdVn1K0ZUM4vEAwteX+RlLY0Te0IkyhsYak57QpUfjXIGbkWNAb6L9HOhNA5Sx2WgoilVVLQXZSEtahEkXziQkIIShSfvtwpMhurl7JBxhgzsj12n8OyiSVw/Ac8H+sAJQSuymB1zIC4P/xmBfIxYNWbF4Um3AOln+o+gifDFo2n8Jf9TZzeZb1u6Lc0oZBZC7qUmSBg7ZoP3JwuQVP1NHIwk/IKuZEiZPTQIDAQAB'
const manifest = {
  manifest_version: 3,
  name: 'Watch Orbit',
  version: JSON.parse(read('package.json')).version,
  description:
    'Discover movies and series based on your IMDb ratings, explore a 3D universe of titles and find where to watch.',
  action: { default_title: 'Open Watch Orbit' },
  icons: {},
  permissions: ['scripting', 'storage'],
  host_permissions: ['https://www.imdb.com/*'],
  optional_host_permissions: ['https://datasets.imdbws.com/*'],
  content_security_policy: {
    extension_pages:
      "default-src 'self'; script-src 'self'; object-src 'none'; style-src 'self' 'unsafe-inline'; img-src 'self' https://image.tmdb.org https://images.metahub.space https://live.metahub.space; connect-src https://v3-cinemeta.strem.io https://tmdb.elfhosted.com https://datasets.imdbws.com; base-uri 'none'; frame-src 'none'",
  },
}
const common = {
  'index.html': read('src/template.html'),
  'style.css': Buffer.concat([read('src/style.css'), read('src/graph.css')]),
  'background.js': read('src/background.js'),
  'orbit.svg': read('assets/orbit.svg'),
  'index-worker.js': (
    await build({
      entryPoints: ['src/index-worker.js'],
      target: 'es2022',
      write: false,
      format: 'iife',
      bundle: true,
    })
  ).outputFiles[0].contents,
  'app.js': (
    await build({ entryPoints: ['src/app.js'], target: 'es2022', write: false, format: 'iife', bundle: true })
  ).outputFiles[0].contents,
  LICENSE: read('LICENSE'),
  'LICENSES.txt': Buffer.from(
    ['lucide', '@fontsource-variable/inter', '@fontsource-variable/manrope']
      .map((name) => name + '\n' + read('node_modules/' + name + '/LICENSE', 'utf8'))
      .join('\n\n'),
  ),
}
for (const name of ['inter', 'manrope'])
  common[name + '.woff2'] = read(
    'node_modules/@fontsource-variable/' + name + '/files/' + name + '-latin-wght-normal.woff2',
  )
for (const size of [16, 32, 48, 96, 128]) {
  manifest.icons[size] = size + '.png'
  common[size + '.png'] = await sharp(common['orbit.svg'], { density: 300 }).resize(size, size).png().toBuffer()
}
for (const [target, options] of Object.entries({
  firefox: {
    background: { scripts: ['background.js'] },
    browser_specific_settings: {
      gecko: {
        id: addonId,
        ...(storeBuild ? {} : { update_url: updateURL }),
        strict_min_version: '140.0',
        data_collection_permissions: { required: ['searchTerms', 'websiteContent', 'websiteActivity'] },
      },
    },
  },
  chromium: {
    background: { service_worker: 'background.js' },
    ...(storeBuild ? {} : { key: publicKey }),
    minimum_chrome_version: '121',
  },
})) {
  const files = { ...common, 'manifest.json': Buffer.from(JSON.stringify({ ...manifest, ...options }, null, 2)) }
  mkdirSync(destination + '/' + target, { recursive: true })
  for (const [name, data] of Object.entries(files)) write(destination + '/' + target + '/' + name, data)
  write(destination + '/' + archive(target), zipSync(files, { mtime: new Date(2000, 0, 1) }))
  console.log('Watch Orbit · ' + target)
}
