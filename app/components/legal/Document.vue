<template>
    <!-- Terms / privacy as i18n text, approved 2026-11-27 (docs/content-drafts.md,
         block 8). Unfilled placeholders such as "[contact e-mail]" render as a
         highlighted mark so they cannot be missed before release. -->
    <article class="mx-auto flex w-full max-w-[45rem] flex-col gap-8 pt-4 pb-12 desktop:pt-12" :data-testid="`legal-${doc}`">
        <header class="flex flex-col gap-4">
            <UiIconButton class="-ms-3" :label="$t('legal.back')" :icon="ArrowLeft" mirror @click="back" />
            <h1 class="type-display text-title leading-none text-fg desktop:text-[3.5rem]">{{ $t(`legal.${doc}.title`) }}</h1>
            <p class="text-lg text-fg-2">{{ $t(`legal.${doc}.intro`) }}</p>
        </header>

        <section v-for="key in sections" :key="key" class="flex flex-col gap-2" :aria-labelledby="`legal-${doc}-${key}`">
            <h2 :id="`legal-${doc}-${key}`" class="text-xl font-semibold text-fg">{{ $t(`legal.${doc}.sections.${key}.title`) }}</h2>
            <i18n-t :keypath="`legal.${doc}.sections.${key}.body`" tag="p" scope="global" class="text-base leading-relaxed text-fg-2">
                <template #email><LegalValue :value="$t('legal.contactPlaceholder')" /></template>
                <template #controller><LegalValue :value="$t('legal.controllerPlaceholder')" /></template>
            </i18n-t>
        </section>
        <!-- A place where the hunt can hide a collectible: after the last section, so nothing moves. -->
        <EasterEggsCollectibleSlot area="legal" spot="page_end" class="ms-auto" />
    </article>
</template>

<script setup lang="ts">
import { ArrowLeft } from 'lucide-vue-next'

const props = defineProps<{ doc: 'terms' | 'privacy' }>()

/** Section order per document (keys under legal.<doc>.sections in profile.json). */
const SECTIONS = {
    terms: ['about', 'account', 'conduct', 'thirdParty', 'availability', 'deletion', 'law', 'changes', 'contact'],
    privacy: [
        'controller', 'account', 'progress', 'device', 'purpose', 'visibility', 'ai', 'services',
        'external', 'android', 'export', 'deletion', 'retention', 'age', 'contact',
    ],
} as const

const sections = computed(() => SECTIONS[props.doc])
const router = useRouter()

function back() {
    if (window.history.length > 1) router.back()
    else void navigateTo('/settings')
}
</script>
