<template>
    <!-- Hero title rule (design note HewKi, shared/catalog/heroTitle.ts):
         uppercase, line-height 0.92, breaks only between words, size by
         length and line count per breakpoint. -->
    <component
        :is="tag"
        class="type-display hero-title text-fg"
        :style="{ '--hero-size-m': mobileSize, '--hero-size-t': tabletPx ? relative(tabletPx) : mobileSize, '--hero-size-d': desktopSize }"
        :data-size-m="mobile.fontSize"
        :data-size-d="desktop.fontSize"
    >
        {{ text }}
    </component>
</template>

<script setup lang="ts">
import { heroTitleStyle } from '#shared/catalog'

const props = withDefaults(defineProps<{
    text: string
    tag?: 'h1' | 'h2' | 'p'
    /** Width of the text column in px (mobile 390 - 2 x 20 gutter). */
    mobileWidth?: number
    /** Width of the text column in px on desktop (title page main column 720). */
    desktopWidth?: number
    /**
     * Larger hero variants (home: 88/160 px instead of 80/120). The rule is
     * applied to width / scale, so the line limits still hold after scaling.
     */
    mobileScale?: number
    desktopScale?: number
    /** Fixed size for tablet (768-1199) where a layout puts the title in a row (home: 41 px). */
    tabletPx?: number
}>(), { tag: 'h1', mobileWidth: 350, desktopWidth: 720, mobileScale: 1, desktopScale: 1, tabletPx: undefined })

// Design sizes are relative to the MCU fs-hero token (88), so other
// franchises scale with their own --lg-fs-hero.
const MCU_FS_HERO = 88
const relative = (px: number) => `calc(var(--lg-fs-hero) * ${(px / MCU_FS_HERO).toFixed(4)})`

const mobile = computed(() => {
    const style = heroTitleStyle(props.text, 'mobile', { containerWidth: props.mobileWidth / props.mobileScale })
    return { ...style, fontSize: Math.round(style.fontSize * props.mobileScale) }
})
const desktop = computed(() => {
    const style = heroTitleStyle(props.text, 'desktop', { containerWidth: props.desktopWidth / props.desktopScale })
    return { ...style, fontSize: Math.round(style.fontSize * props.desktopScale) }
})
const mobileSize = computed(() => relative(mobile.value.fontSize))
const desktopSize = computed(() => relative(desktop.value.fontSize))
</script>

<style scoped>
.hero-title {
    font-size: var(--hero-size-m);
    line-height: 0.92;
    overflow-wrap: normal;
    word-break: normal;
    hyphens: none;
    text-wrap: balance;
}

@media (min-width: 48rem) {
    .hero-title {
        font-size: var(--hero-size-t);
    }
}

@media (min-width: 75rem) {
    .hero-title {
        font-size: var(--hero-size-d);
    }
}
</style>
