<template>
    <!-- A hidden Infinity Stone (frame xO0Xm "Stone marker"): a 44px round button
         in the stone's colour. It only shows while "Verborgen extra's" is on and
         the stone is not found yet. -->
    <button
        v-if="visible"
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

const props = defineProps<{ code: StoneCode }>()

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
