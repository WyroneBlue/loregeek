<template>
    <!-- papEw (list) / QNmlV (empty). "Alles gelezen" only while something is
         unread; no primary button. Text is rendered from type + data. -->
    <div class="mx-auto flex w-full max-w-[45rem] flex-col gap-6 pt-4 pb-10 desktop:pt-12" data-testid="notifications-page">
        <header class="flex items-center gap-2">
            <UiIconButton class="-ms-3" to="/" :label="$t('social.notifications.back')" :icon="ArrowLeft" mirror />
            <h1 class="type-display min-w-0 flex-1 text-title leading-none text-fg desktop:text-[3.5rem]">{{ $t('social.notifications.title') }}</h1>
            <button
                v-if="unreadCount > 0"
                type="button"
                class="-me-2 inline-flex min-h-11 shrink-0 items-center px-2 text-base font-semibold text-accent hover:text-accent-hover"
                data-testid="notifications-mark-all"
                @click="markAllRead"
            >{{ $t('social.notifications.markAllRead') }}</button>
        </header>

        <div v-if="status === 'loading' || status === 'idle'" class="flex flex-col gap-4" role="status" :aria-label="$t('social.notifications.loading')">
            <UiSkeleton v-for="n in 3" :key="n" class="h-16 w-full" />
        </div>

        <UiEmptyState
            v-else-if="status === 'error' && views.length === 0"
            :icon="CloudOff"
            :title="$t('social.notifications.errorTitle')"
            :body="$t('social.notifications.errorBody')"
        >
            <template #action>
                <UiButton variant="secondary" @click="refresh">{{ $t('social.notifications.retry') }}</UiButton>
            </template>
        </UiEmptyState>

        <template v-else>
            <!-- The list stays mounted when empty so a new notification grows in. -->
            <div v-show="views.length > 0" class="flex flex-col gap-6">
                <section v-for="entry in groups" :key="entry.group" class="flex flex-col" :aria-labelledby="`notifications-${entry.group}`">
                    <h2 :id="`notifications-${entry.group}`" class="text-base font-semibold text-fg-2">{{ $t(`social.notifications.groups.${entry.group}`) }}</h2>
                    <TransitionGroup tag="ul" :css="false" v-bind="listMotion" class="flex flex-col divide-y divide-border border-b border-border">
                        <li v-for="view in entry.items" :key="view.item.id">
                            <NotificationsNotificationRow :view="view" @open="markRead(view.item.id)" />
                        </li>
                    </TransitionGroup>
                </section>
                <NuxtLink to="/settings/notifications" class="-ms-1 inline-flex min-h-11 items-center self-start px-1 text-sm font-semibold text-accent hover:text-accent-hover">
                    {{ $t('social.notifications.settings') }}
                </NuxtLink>
            </div>

            <Transition name="lg-fade">
                <UiEmptyState
                    v-if="views.length === 0"
                    :icon="BellOff"
                    :title="$t('social.notifications.emptyTitle')"
                    :body="$t('social.notifications.emptyBody')"
                    data-testid="notifications-empty"
                >
                    <template #action>
                        <UiButton variant="secondary" to="/settings/notifications">{{ $t('social.notifications.settings') }}</UiButton>
                    </template>
                </UiEmptyState>
            </Transition>
        </template>

        <!-- Hunt slot after everything else, so nothing moves. -->
        <EasterEggsCollectibleSlot area="notifications" spot="page_end" class="ms-auto" />
    </div>
</template>

<script setup lang="ts">
import { ArrowLeft, BellOff, CloudOff } from 'lucide-vue-next'

definePageMeta({ middleware: 'auth' })

const { t } = useI18n()
const { views, groups, status, unreadCount, markRead, markAllRead, refresh } = useNotifications()
const { hooks: listMotion } = useListMotion()

useHead({ title: () => t('social.notifications.pageTitle') })

onMounted(() => {
    void refresh()
})
</script>
