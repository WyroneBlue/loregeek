<template>
    <!-- WebGL part of a collectible on an ordinary page (CollectibleSpot);
         only loaded through defineAsyncComponent. A see-through canvas the
         size of the button, drawn only when something changes. -->
    <TresCanvas alpha :clear-alpha="0" antialias :dpr="[1, 2]" render-mode="on-demand">
        <TresPerspectiveCamera :position="[0, 0, 2.6]" :fov="30" :near="0.1" :far="20" />
        <CollectibleSpotScene
            :code="code"
            :model="model"
            :colour="colour"
            :revealed="revealed"
            :animate="animate"
            :active="active"
            @ready="$emit('ready')"
            @failed="$emit('failed')"
        />
    </TresCanvas>
</template>

<script setup lang="ts">
import CollectibleSpotScene from './CollectibleSpotScene.vue'
import type { CollectibleModel } from '#shared/schemas/collectible'

defineProps<{
    code: string
    model: CollectibleModel
    /** Its light colour (`#RRGGBB`). */
    colour: string
    /** Pointer or keyboard focus is on the button. */
    revealed: boolean
    /** False under "Minder beweging": it stands still. */
    animate: boolean
    /** The button is on screen. */
    active: boolean
}>()

defineEmits<{ ready: [], failed: [] }>()
</script>
