/**
 * Generates the app icons in public/ from the brand mark (app/utils/logo.ts),
 * following the "Asset · App-icoon" frame (NXThq): logo on #070A12, rounded
 * tile, logo 46% of the width. Maskable and apple-touch icons are full bleed
 * (the OS applies its own mask; the logo stays inside the 66% safe zone).
 *
 * Run: node scripts/generate-icons.mjs
 * Uses sharp, which ships with @nuxt/image (no extra dependency).
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import sharp from 'sharp'

const root = resolve(import.meta.dirname, '..')
const publicDir = join(root, 'public')
const source = readFileSync(join(root, 'app/utils/logo.ts'), 'utf8')

const path = /LOGO_PATH = '([^']+)'/.exec(source)?.[1]
const box = /LOGO_VIEWBOX = \{ x: ([\d.-]+), y: ([\d.-]+), width: ([\d.]+), height: ([\d.]+) \}/.exec(source)
if (!path || !box) throw new Error('Could not read the logo from app/utils/logo.ts')
const [vx, vy, vw, vh] = box.slice(1).map(Number)

const BG = '#070A12'
const ACCENT = '#F5A623'
/** Logo height as a share of the tile (frame: 148.48 of 256). */
const LOGO_HEIGHT_RATIO = 0.58
/** Tile corner radius as a share of the tile (frame: 56.32 of 256). */
const RADIUS_RATIO = 0.22

/** SVG of one square icon of `size` px. */
function iconSvg(size, { rounded }) {
    const height = size * LOGO_HEIGHT_RATIO
    const scale = height / vh
    const width = vw * scale
    const x = (size - width) / 2
    const y = (size - height) / 2
    const radius = rounded ? size * RADIUS_RATIO : 0
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">`
        + `<rect width="${size}" height="${size}" rx="${radius}" fill="${BG}"/>`
        + `<g transform="translate(${x} ${y}) scale(${scale}) translate(${-vx} ${-vy})">`
        + `<path fill-rule="evenodd" clip-rule="evenodd" fill="${ACCENT}" d="${path}"/></g></svg>`
}

async function png(size, options, file) {
    const buffer = await sharp(Buffer.from(iconSvg(size, options)), { density: 144 }).resize(size, size).png().toBuffer()
    writeFileSync(join(publicDir, file), buffer)
    return buffer
}

/** ICO container holding PNG images (valid since Windows Vista and in every browser). */
function ico(images) {
    const header = Buffer.alloc(6)
    header.writeUInt16LE(1, 2)
    header.writeUInt16LE(images.length, 4)
    let offset = 6 + images.length * 16
    const entries = images.map(({ size, buffer }) => {
        const entry = Buffer.alloc(16)
        entry.writeUInt8(size >= 256 ? 0 : size, 0)
        entry.writeUInt8(size >= 256 ? 0 : size, 1)
        entry.writeUInt16LE(1, 4)
        entry.writeUInt16LE(32, 6)
        entry.writeUInt32LE(buffer.length, 8)
        entry.writeUInt32LE(offset, 12)
        offset += buffer.length
        return entry
    })
    return Buffer.concat([header, ...entries, ...images.map(image => image.buffer)])
}

await png(192, { rounded: true }, 'icon-192.png')
await png(512, { rounded: true }, 'icon-512.png')
await png(192, { rounded: false }, 'icon-maskable-192.png')
await png(512, { rounded: false }, 'icon-maskable-512.png')
await png(180, { rounded: false }, 'apple-touch-icon.png')

const favicons = []
for (const size of [16, 32, 48]) {
    const buffer = await sharp(Buffer.from(iconSvg(size * 4, { rounded: true })), { density: 144 }).resize(size, size).png().toBuffer()
    favicons.push({ size, buffer })
}
writeFileSync(join(publicDir, 'favicon.ico'), ico(favicons))
writeFileSync(join(publicDir, 'favicon.svg'), `${iconSvg(64, { rounded: true })}\n`)

console.log('Icons written to public/')
