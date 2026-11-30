<template>
    <div>
        <Head>
            <Title>{{ appName }}</Title>
            <Meta name="description" :content="description" />
            <Meta name="theme-color" content="#070A12" />
            <Meta name="apple-mobile-web-app-capable" content="yes" />
            <Meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
            <Meta property="og:title" :content="appName" />
            <Meta property="og:description" :content="description" />
            <Meta property="og:type" content="website" />
            <Meta name="apple-mobile-web-app-title" :content="appName" />
            <Link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        </Head>
        <VitePwaManifest />
        <NuxtRouteAnnouncer />
        <NuxtLayout>
            <NuxtPage />
        </NuxtLayout>
        <UiTooltipLayer />
    </div>
</template>

<script setup lang="ts">
const { t } = useI18n()
const appName = useRuntimeConfig().public.appName as string
const description = computed(() => t('common.meta.description'))
</script>
