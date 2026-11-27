<template>
    <!-- Hosts a lazily loaded 3D scene. Without WebGL, or when the scene
         throws, the #fallback slot renders instead (zEyZR). The default slot
         only mounts once WebGL is confirmed, so three.js is never fetched on
         devices that cannot use it. While the scene shows, zoom gestures
         zoom the scene and never the page (usePageZoomLock). -->
    <slot v-if="failed || supported === false" name="fallback" />
    <slot v-else-if="supported" />
</template>

<script setup lang="ts">
const emit = defineEmits<{ failed: [error: unknown] }>()

const { supported } = useWebglSupport()
const failed = ref(false)

// Error boundary: a scene that throws (lost context, shader error, chunk that
// failed to load) degrades to the fallback instead of breaking the page.
onErrorCaptured((error) => {
    failed.value = true
    emit('failed', error)
    if (import.meta.dev) console.error('[3d] scene failed', error)
    return false
})

// Pinch and ctrl + wheel over the HTML on top of the scene zoom the scene, not the page.
usePageZoomLock(() => supported.value === true && !failed.value)

function fail(error?: unknown): void {
    failed.value = true
    emit('failed', error)
}

defineExpose({ fail })
</script>
