<template>
    <!-- nj606: ranking among friends or everyone who opted in. -->
    <div class="mx-auto flex w-full max-w-[45rem] flex-col gap-6 pt-4 pb-10 desktop:pt-12" data-testid="leaderboard-page">
        <header class="flex items-center gap-2">
            <UiIconButton class="-ms-3" to="/profile" :label="$t('social.community.back')" :icon="ArrowLeft" mirror />
            <h1 class="type-display text-title leading-none text-fg desktop:text-[3.5rem]">{{ $t('social.ranking.title') }}</h1>
        </header>
        <CommunityRankingPanel />

        <!-- Hunt slot after everything else, so nothing moves. -->
        <EasterEggsCollectibleSlot area="community" spot="page_end" class="ms-auto" />
    </div>
</template>

<script setup lang="ts">
import { ArrowLeft } from 'lucide-vue-next'

definePageMeta({ middleware: 'auth' })

const { t } = useI18n()
useHead({ title: () => t('social.ranking.pageTitle') })
</script>
