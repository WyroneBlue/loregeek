import {
    posterProxyPath,
    posterRowPositions,
    SHARE_SIZES,
    shareLayout,
    shareTextAnchor,
    wrapHeadline,
    type ShareDirection,
    type ShareFormat,
} from '#shared/share'
import { LOGO_PATH, LOGO_VIEWBOX } from '~/utils/logo'

export interface ShareCardContent {
    /** Big line, e.g. "I FINISHED PHASE 1" (drawn upper case). */
    headline: string
    /** One line under it, e.g. "6 titles · 12 hours". */
    subline: string
    /** "Name · @username", or null for guests. */
    byline: string | null
    /** Poster URLs of WATCHED titles only (already filtered by selectShareTitles). */
    posterUrls: readonly string[]
    /** Used for the file name and the Web Share title. */
    fileName: string
    shareTitle: string
}

export type ShareOutcome = 'shared' | 'downloaded' | 'cancelled'

interface Palette {
    bg: string
    surface: string
    surface2: string
    text: string
    text2: string
    accent: string
}

function readPalette(): Palette {
    const style = getComputedStyle(document.documentElement)
    const read = (name: string) => style.getPropertyValue(name).trim()
    return {
        bg: read('--lg-bg'),
        surface: read('--lg-surface'),
        surface2: read('--lg-surface-2'),
        text: read('--lg-text'),
        text2: read('--lg-text-2'),
        accent: read('--lg-accent'),
    }
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
    return new Promise((resolve) => {
        const image = new Image()
        image.crossOrigin = 'anonymous'
        image.onload = () => resolve(image)
        image.onerror = () => resolve(null)
        image.src = src
    })
}

function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
    ctx.beginPath()
    ctx.roundRect(x, y, w, h, r)
}

/** Draws `image` into the box with object-fit: cover. */
function drawCover(ctx: CanvasRenderingContext2D, image: HTMLImageElement, x: number, y: number, w: number, h: number) {
    const scale = Math.max(w / image.naturalWidth, h / image.naturalHeight)
    const sw = w / scale
    const sh = h / scale
    ctx.drawImage(image, (image.naturalWidth - sw) / 2, (image.naturalHeight - sh) / 2, sw, sh, x, y, w, h)
}

/**
 * Renders the share image on a canvas (1080x1920 story, 1080x1080 square).
 * Posters come through our same-origin poster proxy so the canvas stays
 * untainted and can be exported. Only poster URLs in `content` are drawn: the
 * caller passes watched titles only. In RTL (Arabic) the card is mirrored:
 * brand and text start at the right edge and the first poster is on the right.
 */
