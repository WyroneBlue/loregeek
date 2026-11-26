<template>
    <!-- One badge group (dcwhr / OO3KV): 4 per row on mobile, 5 (artifacts)
         or 7 (milestones) on desktop. Every medal opens the badge sheet. -->
    <section class="flex flex-col gap-5" :aria-labelledby="headingId" :data-testid="`badge-group-${group}`">
        <h2 :id="headingId" class="type-display text-[1.75rem] leading-none text-fg desktop:text-[2.5rem]">
            {{ $t(`badges.groups.${group}`, { count: earned, total: items.length }) }}
        </h2>
        <ul :class="['grid grid-cols-4 gap-x-1 gap-y-6 tablet:grid-cols-5', group === 'milestone' ? 'desktop:grid-cols-7' : 'desktop:grid-cols-5']">
            <li v-for="item in items" :key="item.code" class="flex min-w-0 justify-center">
                <button
                    type="button"
                    class="flex w-full max-w-28 min-h-11 justify-center rounded-card p-0.5 transition-colors duration-150 hover:bg-surface/60"
                    :aria-label="$t('badges.open', { name: name(item.code), status: sub(item) })"
                    :data-code="item.code"
                    :data-earned="item.earned"
                    data-testid="badge-tile"
                    @click="$emit('select', item.code)"
                >
                    <UiBadgeMedal
                        class="w-full!"
                        :name="name(item.code)"
                        :sub="sub(item)"
                        :earned="item.earned"
                        :icon="icon(item.badge)"
                    />
                </button>
            </li>
        </ul>
    </section>
</template>

<script setup lang="ts">
import type { BadgeView } from '~/composables/useBadges'

const props = defineProps<{
    group: 'artifact' | 'milestone'
    items: readonly BadgeView[]
}>()
defineEmits<{ select: [code: string] }>()

const { name, sub, icon } = useBadges()
const headingId = `badge-group-${useId()}`
const earned = computed(() => props.items.filter(item => item.earned).length)
</script>
