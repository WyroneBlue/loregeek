<template>
    <!-- Sign-in, sign-up and onboarding: no tab navigation, centred column. -->
    <div class="flex min-h-dvh flex-col bg-bg text-fg">
        <a
            href="#main"
            class="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-50 focus:inline-flex focus:min-h-11 focus:items-center focus:rounded-control focus:bg-accent focus:px-4 focus:font-semibold focus:text-on-accent"
        >{{ $t('nav.skipToContent') }}</a>
        <header class="flex h-16 items-center px-gutter-m tablet:px-gutter-d">
            <NuxtLink to="/" class="flex min-h-11 items-center gap-2.5 rounded-control-inner" :aria-label="$t('nav.homeLink', { app: appName })">
                <UiLogo decorative class="h-8 w-auto" />
                <UiWordmark size="sm" aria-hidden="true" />
            </NuxtLink>
        </header>
        <main id="main" tabindex="-1" class="mx-auto flex w-full max-w-md flex-1 flex-col px-gutter-m pb-10 focus:outline-none">
            <slot />
        </main>
        <LayoutToastRegion :with-bottom-nav="false" />
    </div>
</template>

<script setup lang="ts">
const appName = useRuntimeConfig().public.appName as string
</script>
