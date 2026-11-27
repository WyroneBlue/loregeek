<template>
    <!-- kStpo: the Snap. A card names the moment; unless "Minder beweging" is on,
         half of the title rows fade out for 5 seconds (data-snap on <html>, see
         main.css) and come back. With reduced motion only the message shows. -->
    <Teleport to="body">
        <div v-if="moment === 'snap'" class="pointer-events-none fixed inset-0 z-50 flex items-center justify-center px-6" data-testid="snap-moment">
            <div role="status" class="flex w-full max-w-[21.375rem] flex-col items-center gap-3 rounded-sheet border border-accent bg-bg-raised p-6 text-center">
                <div class="flex gap-2" aria-hidden="true">
                    <!-- One gem per item of the Snap's set, each in the item's own colour. -->
                    <Gem v-for="item in collectibles.snapItems" :key="item.code" class="size-5.5 text-(--item)" :style="{ '--item': item.colour }" />
                </div>
                <p class="type-display text-[2rem] leading-[0.95] text-fg">{{ $t('extras.snap.title') }}</p>
                <p class="text-sm text-fg-2" data-testid="snap-text">{{ $t('extras.snap.body') }}</p>
                <p v-if="reduced" class="text-xs text-fg-muted" data-testid="snap-reduced-note">{{ $t('extras.snap.reduced') }}</p>
            </div>
        </div>
    </Teleport>
</template>

<script setup lang="ts">
import { Gem } from 'lucide-vue-next'

/** How long the list stays thinned out, and how long the card stays. */
const SNAP_MS = 5000
const CARD_MS = 6000

const moment = useExtraMoment()
const collectibles = useCollectiblesStore()
const { reduced } = useReducedMotion()
let cardTimer: ReturnType<typeof setTimeout> | undefined
let snapTimer: ReturnType<typeof setTimeout> | undefined

function clearSnap() {
    if (snapTimer) clearTimeout(snapTimer)
    snapTimer = undefined
    delete document.documentElement.dataset.snap
}

watch(moment, (value) => {
    if (value !== 'snap') return
    clearSnap()
    if (!reduced.value) {
        document.documentElement.dataset.snap = 'active'
        snapTimer = setTimeout(clearSnap, SNAP_MS)
    }
    if (cardTimer) clearTimeout(cardTimer)
    cardTimer = setTimeout(() => {
        if (moment.value === 'snap') moment.value = null
    }, CARD_MS)
})

onBeforeUnmount(() => {
    if (cardTimer) clearTimeout(cardTimer)
    clearSnap()
})
</script>
