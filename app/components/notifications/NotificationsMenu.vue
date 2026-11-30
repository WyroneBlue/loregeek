<template>
    <!-- qp6sb: the bell in the desktop nav opens the latest notifications in
         a dropdown; "Alle meldingen" opens the page. Guests get a plain link.
         Shared dropdown (POLISH siHJi): grows from the bell (origin top end),
         200 ms in / 150 ms out, mounted only while open (like the search
         dropdown), closes on outside press and Esc. -->
    <div ref="rootEl" class="relative">
        <UiIconButton
            v-if="!signedIn"
            to="/notifications"
            :label="$t('nav.notifications')"
            :icon="Bell"
            size="md"
        />
        <template v-else>
            <button
                ref="buttonEl"
                type="button"
                :aria-label="unreadCount > 0 ? $t('social.notifications.bellUnread', { n: unreadCount }, unreadCount) : $t('nav.notifications')"
                :data-tooltip="$t('nav.notifications')"
                aria-haspopup="dialog"
                :aria-expanded="open"
                :aria-controls="panelId"
                class="relative inline-flex size-11 items-center justify-center rounded-full text-fg-2 transition-colors duration-150 hover:bg-surface-2/50 hover:text-fg"
                data-testid="notifications-bell"
                @click="toggle"
            >
                <Bell class="size-5" aria-hidden="true" />
                <span v-if="unreadCount > 0" class="absolute end-2.5 top-2.5 size-2.5 rounded-full border-2 border-bg-raised bg-accent" aria-hidden="true" data-testid="notifications-dot" />
            </button>
            <Transition name="lg-popover">
                <div
                    v-if="open"
                    :id="panelId"
                    role="dialog"
                    :aria-labelledby="`${panelId}-title`"
                    class="surface-popover absolute end-0 top-full z-40 mt-2 flex w-[25rem] origin-top-right flex-col px-5 pt-4 pb-3 rtl:origin-top-left"
                    data-testid="notifications-menu"
                >
                    <div class="flex items-center justify-between gap-3">
                        <h2 :id="`${panelId}-title`" class="type-display text-[1.625rem] leading-none text-fg">{{ $t('social.notifications.title') }}</h2>
                        <button
                            v-if="unreadCount > 0"
                            type="button"
                            class="-me-2 inline-flex min-h-11 items-center px-2 text-sm font-semibold text-accent hover:text-accent-hover"
                            data-testid="notifications-menu-mark-all"
                            @click="markAllRead"
                        >{{ $t('social.notifications.markAllRead') }}</button>
                    </div>
                    <Transition name="lg-fade">
                        <UiEmptyState
                            v-if="latest.length === 0"
                            :icon="BellOff"
                            :title="$t('social.notifications.emptyTitle')"
                            :body="$t('social.notifications.emptyBody')"
                            heading-tag="h3"
                            size="sm"
                            data-testid="notifications-menu-empty"
                        />
                    </Transition>
                    <TransitionGroup
                        tag="ul"
                        :css="false"
                        class="flex flex-col divide-y divide-border border-b border-border empty:hidden"
                        v-bind="listMotion"
                    >
                        <li v-for="view in latest" :key="view.item.id">
                            <NotificationsNotificationRow :view="view" compact @open="openItem(view.item.id)" />
                        </li>
                    </TransitionGroup>
                    <NuxtLink
                        to="/notifications"
                        class="mt-1 inline-flex min-h-11 items-center self-start text-sm font-semibold text-accent hover:text-accent-hover"
                        data-testid="notifications-menu-all"
                        @click="close(false)"
                    >{{ $t('social.notifications.all') }}</NuxtLink>
                </div>
            </Transition>
        </template>
    </div>
</template>

<script setup lang="ts">
import { Bell, BellOff } from 'lucide-vue-next'

const MENU_ITEMS = 4

const user = useSupabaseUser()
const route = useRoute()
const { views, unreadCount, markRead, markAllRead } = useNotifications()

const signedIn = computed(() => !!user.value)
const open = ref(false)
const rootEl = ref<HTMLElement | null>(null)
const buttonEl = ref<HTMLButtonElement | null>(null)
const panelId = `notifications-menu-${useId()}`
const latest = computed(() => views.value.slice(0, MENU_ITEMS))

function close(focusButton: boolean) {
    if (!open.value) return
    open.value = false
    if (focusButton) buttonEl.value?.focus()
}

function toggle() {
    open.value = !open.value
}

function openItem(id: number) {
    void markRead(id)
    close(false)
}

const { hooks: listMotion } = useListMotion()
usePopover({ open, root: rootEl, trigger: buttonEl, onClose: () => close(false) })

watch(() => route.fullPath, () => close(false))
</script>
