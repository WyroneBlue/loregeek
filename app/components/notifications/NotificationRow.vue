<template>
    <!-- One notification (papEw / qp6sb). The whole row is one link: it marks
         the item read and opens its target. Unread = bold text + accent dot. -->
    <component
        :is="view.to ? NuxtLink : 'div'"
        :to="view.to ?? undefined"
        :class="[
            'flex w-full items-start gap-4 text-start',
            compact ? 'min-h-14 px-0 py-3' : 'min-h-16 py-4',
            view.to && 'rounded-control-inner transition-colors duration-150 hover:bg-surface/50',
        ]"
        :data-read="view.item.read"
        :data-type="view.item.type"
        data-testid="notification-row"
        @click="$emit('open', view)"
    >
        <span :class="['flex shrink-0 items-center justify-center rounded-full bg-surface', compact ? 'size-10' : 'size-12']">
            <component :is="icon" :class="['size-5', view.item.type === 'badge' || view.item.type === 'level_up' ? 'text-accent' : 'text-fg-2']" aria-hidden="true" />
        </span>
        <span class="flex min-w-0 flex-1 flex-col gap-1">
            <span :class="['text-fg', compact ? 'text-ui' : 'text-base desktop:text-ui', view.item.read ? 'font-normal' : 'font-semibold']">{{ view.text }}</span>
            <span class="text-sm text-fg-muted">{{ view.time }}</span>
            <span
                v-if="view.request && !compact"
                class="mt-1 inline-flex min-h-11 items-center self-start rounded-control border border-border bg-surface-2 px-4 text-sm font-semibold text-fg"
                aria-hidden="true"
            >{{ $t('social.notifications.viewRequest') }}</span>
        </span>
        <span v-if="!view.item.read" class="mt-2 size-2.5 shrink-0 rounded-full bg-accent" aria-hidden="true" />
        <span v-if="!view.item.read" class="sr-only">{{ $t('social.notifications.unread') }}</span>
    </component>
</template>

<script setup lang="ts">
import { Bell, CalendarClock, CalendarDays, ChevronsUp, CircleHelp, Ticket, UserPlus } from 'lucide-vue-next'
import type { Component } from 'vue'
import { NuxtLink } from '#components'
import type { NotificationView } from '~/composables/useNotifications'
import type { NotificationType } from '~/utils/notifications'
import { badges } from '~/data/catalog'
import { badgeIcon } from '~/utils/badgeIcons'

const props = withDefaults(defineProps<{
    view: NotificationView
    /** Dropdown (qp6sb): smaller rows, no request button. */
    compact?: boolean
}>(), { compact: false })

defineEmits<{ open: [view: NotificationView] }>()

const ICONS: Record<NotificationType, Component> = {
    new_release: CalendarDays,
    ticket_available: Ticket,
    badge: Bell,
    level_up: ChevronsUp,
    friend: UserPlus,
    plan_reminder: CalendarClock,
    quiz: CircleHelp,
}

const icon = computed<Component>(() => {
    if (props.view.item.type === 'badge') {
        const code = props.view.item.data.badge_code
        const badge = badges.find(entry => entry.code === code)
        if (badge) return badgeIcon(badge.icon)
    }
    return ICONS[props.view.item.type]
})
</script>
