<template>
    <!-- Q1PAu (mobile) / Xx6Lv (desktop, a dialog-style card). Avatar = a
         poster from the whole timeline, stored as its TMDB path ("/abc.jpg");
         username uses the same rule and availability check as V2ANM. -->
    <div class="mx-auto w-full max-w-[49rem] pt-4 pb-10 desktop:pt-16" data-testid="profile-edit-page">
        <form
            class="flex flex-col gap-6 desktop:gap-5 desktop:rounded-sheet desktop:border desktop:border-border desktop:bg-bg-raised desktop:p-10"
            novalidate
            data-testid="profile-edit-form"
            @submit.prevent="submit"
        >
            <header class="flex items-center gap-2 desktop:justify-between">
                <UiIconButton class="-ms-3 desktop:hidden" to="/profile" :label="$t('profileEdit.close')" :icon="X" />
                <h1 class="type-display text-title leading-none text-fg desktop:text-[2.5rem]">{{ $t('profileEdit.title') }}</h1>
                <div class="hidden desktop:block">
                    <UiIconButton class="-me-3" to="/profile" :label="$t('profileEdit.close')" :icon="X" />
                </div>
            </header>

            <div class="flex justify-center desktop:hidden">
                <UiAvatar :src="previewUrl" :alt="$t('profileEdit.avatarCurrent')" size="xl" class="border-2 border-accent" data-testid="avatar-preview" />
            </div>

            <fieldset class="flex flex-col gap-4">
                <legend class="sr-only">{{ $t('profileEdit.avatarLegend') }}</legend>
                <div class="grid grid-cols-3 gap-3 desktop:grid-cols-6 desktop:gap-2.5" data-testid="avatar-options">
                    <label
                        v-for="option in visibleOptions"
                        :key="option.slug"
                        class="group relative block cursor-pointer"
                        :data-slug="option.slug"
                    >
                        <input
                            v-model="avatarPath"
                            type="radio"
                            name="avatar"
                            :value="option.path"
                            class="peer sr-only"
                            :aria-label="$t('profileEdit.posterOption', { title: option.title })"
                        >
                        <span
                            :class="[
                                'block aspect-[8/7] overflow-hidden rounded-control border-2 bg-surface-2 desktop:aspect-[2/3]',
                                'peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent',
                                avatarPath === option.path ? 'border-accent' : 'border-transparent group-hover:border-border-strong',
                            ]"
                        >
                            <img :src="option.url" alt="" class="size-full object-cover object-top" loading="lazy" decoding="async" @error="hideBrokenImage">
                        </span>
                        <span
                            v-if="avatarPath === option.path"
                            class="absolute end-2 top-2 inline-flex size-7 items-center justify-center rounded-full bg-accent text-on-accent"
                            aria-hidden="true"
                        >
                            <Check class="size-4" stroke-width="3" />
                        </span>
                    </label>
                </div>
                <button
                    v-if="!showAllPosters && options.length > visibleOptions.length"
                    type="button"
                    class="inline-flex min-h-11 items-center self-start text-ui font-semibold text-accent hover:text-accent-hover"
                    data-testid="avatar-more"
                    @click="showAllPosters = true"
                >
                    {{ $t('profileEdit.morePosters') }}
                </button>
                <p class="text-ui text-fg-muted desktop:text-sm">{{ $t('profileEdit.avatarHint') }}</p>
            </fieldset>

            <div class="flex flex-col gap-6 desktop:grid desktop:grid-cols-2 desktop:gap-4">
                <UiInput
                    v-model="displayName"
                    :label="$t('profileEdit.displayName')"
                    name="nickname"
                    autocomplete="nickname"
                    :maxlength="DISPLAY_NAME_MAX"
                    data-testid="display-name-field"
                />
                <AuthUsernameField :check="check" />
            </div>

            <p v-if="saveFailed" class="text-sm text-danger" role="alert" data-testid="profile-edit-error">{{ $t('profileEdit.saveFailed') }}</p>

            <div class="flex flex-col gap-3 desktop:flex-row desktop:justify-end">
                <div class="hidden desktop:block">
                    <UiButton variant="secondary" to="/profile">{{ $t('profileEdit.cancel') }}</UiButton>
                </div>
                <UiButton type="submit" block class="desktop:w-auto" :loading="saving" data-testid="profile-edit-save">{{ $t('profileEdit.save') }}</UiButton>
            </div>
        </form>
    </div>
