<template>
    <!--
        Sign-in, sign-up, password and username pages (Av0In / YYJP7 family).
        Mobile and tablet: a 56px top bar with a labelled back arrow and one
        centred column. Desktop: image side with the tagline, form side with a
        400px column. No tab navigation.
    -->
    <div class="min-h-dvh bg-bg text-fg desktop:grid desktop:grid-cols-2">
        <a
            href="#main"
            class="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-50 focus:inline-flex focus:min-h-11 focus:items-center focus:rounded-control focus:bg-accent focus:px-4 focus:font-semibold focus:text-on-accent"
        >{{ $t('nav.skipToContent') }}</a>

        <aside class="relative hidden overflow-hidden bg-bg-raised desktop:sticky desktop:top-0 desktop:flex desktop:h-dvh desktop:flex-col desktop:justify-end desktop:gap-3 desktop:p-14" data-testid="auth-image-side">
            <img v-if="backdrop" :src="backdrop" alt="" class="absolute inset-0 size-full object-cover" decoding="async" @error="hideBrokenImage">
            <div class="scrim-auth absolute inset-0" aria-hidden="true" />
            <NuxtLink to="/" class="relative w-fit rounded-control-inner" :aria-label="$t('nav.homeLink', { app: appName })">
                <UiWordmark size="sm" class="text-accent!" aria-hidden="true" />
            </NuxtLink>
            <p class="type-display relative max-w-130 text-[3rem] leading-none text-fg">{{ $t('auth.tagline') }}</p>
        </aside>

        <div class="flex min-h-dvh flex-col">
            <header v-if="backTarget !== false" class="flex h-14 shrink-0 items-center px-2 desktop:hidden">
                <UiIconButton :label="$t('auth.back')" :icon="ArrowLeft" class="text-fg rtl:-scale-x-100" data-testid="auth-back" @click="goBack" />
            </header>
            <div v-else class="h-12 shrink-0 desktop:hidden" aria-hidden="true" />
            <main
                id="main"
                tabindex="-1"
                class="mx-auto flex w-full max-w-md flex-1 flex-col px-gutter-m pt-2 pb-8 focus:outline-none tablet:pt-8 desktop:max-w-100 desktop:justify-center desktop:px-0 desktop:py-16"
            >
                <slot />
            </main>
        </div>
        <LayoutToastRegion :with-bottom-nav="false" />
    </div>
</template>

<script setup lang="ts">
import { ArrowLeft } from 'lucide-vue-next'
import { hideBrokenImage } from '~/utils/images'

const appName = useRuntimeConfig().public.appName as string
const route = useRoute()
const router = useRouter()
const catalog = useCatalogStore()

const backdrop = computed(() => catalog.title('avengers-endgame')?.backdrop_url ?? null)
const backTarget = computed(() => route.meta.authBack ?? '/')

function goBack() {
    const target = backTarget.value
    if (target === false) return
    // Only step back inside the app; a deep link goes to the page's parent.
    if (window.history.state?.back) router.back()
    else void navigateTo(target)
}
</script>
