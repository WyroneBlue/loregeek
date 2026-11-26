/**
 * E2E web server (started by playwright.config.ts).
 *
 * 1. Builds a static SPA with `nuxi generate` into its own build dir
 *    (NUXT_BUILD_DIR, e.g. .nuxt-e2e-phase0) and output dir (NUXT_OUTPUT_DIR),
 *    so a running dev server and its .nuxt are never touched.
 * 2. Serves <output>/public on E2E_PORT with SPA fallback (200.html).
 *
 * Set E2E_SKIP_BUILD=1 to reuse an existing build. Uses only node built-ins.
 */
import { spawnSync } from 'node:child_process'
import { createReadStream, existsSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, normalize, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const buildDir = process.env.NUXT_BUILD_DIR
const outputDir = process.env.NUXT_OUTPUT_DIR
const port = Number(process.env.E2E_PORT)

if (!buildDir || !outputDir || !port) {
    console.error('e2e-serve: NUXT_BUILD_DIR, NUXT_OUTPUT_DIR and E2E_PORT are required')
    process.exit(1)
}

const publicDir = join(root, outputDir, 'public')

if (process.env.E2E_SKIP_BUILD !== '1' || !existsSync(publicDir)) {
    console.log(`e2e-serve: building into ${buildDir} / ${outputDir}`)
    const result = spawnSync('npx', ['nuxi', 'generate'], { cwd: root, stdio: 'inherit', env: process.env })
    if (result.status !== 0) process.exit(result.status ?? 1)
}

const TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.ico': 'image/x-icon',
    '.woff2': 'font/woff2',
    '.webmanifest': 'application/manifest+json',
}

function resolveFile(urlPath) {
    const safe = normalize(decodeURIComponent(urlPath)).replace(/^(\.\.[/\\])+/, '')
    const candidates = [join(publicDir, safe), join(publicDir, safe, 'index.html')]
    for (const file of candidates) {
        if (file.startsWith(publicDir) && existsSync(file) && statSync(file).isFile()) return file
    }
    // SPA fallback: every unknown route boots the client app.
    const fallback = join(publicDir, '200.html')
    return existsSync(fallback) ? fallback : join(publicDir, 'index.html')
}

createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost')
    const file = resolveFile(url.pathname)
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' })
    createReadStream(file).pipe(res)
}).listen(port, '127.0.0.1', () => {
    console.log(`e2e-serve: http://127.0.0.1:${port} -> ${publicDir}`)
})