</template>

<script setup lang="ts">
import { Check, X } from 'lucide-vue-next'
import { avatarImageUrl, posterPathFromUrl } from '#shared/account'
import { mapAuthError } from '~/utils/authErrors'
import { hideBrokenImage } from '~/utils/images'
import { DISPLAY_NAME_MAX, normalizeDisplayName } from '~/utils/username'

definePageMeta({ middleware: 'auth' })

interface PosterOption {
    slug: string
    title: string
    path: string
    url: string
}

const { t } = useI18n()
const profile = useProfileStore()
const catalog = useCatalogStore()
const progress = useProgressStore()
const toast = useToast()
const { width } = useViewport()

useHead({ title: () => t('profileEdit.pageTitle') })

const currentUsername = computed(() => profile.profile?.username ?? null)
const check = useUsernameCheck({ current: currentUsername })
const displayName = ref('')
const avatarPath = ref<string | null>(null)
const saving = ref(false)
const saveFailed = ref(false)
const showAllPosters = ref(false)
/** Avatar when the page opened; it stays first in the grid. */
const initialAvatar = ref<string | null>(null)

/** Every timeline poster: the current avatar first, then watched titles (latest first), then the rest in release order. */
const options = computed<PosterOption[]>(() => {
    const all: PosterOption[] = []
    const seen = new Set<string>()
    for (const title of catalog.titles) {
        const path = posterPathFromUrl(title.poster_url)
        const url = avatarImageUrl(path, 'w342')
        // Seasons can share one poster (Loki 1 and 2): offer it once.
        if (!path || !url || seen.has(path)) continue
        seen.add(path)
        all.push({ slug: title.slug, title: title.title, path, url })
    }
    const watchedAt = (slug: string) => {
        const entry = progress.entries[slug]
        return entry?.status === 'watched' ? entry.at : null
    }
    const rank = (option: PosterOption) => (option.path === initialAvatar.value ? 0 : watchedAt(option.slug) ? 1 : 2)
    return all
        .map((option, index) => ({ option, index }))
        .sort((a, b) => {
            const byRank = rank(a.option) - rank(b.option)
            if (byRank !== 0) return byRank
            const aAt = watchedAt(a.option.slug)
            const bAt = watchedAt(b.option.slug)
            if (aAt && bAt && aAt !== bAt) return aAt < bAt ? 1 : -1
            return a.index - b.index
        })
        .map(({ option }) => option)
})

/** Q1PAu shows 3 x 3, Xx6Lv one row of 6. */
const initialCount = computed(() => (width.value >= 1200 ? 6 : 9))
const visibleOptions = computed(() => (showAllPosters.value ? options.value : options.value.slice(0, initialCount.value)))
const previewUrl = computed(() => avatarImageUrl(avatarPath.value, 'w342'))

onMounted(async () => {
    await profile.whenSettled()
    const current = profile.profile
    if (!current) return
    check.raw.value = current.username ?? ''
    displayName.value = current.displayName ?? ''
    avatarPath.value = current.avatarPath
    initialAvatar.value = current.avatarPath
})

async function submit() {
    check.touched.value = true
    saveFailed.value = false
    if (check.blocked.value || saving.value) return
    saving.value = true
    try {
        await profile.saveProfile({
            username: check.username.value,
            displayName: normalizeDisplayName(displayName.value),
            avatarPath: avatarPath.value,
        })
    }
    catch (error) {
        if (mapAuthError(error).key === 'usernameTaken') check.takenOnSave.value = true
        else saveFailed.value = true
        saving.value = false
        return
    }
    saving.value = false
    toast.show({ message: t('profileEdit.saved'), tone: 'success' })
    await navigateTo('/profile')
}
</script>
