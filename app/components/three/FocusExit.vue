<template>
    <!-- Focus mode of a 3D screen: only the scene and this way back (Esc or F
         also leave it). Shared by the 3D timeline and the location screens. -->
    <div class="absolute end-4 top-4 z-20 tablet:end-gutter-d">
        <button
            ref="button"
            type="button"
            class="inline-flex h-11 items-center gap-2 rounded-card border border-border bg-bg-raised px-3.5 text-sm font-semibold text-fg shadow-raised transition-colors duration-150 hover:bg-surface"
            aria-keyshortcuts="Escape F"
            data-testid="focus-mode-exit"
            @click="$emit('exit')"
        >
            <Minimize2 class="size-4.5 shrink-0" aria-hidden="true" />
            {{ $t('three.camera.focusExit') }}
            <kbd class="hidden rounded-sm border border-border-strong px-1 font-body text-[0.6875rem] leading-4 text-fg-muted desktop:inline" aria-hidden="true">{{ EXIT_KEY }}</kbd>
        </button>
    </div>
</template>

<script setup lang="ts">
import { Minimize2 } from 'lucide-vue-next'

defineEmits<{ exit: [] }>()

/** Key cap next to Focus uit (a key name, not translated). */
const EXIT_KEY = 'Esc'

const button = ref<HTMLButtonElement | null>(null)

/** Moves keyboard focus to the way out (when focus mode starts). */
function focus() {
    button.value?.focus()
}

defineExpose({ focus })
</script>
