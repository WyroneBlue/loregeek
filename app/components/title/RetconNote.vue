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
        <p v-if="noteText" class="text-sm text-fg-2" data-testid="retcon-note-text">{{ noteText }}</p>
        <TitleRetconLinks v-if="slug" :slug="slug" />
    </section>
</template>

<script setup lang="ts">
import { RotateCcw } from 'lucide-vue-next'
import { retconNoteKey } from '#shared/catalog'
import { mcuTitles, multiverseTitles } from '~/data/catalog'

const props = withDefaults(defineProps<{
    /** The title's own note, or null when it is not visible (or there is none). */
    note?: string | null
    /** Title whose links ("Aangepast door" / "Past aan") to show. */
    slug?: string
}>(), { note: null, slug: undefined })

const headingId = `retcon-${useId()}`
const { t, te } = useI18n()

/** The notes as bundled: an admin edit (overlay) changes the note, and then its translation no longer fits. */
const BUNDLED_NOTES = new Map([...mcuTitles, ...multiverseTitles].map(title => [title.slug, title.retcon_notes]))

/** The translated note while it is still the bundled text; otherwise the note as given. */
const noteText = computed(() => {
    if (!props.note) return null
    const key = props.slug ? `components.retconNotes.${retconNoteKey(props.slug)}` : null
    return key && BUNDLED_NOTES.get(props.slug!) === props.note && te(key) ? t(key) : props.note
})
</script>
