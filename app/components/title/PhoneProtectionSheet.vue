<template>
    <!--
        ga4Vw "Blokkeer spoilers op je telefoon" (Android only). Words come
        from the catalogue (title, short name, characters, teams); a tap turns
        one off. Not blocked yet: one primary "Spoilers blokkeren". Already
        blocked: word taps save right away and "Niet meer blokkeren" is the
        only (secondary) action.
    -->
    <UiResponsiveSheet
        :open="open"
        :title="$t('phoneProtection.sheet.title')"
        dialog-size="md"
        data-testid="phone-protection-sheet"
        @update:open="emit('update:open', $event)"
    >
        <template #leading>
            <span class="flex size-11 shrink-0 items-center justify-center rounded-control bg-accent-soft" aria-hidden="true">
                <Shield class="size-5.5 text-accent" />
            </span>
        </template>

        <div v-if="info" class="flex flex-col gap-6">
            <p class="text-ui text-fg-2">{{ $t('phoneProtection.sheet.body') }}</p>

            <!--
                The words name characters and teams (e.g. a return in a later
                title), so they follow the cast rule: covered and NOT in the DOM
                for a later unwatched title until "Toon toch" (one reveal for
                synopsis, cast and these words). What is sent to SpoilerGuard
                does not change.
            -->
            <UiSpoilerCover
                :covered="!keywordsVisible"
                :title="$t('phoneProtection.sheet.keywordsCoverTitle')"
                :body="$t('phoneProtection.sheet.keywordsCoverBody')"
                data-testid="phone-keywords-cover"
                @reveal="reveal(slug)"
            >
                <div role="group" :aria-label="$t('phoneProtection.sheet.keywords')" class="-m-1 flex flex-wrap" data-testid="phone-keywords">
                    <UiChip
                        v-for="word in info.keywords"
                        :key="word"
                        :selected="!disabled.includes(word)"
                        class="px-1"
                        @update:selected="toggle(word, $event)"
                    >{{ word }}</UiChip>
                </div>
            </UiSpoilerCover>

            <dl class="flex flex-col">
                <div class="flex justify-between gap-4 border-b border-border py-3 text-sm">
                    <dt class="text-fg-muted">{{ $t('phoneProtection.sheet.blocks') }}</dt>
                    <dd class="text-end font-medium text-fg">{{ $t('phoneProtection.sheet.blocksValue') }}</dd>
                </div>
                <div class="flex justify-between gap-4 border-b border-border py-3 text-sm">
                    <dt class="text-fg-muted">{{ $t('phoneProtection.sheet.stops') }}</dt>
                    <dd class="text-end font-medium text-fg">{{ phone.prefs.stopOnWatched ? $t('phoneProtection.sheet.stopsWatched') : $t('phoneProtection.sheet.stopsDate') }}</dd>
                </div>
                <div class="flex justify-between gap-4 border-b border-border py-3 text-sm">
                    <dt class="text-fg-muted">{{ $t('phoneProtection.sheet.until') }}</dt>
                    <dd class="text-end font-medium text-fg" data-testid="phone-until">{{ formatDate(info.expires, { day: 'numeric', month: 'long', year: 'numeric' }) }}</dd>
                </div>
            </dl>
        </div>

        <template #note>
            <p v-if="allOff" class="text-center text-meta text-fg-muted" role="status">{{ $t('phoneProtection.sheet.allOff') }}</p>
        </template>
        <template #actions>
            <div class="flex flex-col items-center gap-2.5">
                <UiButton
                    v-if="!info?.blocked"
                    block
                    :disabled="allOff"
                    data-testid="phone-block-confirm"
                    @click="confirm"
                >{{ $t('phoneProtection.sheet.confirm') }}</UiButton>
                <UiButton
                    v-else
                    variant="secondary"
                    block
                    data-testid="phone-unblock"
                    @click="remove"
                >{{ $t('phoneProtection.sheet.remove') }}</UiButton>
                <p class="text-meta text-fg-muted">{{ $t('phoneProtection.sheet.privacy') }}</p>
            </div>
        </template>
    </UiResponsiveSheet>
</template>

<script setup lang="ts">
import { Shield } from 'lucide-vue-next'

const props = defineProps<{ open: boolean, slug: string }>()
const emit = defineEmits<{ 'update:open': [value: boolean] }>()

const { formatDate } = useFormat()
const { phone, info: infoFor, block, unblock } = usePhoneProtection()
const { reveal } = useSpoilerFilter()
const keywordsVisible = useCastVisible(() => props.slug)

const info = computed(() => {
    void phone.revision
    return infoFor(props.slug)
})

/** Words switched off; for a blocked title this mirrors the stored list. */
const disabled = ref<string[]>([])
watch(() => [props.open, props.slug] as const, ([open]) => {
    if (open) disabled.value = [...(info.value?.disabled ?? [])]
}, { immediate: true })

const allOff = computed(() => !!info.value && info.value.keywords.every(word => disabled.value.includes(word)))

function toggle(word: string, on: boolean) {
    disabled.value = on ? disabled.value.filter(entry => entry !== word) : [...disabled.value, word]
    // Already blocked: every tap is saved (and synced) right away.
    if (info.value?.blocked && !allOff.value) phone.setDisabledKeywords(props.slug, disabled.value)
}

function confirm() {
    if (allOff.value) return
    block(props.slug, disabled.value)
    emit('update:open', false)
}

function remove() {
    unblock(props.slug)
    emit('update:open', false)
}
</script>
