<template>
    <!-- Terms / privacy as i18n text with a clearly visible "Concept" label
         until the copy is approved (docs/content-drafts.md, block 8). -->
    <article class="mx-auto flex w-full max-w-[45rem] flex-col gap-8 pt-4 pb-12 desktop:pt-12" :data-testid="`legal-${doc}`">
        <header class="flex flex-col gap-4">
            <UiIconButton class="-ms-3" :label="$t('legal.back')" :icon="ArrowLeft" mirror @click="back" />
            <div class="flex flex-wrap items-center gap-3">
                <h1 class="type-display text-title leading-none text-fg desktop:text-[3.5rem]">{{ $t(`legal.${doc}.title`) }}</h1>
                <span
                    class="inline-flex items-center rounded-control-inner border border-accent bg-accent-soft px-2.5 py-1 text-sm font-bold uppercase tracking-wide text-accent"
                    data-testid="legal-concept"
                >{{ $t('legal.concept') }}</span>
            </div>
            <p class="rounded-card border border-border bg-surface px-4 py-3 text-sm text-fg-2" role="note">{{ $t('legal.conceptNote') }}</p>
            <p class="text-lg text-fg-2">{{ $t(`legal.${doc}.intro`) }}</p>
        </header>

        <section v-for="key in sections" :key="key" class="flex flex-col gap-2" :aria-labelledby="`legal-${doc}-${key}`">
            <h2 :id="`legal-${doc}-${key}`" class="text-xl font-semibold text-fg">{{ $t(`legal.${doc}.sections.${key}.title`) }}</h2>
            <p class="text-base leading-relaxed text-fg-2">{{ $t(`legal.${doc}.sections.${key}.body`, { email: $t('legal.contactPlaceholder'), controller: $t('legal.controllerPlaceholder') }) }}</p>
        </section>
        <!-- Hidden extra: the Soul Stone ("Waar je het minst kijkt"). -->
        <EasterEggsInfinityStone code="soul_stone" class="ms-auto" />
    </article>
</template>

<script setup lang="ts">
import { ArrowLeft } from 'lucide-vue-next'

const props = defineProps<{ doc: 'terms' | 'privacy' }>()

/** Section order per document (keys under legal.<doc>.sections in profile.json). */
const SECTIONS = {
    terms: ['about', 'account', 'conduct', 'thirdParty', 'availability', 'deletion', 'changes', 'contact'],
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
