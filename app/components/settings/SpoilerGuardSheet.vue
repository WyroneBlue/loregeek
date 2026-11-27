<template>
    <!-- "Spoilers buiten Loregeek": SpoilerGuard is a separate product with its
         own website, where people pick the browser extension or the Android app.
         Loregeek only links to it (no data is exchanged). Same block on every
         platform; the link is secondary, like everything in settings. Without
         a URL (app_config.spoilerguard_url empty) it says "Binnenkort beschikbaar". -->
    <UiResponsiveSheet
        :open="open"
        :title="$t('spoilerGuard.title')"
        dialog-size="md"
        data-testid="spoilerguard-sheet"
        @update:open="emit('update:open', $event)"
    >
        <div class="flex flex-col gap-5" data-testid="spoilerguard-block">
            <div class="flex items-start gap-3">
                <span class="flex size-11 shrink-0 items-center justify-center rounded-control bg-accent-soft" aria-hidden="true">
                    <Shield class="size-5.5 text-accent" />
                </span>
                <p class="text-ui text-fg-2 desktop:text-base">{{ $t('spoilerGuard.body') }}</p>
            </div>

            <UiSkeleton v-if="!loaded" class="h-12 w-full" role="status" :aria-label="$t('spoilerGuard.loading')" />
            <UiButton
                v-else-if="url"
                :to="url"
                target="_blank"
                rel="noopener noreferrer"
                variant="secondary"
                block
                data-testid="spoilerguard-open"
            >
                {{ $t('spoilerGuard.open') }}
                <ExternalLink class="size-4 shrink-0" aria-hidden="true" />
                <span class="sr-only">{{ $t('spoilerGuard.newWindow') }}</span>
            </UiButton>
            <p
                v-else
                class="flex min-h-12 items-center justify-center rounded-control border border-border px-5 text-ui font-semibold text-fg-muted"
                data-testid="spoilerguard-soon"
            >{{ $t('spoilerGuard.soon') }}</p>

            <p class="text-meta text-fg-muted">{{ $t('spoilerGuard.note') }}</p>
        </div>
    </UiResponsiveSheet>
</template>

<script setup lang="ts">
import { ExternalLink, Shield } from 'lucide-vue-next'

const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{ 'update:open': [value: boolean] }>()

const { url, loaded, load } = useSpoilerGuardUrl()

watch(() => props.open, (open) => {
    if (open) void load()
}, { immediate: true })
</script>
