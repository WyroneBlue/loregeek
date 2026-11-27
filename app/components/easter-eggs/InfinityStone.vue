<template>
    <!-- A hidden Infinity Stone. Default (frame xO0Xm "Stone marker"): a 44px
         round button in the stone's colour. `labelled` (3D timeline v2,
         callout 4): a fixed labelled pill for the top band over a 3D scene,
         in the stone's own colour, 44px high. It only shows while "Verborgen
         extra's" is on and the stone is not found yet. -->
    <button
        v-if="visible && labelled"
        type="button"
        :aria-label="`${$t('extras.stones.button')}: ${$t('extras.stones.spotLabel')}`"
        class="pointer-events-auto inline-flex min-h-11 min-w-11 items-center justify-center rounded-full"
        :data-testid="`stone-${code}`"
        @click="find"
    >
        <span :class="['inline-flex h-9 items-center gap-2 rounded-full border ps-3 pe-3.5 text-meta font-semibold text-fg', style.bg, style.border]">
            <Gem :class="['size-4 shrink-0', style.text]" aria-hidden="true" />
            {{ $t('extras.stones.button') }}
        </span>
    </button>
    <button
        v-else-if="visible"
        type="button"
        :aria-label="$t('extras.stones.spotLabel')"
        :class="['pointer-events-auto inline-flex size-11 items-center justify-center rounded-full border-2', style.bg, style.border]"
        :data-testid="`stone-${code}`"
        @click="find"
    >
        <Gem :class="['size-5.5', style.text]" aria-hidden="true" />
    </button>
</template>

<script setup lang="ts">
import { Gem } from 'lucide-vue-next'
import type { StoneCode } from '#shared/catalog'
import { STONE_STYLE } from '~/composables/useEasterEggs'

const props = defineProps<{ code: StoneCode, labelled?: boolean }>()

const settings = useSettingsStore()
const extras = useExtrasStore()
const { discover } = useEasterEggs()

// Storage is read on the client after mount, so nothing renders during hydration.
const ready = ref(false)
onMounted(() => { ready.value = true })

const style = computed(() => STONE_STYLE[props.code])
const visible = computed(() => ready.value && settings.hiddenExtras && !extras.has(props.code))

function find() {
    void discover(props.code)
}
</script>
