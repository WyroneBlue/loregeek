<template>
    <!-- Home hero. Mobile (C44ko2) and desktop (ygmiY): full-bleed backdrop
         with scrim, label + hero title + meta + actions at the bottom.
         Tablet (e2k0Ij): heading, rounded backdrop card, then title and
         actions in one row. Without a backdrop (release day before the user
         reaches that phase) it is a typographic title card. -->
    <section class="relative" :aria-labelledby="headingId" data-testid="next-up" :data-variant="variant">
        <p class="hidden pb-4 text-ui font-semibold text-fg-2 tablet:block desktop:hidden">{{ heading }}</p>

        <div class="relative flex min-h-[33.75rem] flex-col justify-end tablet:min-h-0 tablet:block desktop:flex desktop:min-h-[40rem]">
            <div
                :class="[
                    'absolute inset-0 overflow-hidden bg-bg-raised tablet:relative tablet:aspect-[704/396] tablet:rounded-card desktop:absolute desktop:aspect-auto desktop:rounded-none',
                    !backdrop && 'tablet:hidden desktop:block',
                ]"
                aria-hidden="true"
                data-testid="next-up-art"
                :data-key-art="backdrop ? 'image' : 'title-card'"
            >
                <img v-if="backdrop" :src="backdrop" alt="" class="size-full object-cover" decoding="async" fetchpriority="high" @error="hideBrokenImage">
                <div class="scrim-hero absolute inset-0 tablet:hidden desktop:block" />
            </div>

            <div class="relative mx-auto flex w-full max-w-content flex-col gap-2.5 px-5 pb-6 tablet:flex-row tablet:items-end tablet:justify-between tablet:gap-4 tablet:px-0 tablet:pt-4 tablet:pb-0 desktop:flex-col desktop:items-stretch desktop:gap-3.5 desktop:px-gutter-d desktop:pb-12">
                <div class="flex min-w-0 flex-col gap-2.5 desktop:gap-3.5">
                    <p class="flex items-center gap-2 text-meta font-semibold text-accent tablet:hidden desktop:flex desktop:gap-2.5 desktop:text-ui">
                        <span class="h-0.5 w-5 shrink-0 bg-accent desktop:w-7" aria-hidden="true" />
                        {{ label }}
                    </p>
                    <UiHeroTitle
                        :id="headingId"
                        tag="h2"
                        :text="title"
                        :mobile-scale="1.1"
                        :desktop-scale="1.333"
                        :desktop-width="1124"
                        :tablet-px="41"
                        data-testid="next-up-title"
                    />
                    <p class="text-sm text-fg-2 tablet:text-ui tablet:text-fg-muted desktop:text-base desktop:text-fg-2">{{ meta }}</p>
                </div>
                <div class="flex gap-2.5 pt-2 tablet:shrink-0 tablet:pt-0 desktop:gap-3 desktop:pt-2">
                    <slot name="actions" />
                </div>
            </div>
        </div>
    </section>
</template>

<script setup lang="ts">
defineProps<{
    title: string
    meta: string
    /** "Kijk hierna · Fase 1, film 4 van 6" / "Vandaag in de bioscoop". */
    label: string
    /** Tablet heading above the card ("Kijk hierna"). */
    heading: string
    backdrop?: string | null
    variant: 'next' | 'release'
}>()

const headingId = `next-up-${useId()}`
</script>
