<template>
    <!-- WGqbT / QwKCf (left column of W4fQ4r): add by username, requests,
         friends with their progress. -->
    <div class="flex flex-col gap-8" data-testid="friends-panel">
        <form class="flex flex-col gap-2" novalidate @submit.prevent="add">
            <div class="flex gap-3">
                <label :for="inputId" class="sr-only">{{ $t('social.friends.usernameLabel') }}</label>
                <div class="relative min-w-0 flex-1">
                    <AtSign class="pointer-events-none absolute inset-y-0 start-3.5 my-auto size-5 text-fg-muted" aria-hidden="true" />
                    <input
                        :id="inputId"
                        v-model="username"
                        type="text"
                        autocomplete="off"
                        autocapitalize="none"
                        spellcheck="false"
                        maxlength="21"
                        :placeholder="isDesktop ? $t('social.friends.usernamePlaceholderLong') : $t('social.friends.usernamePlaceholder')"
                        :aria-describedby="message ? messageId : undefined"
                        class="h-12 w-full rounded-control border border-border-strong bg-surface-2 ps-11 pe-3.5 text-ui text-fg placeholder:text-fg-muted hover:border-border-hover"
                        data-testid="friend-username"
                    >
                </div>
                <UiButton type="submit" :loading="adding" data-testid="friend-add">{{ $t('social.friends.add') }}</UiButton>
            </div>
            <p v-if="message" :id="messageId" role="status" :class="['text-meta', message.tone === 'danger' ? 'text-danger' : 'text-fg-2']" data-testid="friend-add-message">{{ message.text }}</p>
        </form>

        <div v-if="status === 'loading'" class="flex flex-col gap-4" role="status" :aria-label="$t('social.friends.loading')">
            <UiSkeleton v-for="n in 3" :key="n" class="h-16 w-full" />
        </div>

        <UiEmptyState
            v-else-if="status === 'error'"
            :icon="CloudOff"
            :title="$t('social.friends.errorTitle')"
            :body="$t('social.friends.errorBody')"
        >
            <template #action>
                <UiButton variant="secondary" @click="store.refresh()">{{ $t('social.friends.retry') }}</UiButton>
            </template>
        </UiEmptyState>

        <template v-else>
            <!-- Sections stay mounted when empty so the first row grows in too. -->
            <section v-show="incoming.length > 0" class="flex flex-col gap-4" aria-labelledby="friends-requests" data-testid="friend-requests">
                <h2 id="friends-requests" class="type-display text-[1.75rem] leading-none text-fg desktop:text-[2.5rem]">{{ $t('social.friends.requests', { n: incoming.length }) }}</h2>
                <TransitionGroup tag="ul" :css="false" v-bind="listMotion" class="flex flex-col gap-3">
                    <li v-for="item in incoming" :key="item.entry.id" class="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-card bg-surface p-4 desktop:px-5">
                        <UiAvatar :src="item.avatarUrl" alt="" size="md" class="desktop:size-14" />
                        <div class="flex min-w-28 flex-1 flex-col">
                            <p class="truncate text-base font-semibold text-fg" dir="auto">{{ item.name }}</p>
                            <p class="truncate text-sm text-fg-muted" dir="auto">{{ item.entry.username ? `@${item.entry.username}` : $t('social.friends.wantsToAdd') }}</p>
                        </div>
                        <div class="ms-auto flex items-center gap-2">
                            <UiButton variant="ghost" size="sm" :aria-label="$t('social.friends.declineName', { name: item.name })" @click="remove(item.entry.id, 'declined')">{{ $t('social.friends.decline') }}</UiButton>
                            <UiButton size="sm" :aria-label="$t('social.friends.acceptName', { name: item.name })" data-testid="friend-accept" @click="accept(item.entry.id)">{{ $t('social.friends.accept') }}</UiButton>
                        </div>
                    </li>
                </TransitionGroup>
            </section>

            <section v-show="friends.length > 0" class="flex flex-col gap-4" aria-labelledby="friends-list" data-testid="friend-list">
                <h2 id="friends-list" class="type-display text-[1.75rem] leading-none text-fg desktop:text-[2.5rem]">{{ $t('social.friends.yours', { n: friends.length }) }}</h2>
                <TransitionGroup tag="ul" :css="false" v-bind="listMotion" class="flex flex-col gap-5">
                    <li v-for="item in friends" :key="item.entry.id" class="flex items-center gap-4" data-testid="friend-row">
                        <UiAvatar :src="item.avatarUrl" alt="" size="md" class="desktop:size-14" />
                        <div class="flex min-w-0 flex-1 flex-col gap-1.5">
                            <div class="flex items-baseline justify-between gap-3">
                                <p class="truncate text-base font-semibold text-fg" dir="auto">{{ item.name }}</p>
                                <p v-if="item.progress" class="shrink-0 text-sm font-semibold tabular-nums text-fg" data-testid="friend-progress">{{ $t('social.friends.progress', { watched: item.progress.watched, total: item.progress.total }) }}</p>
                            </div>
                            <template v-if="item.progress">
                                <UiProgressBar :value="item.progress.watched" :max="item.progress.total" :label="$t('social.friends.progressAria', { name: item.name })" />
                                <p class="text-sm text-fg-muted">
                                    {{ $t('social.friends.meta', { levelName: $t(`profile.levelNames.${item.progress.levelTitle}`), level: item.progress.level, gap: gapLabel(item.progress.gap) }) }}
                                </p>
                            </template>
                            <p v-else class="text-sm text-fg-muted">{{ $t('social.friends.private') }}</p>
                        </div>
                        <UiIconButton :label="$t('social.friends.removeName', { name: item.name })" :icon="UserMinus" size="sm" @click="askRemove(item.entry.id, item.name)" />
                    </li>
                </TransitionGroup>
            </section>

            <section v-show="outgoing.length > 0" class="flex flex-col gap-3" aria-labelledby="friends-sent" data-testid="friend-outgoing">
                <h2 id="friends-sent" class="text-base font-semibold text-fg-2">{{ $t('social.friends.sent', { n: outgoing.length }) }}</h2>
                <TransitionGroup tag="ul" :css="false" v-bind="listMotion" class="flex flex-col divide-y divide-border">
                    <li v-for="item in outgoing" :key="item.entry.id" class="flex min-h-16 items-center gap-4 py-2">
                        <UiAvatar :src="item.avatarUrl" alt="" size="md" />
                        <div class="flex min-w-0 flex-1 flex-col">
                            <p class="truncate text-base text-fg" dir="auto">{{ item.name }}</p>
                            <p class="text-sm text-fg-muted">{{ $t('social.friends.waiting') }}</p>
                        </div>
                        <UiButton variant="ghost" size="sm" :aria-label="$t('social.friends.cancelName', { name: item.name })" @click="remove(item.entry.id, 'cancelled')">{{ $t('social.friends.cancel') }}</UiButton>
                    </li>
                </TransitionGroup>
            </section>

            <Transition name="lg-fade">
                <UiEmptyState
                    v-if="friends.length === 0 && incoming.length === 0"
                    :icon="Users"
                    :title="$t('social.friends.emptyTitle')"
                    :body="ownUsername ? $t('social.friends.emptyBody', { username: `@${ownUsername}` }) : $t('social.friends.emptyBodyNoName')"
                    data-testid="friends-empty"
                >
                    <template v-if="ownUsername" #action>
                        <UiButton variant="secondary" data-testid="friends-share" @click="shareUsername">{{ $t('social.friends.share') }}</UiButton>
                    </template>
                </UiEmptyState>
            </Transition>
        </template>

        <UiDialog v-model:open="removeOpen" :title="$t('social.friends.removeTitle', { name: removeName })" :description="$t('social.friends.removeBody')">
            <template #actions="{ close }">
                <UiButton variant="secondary" @click="close">{{ $t('social.friends.keep') }}</UiButton>
                <UiButton variant="danger" @click="confirmRemove">{{ $t('social.friends.remove') }}</UiButton>
            </template>
        </UiDialog>
    </div>
