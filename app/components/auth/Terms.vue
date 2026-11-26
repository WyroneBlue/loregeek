<template>
    <div class="flex flex-col gap-1">
        <p class="text-meta text-fg-muted">{{ $t('auth.terms.intro') }}</p>
        <p class="flex gap-3">
            <NuxtLink to="/terms" class="inline-flex min-h-11 items-center rounded-control-inner text-meta font-semibold text-accent hover:text-accent-hover">{{ $t('auth.terms.terms') }}</NuxtLink>
            <NuxtLink to="/privacy" class="inline-flex min-h-11 items-center rounded-control-inner text-meta font-semibold text-accent hover:text-accent-hover">{{ $t('auth.terms.privacy') }}</NuxtLink>
        </p>
    </div>
</template>
