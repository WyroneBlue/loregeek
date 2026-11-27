<template>
    <!-- Plan list (l6SmiX / Q00P2): the titles in viewing order, numbered,
         with the goal (flag) last. The first number is the accent. -->
    <TransitionGroup tag="ol" :css="false" v-bind="listMotion" class="flex flex-col" :aria-label="$t('plan.list.label')" data-testid="plan-list">
        <li
            v-for="(item, index) in items"
            :key="item.slug"
            class="flex items-center gap-3 border-b border-border py-2 desktop:gap-4 desktop:py-2.5"
            data-testid="plan-item"
            :data-slug="item.slug"
        >
            <span
                :class="['type-display w-5.5 shrink-0 text-[1.375rem] leading-none desktop:w-7 desktop:text-[1.625rem]', index === 0 ? 'text-accent' : 'text-fg-muted']"
                aria-hidden="true"
            >{{ index + 1 }}</span>
            <span class="w-8 shrink-0 desktop:w-9">
                <UiPoster :src="item.poster" alt="" size="fill" />
            </span>
            <span class="min-w-0 flex-1 text-sm font-medium text-fg desktop:text-ui">{{ item.title }}</span>
            <span class="shrink-0 text-meta text-fg-muted desktop:text-sm">{{ item.runtime }}</span>
        </li>
        <li key="plan-goal" class="flex items-center gap-3 py-2 desktop:gap-4 desktop:py-2.5" data-testid="plan-goal" :data-slug="goal.slug">
            <span class="flex w-5.5 shrink-0 justify-center desktop:w-7">
                <Flag class="size-5 text-accent" aria-hidden="true" />
            </span>
            <span class="w-8 shrink-0 desktop:w-9">
                <UiPoster :src="goal.poster" alt="" size="fill" />
            </span>
            <span class="min-w-0 flex-1 text-sm font-semibold text-fg desktop:text-ui">
                <span class="sr-only">{{ $t('plan.list.goal', { title: goal.title }) }}</span>
                <span aria-hidden="true">{{ goal.title }}</span>
            </span>
            <span class="shrink-0 text-meta text-fg-muted desktop:text-sm">{{ goal.runtime }}</span>
        </li>
    </TransitionGroup>
</template>

<script setup lang="ts">
import { Flag } from 'lucide-vue-next'

interface PlanListItem {
    slug: string
    title: string
    poster: string | null
    /** Formatted runtime ("1u 55m"); empty when unknown. */
    runtime: string
}

defineProps<{
    items: readonly PlanListItem[]
    goal: PlanListItem
}>()

const { hooks: listMotion } = useListMotion()
</script>
