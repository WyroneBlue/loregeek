<template>
    <!-- Hero title rule (design note HewKi): uppercase, line-height 0.92,
         breaks only between words, size by length per breakpoint. -->
    <component
        :is="tag"
        class="type-display hero-title text-fg"
        :style="{ '--hero-size-m': mobileSize, '--hero-size-d': desktopSize }"
    >
        {{ text }}
    </component>
</template>

<script setup lang="ts">
const props = withDefaults(defineProps<{
    text: string
    tag?: 'h1' | 'h2' | 'p'
    /** Override the computed sizes (e.g. from shared/catalog/heroTitle.ts). */
    mobilePx?: number
    desktopPx?: number
}>(), { tag: 'h1', mobilePx: undefined, desktopPx: undefined })

// Design sizes are relative to the MCU fs-hero token (88), so other
// franchises scale with their own --lg-fs-hero.
const MCU_FS_HERO = 88
const relative = (px: number) => `calc(var(--lg-fs-hero) * ${(px / MCU_FS_HERO).toFixed(4)})`

/** Mobile: <= 8 chars 80, <= 20 chars 64, longer 52. Desktop: <= 8 chars 120, longer 84. */
function defaultSizes(text: string) {
    const len = text.trim().length
    return {
        mobile: len <= 8 ? 80 : len <= 20 ? 64 : 52,
        desktop: len <= 8 ? 120 : 84,
    }
}

const sizes = computed(() => defaultSizes(props.text))
const mobileSize = computed(() => relative(props.mobilePx ?? sizes.value.mobile))
const desktopSize = computed(() => relative(props.desktopPx ?? sizes.value.desktop))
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

@media (min-width: 75rem) {
    .hero-title {
        font-size: var(--hero-size-d);
    }
}
</style>
