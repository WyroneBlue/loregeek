<template>
    <!-- The other places of the origin title (uTVdg callout 2): chips on
         mobile and tablet, a list in the start panel on desktop. Switching
         replaces the history entry, so Back still leads to the title. The
         page hides it when the title has a single place. -->
    <nav v-if="items.length > 1" :aria-label="heading" data-testid="location-switcher" :data-variant="variant">
        <ul v-if="variant === 'chips'" class="flex gap-1 overflow-x-auto">
            <li v-for="item in items" :key="item.id" class="shrink-0">
                <LocationChip
                    :kind="item.kind"
                    :label="item.label"
                    :parent="item.parentLabel"
                    :to="item.to"
                    replace
                    :current="item.current"
                />
            </li>
        </ul>

        <div v-else class="flex flex-col gap-1">
            <p v-if="showHeading" class="text-meta font-medium text-fg-muted">{{ heading }}</p>
            <ul class="flex flex-col gap-1">
                <li v-for="item in items" :key="item.id">
                    <NuxtLink
                        :to="item.to"
                        replace
                        :aria-current="item.current ? 'page' : undefined"
                        :class="[
                            'flex min-h-11 items-center justify-between gap-3 rounded-control-inner px-3 transition-colors duration-150',
                            item.current ? 'bg-surface' : 'hover:bg-surface/60',
                        ]"
                        data-testid="location-switcher-item"
                        :data-kind="item.kind"
                        :data-current="item.current ? 'true' : undefined"
                    >
                        <span class="flex min-w-0 items-center gap-1.5">
                            <Lock v-if="item.kind === 'locked'" :class="['size-3.5 shrink-0', item.current ? 'text-fg' : 'text-fg-2']" aria-hidden="true" />
                            <span :class="['truncate text-sm', item.current ? 'font-semibold text-fg' : 'font-medium text-fg-2']">{{ item.label }}</span>
                        </span>
                        <span class="shrink-0 text-meta text-fg-muted">{{ item.parentLabel ?? item.typeLabel }}</span>
                    </NuxtLink>
                </li>
            </ul>
        </div>
    </nav>
</template>

<script setup lang="ts">
import { Lock } from 'lucide-vue-next'
import type { LocationSwitcherItem } from '~/composables/useLocationScreen'

withDefaults(defineProps<{
    items: LocationSwitcherItem[]
    /** "Locaties in Thor" (visible on desktop, the nav label everywhere). */
    heading: string
    variant?: 'chips' | 'list'
    /** The visible heading above the list (off where the host shows it, the location screen's start panel). */
    showHeading?: boolean
}>(), { variant: 'chips', showHeading: true })
</script>
