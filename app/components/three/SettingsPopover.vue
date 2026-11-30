<template>
    <!-- Desktop 3D settings popover (v3, variant A): tabs with two columns,
         "Standaard herstellen" in the header row. Opens under Weergave in the top-end
         toolbar; Esc, × or a press outside closes it and focus returns to the
         trigger. Shared by the 3D timeline and the location screens; `scene`
         filters the options (View3dSettings). Touch hosts use the sheet. -->
    <div
        v-if="open"
        :id="id"
        ref="popoverEl"
        role="dialog"
        :aria-labelledby="`${id}-title`"
        :class="['pointer-events-auto absolute end-4 z-10 flex max-h-[calc(100dvh-var(--lg-nav-height)-6rem)] w-[min(760px,calc(100vw-48px))] origin-top-right flex-col gap-3.5 overflow-y-auto rounded-card border border-border-strong bg-bg-raised p-5 shadow-raised rtl:origin-top-left', SCENE_PANEL_TOP]"
        data-testid="view3d-popover"
        @keydown.esc.stop="close"
    >
        <div class="flex items-center gap-2">
            <h2 :id="`${id}-title`" class="type-display flex-1 text-2xl text-fg">{{ $t('three.settings.title') }}</h2>
            <UiButton variant="ghost" size="sm" :icon="RotateCcw" data-testid="view3d-reset" @click="resetSettings">{{ $t('three.settings.reset') }}</UiButton>
            <UiIconButton :icon="X" :label="$t('three.settings.close')" size="md" @click="close" />
        </div>
        <ThreeView3dSettings layout="columns" :scene="scene" />
    </div>
</template>

<script setup lang="ts">
import { RotateCcw, X } from 'lucide-vue-next'
import { SCENE_PANEL_TOP } from '~/utils/sceneChrome'

const props = withDefaults(defineProps<{
    open: boolean
    /** Weergave in the toolbar: it toggles the popover itself and gets focus back. */
    trigger: HTMLElement | null
    id: string
    scene?: 'timeline' | 'earth' | 'location'
}>(), { scene: 'timeline' })

const emit = defineEmits<{ 'update:open': [open: boolean] }>()

const { resetSettings } = useView3dReset()
const popoverEl = ref<HTMLElement | null>(null)

function close() {
    emit('update:open', false)
    nextTick(() => props.trigger?.focus())
}

/** Elements a press can give focus to on purpose; a press elsewhere only focuses a container such as <main>. */
const INTERACTIVE = 'button, a[href], input, select, textarea, [role="button"], [role="radio"], [role="option"], [role="combobox"], [role="switch"], [contenteditable="true"]'

// A press outside closes the popover (POLISH rule 5). The trigger is
// excluded: it toggles the popover itself. A press on another control keeps
// the focus it gives that control; otherwise (the scene, empty space) focus
// returns to the trigger, after the browser has handled the press.
function onPointerDown(event: PointerEvent) {
    if (!props.open) return
    const target = event.target instanceof Node ? event.target : null
    if (!target || popoverEl.value?.contains(target) || props.trigger?.contains(target)) return
    emit('update:open', false)
    setTimeout(() => {
        const active = document.activeElement
        if (!active || !active.matches(INTERACTIVE)) props.trigger?.focus()
    }, 0)
}
onMounted(() => document.addEventListener('pointerdown', onPointerDown))
onBeforeUnmount(() => document.removeEventListener('pointerdown', onPointerDown))

// The popover takes focus when it opens: the open tab.
watch([() => props.open, popoverEl], ([open, el]) => {
    if (open && el) nextTick(() => el.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.focus())
})
</script>
