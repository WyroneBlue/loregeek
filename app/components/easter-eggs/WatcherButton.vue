<template>
    <!-- Keyboard and screen-reader access to The Watcher while he is in view:
         an invisible button over his place in the scene (the canvas itself is
         aria-hidden and pointer-only). It shows a focus ring when tabbed to. -->
    <button
        v-if="screen"
        type="button"
        class="fixed z-10 -translate-x-1/2 -translate-y-1/2 rounded-full bg-transparent"
        :style="{ left: `${screen.x}px`, top: `${screen.y}px`, width: `${screen.size}px`, height: `${screen.size}px` }"
        :aria-label="$t('extras.watcher.button')"
        data-testid="watcher-button"
        @click="$emit('found')"
    />
</template>

<script setup lang="ts">
import type { WatcherScreen } from '~/types/universe'

defineProps<{ screen: WatcherScreen | null }>()
defineEmits<{ found: [] }>()
</script>
