<template>
    <!-- OJBCX / mqcvj: the 3D view settings. Hosted in a sheet on mobile and
         tablet, in a popover on desktop. Every change is stored right away. -->
    <div class="flex flex-col gap-4" data-testid="view3d-settings">
        <div class="flex flex-col gap-2">
            <p :id="`${uid}-shape`" class="text-meta font-semibold text-fg-2">{{ $t('three.settings.shape') }}</p>
            <UiSegmentedControl
                :model-value="settings.shape"
                :options="shapeOptions"
                :label="$t('three.settings.shape')"
                data-testid="view3d-shape"
                @update:model-value="store.update({ shape: $event as View3dShape })"
            />
        </div>
        <div class="flex flex-col gap-2">
            <p class="text-meta font-semibold text-fg-2">{{ $t('three.settings.movement') }}</p>
            <UiSegmentedControl
                :model-value="settings.movement"
                :options="movementOptions"
                :label="$t('three.settings.movement')"
                @update:model-value="store.update({ movement: $event as View3dMovement })"
            />
        </div>
        <div class="flex flex-col gap-2">
            <p class="text-meta font-semibold text-fg-2">{{ $t('three.settings.quality') }}</p>
            <UiSegmentedControl
                :model-value="settings.quality"
                :options="qualityOptions"
                :label="$t('three.settings.quality')"
                data-testid="view3d-quality"
                @update:model-value="store.update({ quality: $event as View3dQuality })"
            />
        </div>

        <ul class="overflow-hidden rounded-card bg-surface">
            <li class="flex items-center gap-3 border-b border-border py-1.5 ps-4 pe-2">
                <span :id="`${uid}-prev-next`" class="flex-1 text-ui font-medium text-fg">{{ $t('three.settings.prevNext') }}</span>
                <UiToggleSwitch
                    :model-value="settings.prevNext"
                    :aria-labelledby="`${uid}-prev-next`"
                    @update:model-value="store.update({ prevNext: $event })"
                />
            </li>
            <li class="flex items-center gap-3 py-1.5 ps-4 pe-2">
                <span :id="`${uid}-titles`" class="flex-1 text-ui font-medium text-fg">{{ $t('three.settings.posterTitles') }}</span>
                <UiToggleSwitch
                    :model-value="settings.posterTitles"
                    :aria-labelledby="`${uid}-titles`"
                    @update:model-value="store.update({ posterTitles: $event })"
                />
            </li>
        </ul>

        <p class="flex gap-2.5 rounded-control bg-surface-2 px-3.5 py-3 text-meta text-fg-2">
            <Info class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>{{ $t('three.settings.reducedMotion') }}</span>
        </p>
    </div>
</template>

<script setup lang="ts">
import { Info } from 'lucide-vue-next'
import type { View3dMovement, View3dQuality, View3dShape } from '~/utils/view3d'

const { t } = useI18n()
const { store, settings } = useView3d()
const uid = useId()

const shapeOptions = computed(() => [
    { value: 'spiral', label: t('three.settings.spiral') },
    { value: 'helix', label: t('three.settings.helix') },
])
const movementOptions = computed(() => [
    { value: 'snap', label: t('three.settings.snap') },
    { value: 'free', label: t('three.settings.free') },
])
const qualityOptions = computed(() => [
    { value: 'low', label: t('three.settings.low') },
    { value: 'medium', label: t('three.settings.medium') },
    { value: 'high', label: t('three.settings.high') },
])
</script>