export async function renderShareCanvas(
    content: ShareCardContent,
    format: ShareFormat,
    apiBase = '',
    direction: ShareDirection = 'ltr',
): Promise<HTMLCanvasElement> {
    const layout = shareLayout(format)
    const { width, height } = SHARE_SIZES[format]
    const palette = readPalette()
    const fontDisplay = getComputedStyle(document.documentElement).getPropertyValue('--lg-font-display').trim() || 'sans-serif'
    const fontBody = getComputedStyle(document.documentElement).getPropertyValue('--lg-font-body').trim() || 'sans-serif'

    // Make sure the self-hosted fonts are ready before measuring text.
    try {
        await Promise.all([
            document.fonts.load(`800 100px ${fontDisplay}`),
            document.fonts.load(`600 30px ${fontBody}`),
        ])
    }
    catch {
        // Falls back to the system font.
    }

    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas is not available')

    const posters = await Promise.all(content.posterUrls.map((url) => {
        const path = posterProxyPath(url)
        return path ? loadImage(`${apiBase}${path}`) : Promise.resolve(null)
    }))

    // Background: surface fading into the page colour, as in the frame.
    const gradient = ctx.createLinearGradient(0, 0, 0, height)
    gradient.addColorStop(0, palette.surface)
    gradient.addColorStop(0.6, palette.bg)
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, width, height)

    const rtl = direction === 'rtl'
    const anchor = shareTextAnchor(layout, direction)
    ctx.direction = direction
    ctx.textBaseline = 'alphabetic'
    ctx.textAlign = anchor.align

    // Top: brand mark + wordmark (mirrored in RTL: mark at the right edge).
    const logoScale = layout.logoHeight / LOGO_VIEWBOX.height
    const logoX = rtl ? width - layout.padding - layout.logoWidth : layout.padding
    ctx.save()
    ctx.translate(logoX, layout.padding)
    ctx.scale(logoScale, logoScale)
    ctx.translate(-LOGO_VIEWBOX.x, -LOGO_VIEWBOX.y)
    ctx.fillStyle = palette.accent
    ctx.fill(new Path2D(LOGO_PATH), 'evenodd')
    ctx.restore()
    ctx.fillStyle = palette.text
    ctx.font = `800 ${layout.wordmarkSize}px ${fontDisplay}`
    const wordmarkX = rtl ? logoX - 24 : layout.padding + layout.logoWidth + 24
    ctx.fillText('LOREGEEK', wordmarkX, layout.padding + layout.logoHeight / 2 + layout.wordmarkSize * 0.35)

    // Middle: posters, headline, subline (vertically centred between top and byline).
    const maxWidth = width - layout.padding * 2
    const headline = content.headline.toLocaleUpperCase()
    let headlineSize = layout.headlineSize
    let lines: string[] | null = null
    while (headlineSize >= layout.headlineMinSize) {
        ctx.font = `800 ${headlineSize}px ${fontDisplay}`
        lines = wrapHeadline(headline, value => ctx.measureText(value).width, maxWidth, 2)
        if (lines) break
        headlineSize -= 4
    }
    if (!lines) {
        ctx.font = `800 ${layout.headlineMinSize}px ${fontDisplay}`
        lines = wrapHeadline(headline, value => ctx.measureText(value).width, maxWidth, 3) ?? [headline]
        headlineSize = layout.headlineMinSize
    }
    const lineHeight = Math.round(headlineSize * 0.95)
    const hasPosters = posters.length > 0
    const blockHeight = (hasPosters ? layout.posterHeight + layout.blockGap : 0)
        + lines.length * lineHeight + layout.blockGap * 0.5 + layout.sublineSize
    const topEnd = layout.padding + layout.logoHeight
    const bottomStart = height - layout.padding - layout.bylineSize
    let y = Math.round(topEnd + (bottomStart - topEnd - blockHeight) / 2)

    if (hasPosters) {
        const xs = posterRowPositions(layout, posters.length, direction)
        posters.forEach((image, index) => {
            const x = xs[index]!
            ctx.save()
            roundedRect(ctx, x, y, layout.posterWidth, layout.posterHeight, layout.posterRadius)
            ctx.clip()
            ctx.fillStyle = palette.surface2
            ctx.fillRect(x, y, layout.posterWidth, layout.posterHeight)
            if (image) drawCover(ctx, image, x, y, layout.posterWidth, layout.posterHeight)
            ctx.restore()
        })
        y += layout.posterHeight + layout.blockGap
    }

    ctx.fillStyle = palette.text
    ctx.font = `800 ${headlineSize}px ${fontDisplay}`
    for (const line of lines) {
        y += lineHeight
        ctx.fillText(line, anchor.x, y - Math.round(headlineSize * 0.08))
    }
    y += layout.blockGap * 0.5 + layout.sublineSize
    ctx.fillStyle = palette.text2
    ctx.font = `400 ${layout.sublineSize}px ${fontBody}`
    ctx.fillText(content.subline, anchor.x, y - Math.round(layout.sublineSize * 0.15), maxWidth)

    // Bottom: who shared it.
    if (content.byline) {
        ctx.fillStyle = palette.accent
        ctx.font = `600 ${layout.bylineSize}px ${fontBody}`
        ctx.fillText(content.byline, anchor.x, height - layout.padding, maxWidth)
    }

    return canvas
}

export function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
    return new Promise((resolve, reject) => {
        canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('Could not export the image'))), 'image/png')
    })
}

function downloadBlob(blob: Blob, fileName: string) {
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = fileName
    link.rel = 'noopener'
    document.body.appendChild(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/**
 * Share-card actions: render to a PNG blob, share it through the Web Share API
 * level 2 (files) and fall back to a download where that is not supported.
 */
export function useShareCard() {
    const apiBase = (useRuntimeConfig().public.apiBase as string) || ''

    async function render(content: ShareCardContent, format: ShareFormat): Promise<Blob> {
        const direction: ShareDirection = document.documentElement.dir === 'rtl' ? 'rtl' : 'ltr'
        return canvasToBlob(await renderShareCanvas(content, format, apiBase, direction))
    }

    function download(blob: Blob, content: ShareCardContent, format: ShareFormat) {
        downloadBlob(blob, `${content.fileName}-${format}.png`)
    }

    async function share(content: ShareCardContent, format: ShareFormat, existing?: Blob): Promise<ShareOutcome> {
        const blob = existing ?? await render(content, format)
        const file = new File([blob], `${content.fileName}-${format}.png`, { type: 'image/png' })
        if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
            try {
                await navigator.share({ files: [file], title: content.shareTitle })
                return 'shared'
            }
            catch (error) {
                if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled'
                // Any other failure: fall through to the download.
            }
        }
        download(blob, content, format)
        return 'downloaded'
    }

    return { render, share, download }
}
