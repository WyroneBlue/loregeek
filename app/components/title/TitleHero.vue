<template>
    <!-- Title heading. Mobile/tablet (Fg5Ht): full-bleed backdrop with scrim,
         back button on top, label + hero title + meta at the bottom. Desktop
         (QXBPz): the backdrop band sits above the columns (page), this block
         shows the breadcrumb, title and meta. -->
    <header
        class="relative -mx-5 flex min-h-[28.75rem] flex-col justify-end px-5 pt-16 pb-2 tablet:-mx-gutter-d tablet:px-gutter-d desktop:mx-0 desktop:min-h-0 desktop:px-0 desktop:pt-2 desktop:pb-0"
        data-testid="title-hero"
    >
        <!-- Morph target of the timeline poster on phone and tablet (posterStyle). -->
        <div class="absolute inset-0 overflow-hidden bg-bg-raised desktop:hidden" :style="posterStyle" aria-hidden="true">
            <img v-if="backdrop" :src="backdrop" alt="" class="size-full object-cover" decoding="async" @error="hideBrokenImage">
            <div class="scrim-hero absolute inset-0" />
        </div>

        <div class="absolute start-2 top-[max(0.75rem,env(safe-area-inset-top,0px))] desktop:hidden">
            <button
                type="button"
                class="inline-flex size-11 items-center justify-center rounded-full bg-overlay text-fg transition-colors duration-150 hover:bg-bg-raised"
                :aria-label="$t('titlePage.back')"
                :data-tooltip="$t('titlePage.back')"
                data-testid="title-back"
                @click="$emit('back')"
            >
                <ArrowLeft class="size-5 rtl:-scale-x-100" aria-hidden="true" />
            </button>
        </div>

        <NuxtLink
            to="/timeline"
            class="mb-5 hidden min-h-11 items-center gap-1.5 self-start rounded-control-inner text-sm font-medium text-fg-2 hover:text-fg desktop:inline-flex"
        >
            <ArrowLeft class="size-4 rtl:-scale-x-100" aria-hidden="true" />
            {{ $t('titlePage.backToTimeline') }}
        </NuxtLink>

        <div class="relative flex flex-col gap-2 desktop:gap-2">
            <p v-if="label" class="flex items-center gap-2 text-meta font-semibold text-accent desktop:hidden" data-testid="title-position">
                <span class="h-0.5 w-5 shrink-0 bg-accent" aria-hidden="true" />
                {{ label }}
            </p>
            <UiHeroTitle :text="title" class="mt-1 desktop:mt-0" data-testid="title-heading" />
            <p class="mt-1.5 text-sm text-fg-2 desktop:mt-0 desktop:text-base desktop:text-fg-muted" data-testid="title-meta">{{ meta }}</p>
        </div>
    </header>
</template>

<script setup lang="ts">
import { ArrowLeft } from 'lucide-vue-next'

defineProps<{
    title: string
    meta: string
    backdrop?: string | null
    /** "Fase 1 · film 4 van 6" (mobile only). */
    label?: string | null
    /** view-transition-name style while the poster morphs (useSharedPoster). */
    posterStyle?: { viewTransitionName: string }
}>()

defineEmits<{ back: [] }>()
</script>