</template>

<script setup lang="ts">
import { AtSign, CloudOff, UserMinus, Users } from 'lucide-vue-next'
import type { AddFriendResult } from '~/stores/friends'

const store = useFriendsStore()
const profile = useProfileStore()
const toast = useToast()
const { t } = useI18n()
const { friends, incoming, outgoing, gapLabel, status } = useFriends()
const { hooks: listMotion } = useListMotion()

const inputId = `friend-username-${useId()}`
const messageId = `${inputId}-message`
const username = ref('')
const adding = ref(false)
const message = ref<{ text: string, tone: 'neutral' | 'danger' } | null>(null)
const ownUsername = computed(() => profile.profile?.username ?? null)
const { width } = useViewport()
const isDesktop = computed(() => width.value >= 1200)

const RESULT_TONE: Record<AddFriendResult, 'neutral' | 'danger'> = { sent: 'neutral', not_found: 'danger', self: 'danger', exists: 'danger', error: 'danger' }

async function add() {
    const name = username.value.trim().replace(/^@/, '')
    if (!name) {
        message.value = { text: t('social.friends.result.empty'), tone: 'danger' }
        return
    }
    adding.value = true
    try {
        const result = await store.add(name)
        message.value = { text: t(`social.friends.result.${result}`, { username: `@${name.toLowerCase()}` }), tone: RESULT_TONE[result] }
        if (result === 'sent') username.value = ''
    }
    finally {
        adding.value = false
    }
}

async function accept(id: string) {
    try {
        await store.accept(id)
        toast.show({ message: t('social.friends.accepted'), tone: 'success' })
    }
    catch {
        toast.show({ message: t('social.friends.failed'), tone: 'danger' })
    }
}

async function remove(id: string, kind: 'declined' | 'cancelled' | 'removed') {
    try {
        await store.remove(id)
        toast.show({ message: t(`social.friends.${kind}`) })
    }
    catch {
        toast.show({ message: t('social.friends.failed'), tone: 'danger' })
    }
}

const removeOpen = ref(false)
const removeId = ref<string | null>(null)
const removeName = ref('')

function askRemove(id: string, name: string) {
    removeId.value = id
    removeName.value = name
    removeOpen.value = true
}

async function confirmRemove() {
    removeOpen.value = false
    if (removeId.value) await remove(removeId.value, 'removed')
}

async function shareUsername() {
    if (!ownUsername.value) return
    const text = t('social.friends.shareText', { username: `@${ownUsername.value}` })
    try {
        if (navigator.share) {
            await navigator.share({ text })
            return
        }
        await navigator.clipboard.writeText(`@${ownUsername.value}`)
        toast.show({ message: t('social.friends.copied'), tone: 'success' })
    }
    catch {
        // Share sheet dismissed or clipboard blocked: nothing to do.
    }
}
</script>
