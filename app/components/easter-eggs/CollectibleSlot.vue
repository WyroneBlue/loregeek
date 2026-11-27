<template>
    <!-- A designed spot on a page where a collectible of the hunt can hide
         (COLLECTIBLE_AREAS: an area and one of its slots). Empty, it takes no
         room at all: only a zero-size marker that tells whether this place is
         on screen (the same slot can sit in a mobile and a desktop part of a
         page; only the visible one counts). When the hunt picks this slot for
         this visit, the item's button shows here with the classes the page
         gave the slot. -->
    <span ref="marker" class="pointer-events-none absolute size-0" aria-hidden="true" />
    <EasterEggsCollectibleSpot v-if="item" v-bind="$attrs" :item="item" />
</template>

<script setup lang="ts">
import type { CollectibleAreaId } from '#shared/catalog/collectibles'

defineOptions({ inheritAttrs: false })

const props = defineProps<{
    area: CollectibleAreaId
    /** One of the area's slots. */
    spot: string
}>()

const hunt = useCollectibleHunt()
const { width } = useViewport()
const marker = ref<HTMLElement | null>(null)

// On screen: mounted, and not inside a part of the page that is hidden at this width.
const mountId = ref<number | null>(null)

function sync() {
    const visible = (marker.value?.getClientRects().length ?? 0) > 0
    if (visible && mountId.value === null) {
        mountId.value = hunt.mount(props.area, props.spot)
    }
    else if (!visible && mountId.value !== null) {
        hunt.unmount(mountId.value)
        mountId.value = null
    }
}

onMounted(sync)
watch(width, () => void nextTick(sync))
onUnmounted(() => {
    if (mountId.value !== null) hunt.unmount(mountId.value)
})

const item = computed(() => (mountId.value === null ? null : hunt.shownAt(props.area, props.spot)))
</script>
