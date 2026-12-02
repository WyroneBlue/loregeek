<template>
    <!-- "Later aangepast" (Jka4F, pjXj4). The note shows only when the title and
         every title it mentions are watched (isRetconVisible); the links below
         it only when both titles of a link are watched (visibleRetconLinks).
         The page renders the card when either is visible (hasVisibleRetcon). -->
    <section class="flex flex-col gap-3 rounded-card border border-border-strong bg-surface p-4" :aria-labelledby="headingId" data-testid="retcon-note">
        <div class="flex items-center gap-2">
            <RotateCcw class="size-4.5 shrink-0 text-queued" aria-hidden="true" />
            <h2 :id="headingId" class="text-ui font-semibold text-fg">{{ $t('titlePage.retcon.title') }}</h2>
        </div>
        <p v-if="note" class="text-sm text-fg-2" data-testid="retcon-note-text">{{ note }}</p>
        <TitleRetconLinks v-if="slug" :slug="slug" />
    </section>
</template>

<script setup lang="ts">
import { RotateCcw } from 'lucide-vue-next'

withDefaults(defineProps<{
    /** The title's own note, or null when it is not visible (or there is none). */
    note?: string | null
    /** Title whose links ("Aangepast door" / "Past aan") to show. */
    slug?: string
}>(), { note: null, slug: undefined })

const headingId = `retcon-${useId()}`
</script>
