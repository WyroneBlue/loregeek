<template>
    <primitive :object="spinner" />
</template>

<script setup lang="ts">
/**
 * The 3D model of a collectible on an ordinary page (inside the TresCanvas
 * of CollectibleSpotCanvas): the same model and look as in the 3D scenes
 * (HiddenStone.vue). No lights: the emissive strength of its material is all
 * the light it has, dim while idle and clearly bright while the pointer or
 * keyboard focus is on its button (stoneLook, stepReveal). It turns slowly;
 * under reduced motion it stands still and only the reveal remains.
 *
 * The canvas renders on demand: a frame is only asked for while the button is
 * on screen and the item turns or its light changes.
 */
import { Group } from 'three'
import type { MeshStandardMaterial } from 'three'
import { useLoop, useTres } from '@tresjs/core'
import type { CollectibleModel } from '#shared/schemas/collectible'
import { loadCollectibleModel, shadeByFacing, stoneIdle, stoneLook, STONE_HIDDEN } from '~/utils/stoneModel'
import { stepReveal } from '~/utils/watcherModel'

const props = defineProps<{
    code: string
    model: CollectibleModel
    colour: string
    revealed: boolean
    animate: boolean
    active: boolean
}>()

const emit = defineEmits<{ ready: [], failed: [] }>()

const { invalidate } = useTres()

const spinner = new Group()
let unmounted = false
let material: MeshStandardMaterial | null = null
// Something changed that the next frame must show.
let stale = true

// Only its own copy of the material is disposed here; the geometry is shared.
loadCollectibleModel(props.code, props.model, props.colour).then((loaded) => {
    if (unmounted) {
        loaded.material.dispose()
        return
    }
    material = loaded.material
    shadeByFacing(material)
    material.emissive.set(props.colour)
    material.emissiveIntensity = STONE_HIDDEN.emissive
    spinner.add(loaded.object)
    stale = true
    emit('ready')
}, (error: unknown) => {
    if (import.meta.dev) console.info('[collectibles] 3D model unavailable, the mark shows instead', error)
    if (!unmounted) emit('failed')
})

watch(() => props.active, () => {
    stale = true
})

const { onBeforeRender } = useLoop()
let elapsed = 0
let reveal = 0

onBeforeRender(({ delta }) => {
    if (!props.active || !material) return
    const next = stepReveal(reveal, props.revealed, delta)
    if (!props.animate && next === reveal && !stale) return
    if (props.animate) elapsed += delta
    reveal = next
    stale = false
    spinner.rotation.y = stoneIdle(elapsed).spin
    material.emissiveIntensity = stoneLook(reveal).emissive
    invalidate()
})

onUnmounted(() => {
    unmounted = true
    material?.dispose()
})
</script>
