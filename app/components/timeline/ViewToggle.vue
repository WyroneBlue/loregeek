<template>
    <!-- "Lijst | 3D" (LRGUI / OJBCX / nPwc3). A radiogroup with roving
         focus; the choice is stored on this device. -->
    <div
        ref="groupEl"
        role="radiogroup"
        :aria-label="$t('timeline.view.label')"
        :class="['flex gap-0.5', bare ? '' : 'rounded-control bg-surface-2/90 p-0.75', block ? 'w-full' : 'w-fit']"
        data-testid="view-toggle"
        @keydown="onKeydown"
    >
        <button
            v-for="option in options"
            :key="option.value"
            type="button"
            role="radio"
            :aria-checked="view === option.value"
            :tabindex="view === option.value ? 0 : -1"
            :data-view="option.value"
            :class="[
                'inline-flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-control-inner border px-2.5 text-meta font-semibold transition-colors duration-150',
                block && 'flex-1 text-sm',
                view === option.value ? 'border-border bg-surface text-fg' : 'border-transparent text-fg-muted hover:text-fg-2',
            ]"
            @click="select(option.value)"
        >
            <component :is="option.icon" class="size-4" aria-hidden="true" />
            {{ option.label }}
        </button>
    </div>
</template>

<script setup lang="ts">
import { List, Orbit } from 'lucide-vue-next'
import type { TimelineView } from '~/utils/view3d'

withDefaults(defineProps<{
    block?: boolean
    /** Inside a toolbar that already draws the surface (desktop 3D timeline). */
    bare?: boolean
}>(), { block: false, bare: false })

const { t } = useI18n()
const store = useView3dStore()
store.ensureHydrated()
const groupEl = ref<HTMLElement | null>(null)

const view = computed(() => store.timelineView)
const options = computed(() => [
    { value: 'list' as const, label: t('timeline.view.list'), icon: List },
    { value: '3d' as const, label: t('timeline.view.3d'), icon: Orbit },
])

/**
 * The list and the 3D view each render their own toggle, so after a switch
 * focus moves to the visible toggle of the new view instead of getting lost.
 */
async function select(value: TimelineView) {
    if (value === store.timelineView) return
    const hadFocus = Boolean(groupEl.value?.contains(document.activeElement))
    store.setTimelineView(value)
    if (!hadFocus) return
    await nextTick()
    await nextTick()
    const target = [...document.querySelectorAll<HTMLButtonElement>(`[data-testid="view-toggle"] [data-view="${value}"]`)]
        .find(el => el.offsetParent !== null)
    target?.focus()
}

function onKeydown(event: KeyboardEvent) {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return
    event.preventDefault()
    // Two options: every arrow key moves to the other one.
    const next = event.key === 'Home' ? 'list' : event.key === 'End' ? '3d' : view.value === 'list' ? '3d' : 'list'
    void select(next)
}
</script>
