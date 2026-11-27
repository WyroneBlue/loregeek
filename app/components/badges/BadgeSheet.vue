<template>
    <!-- kEP3S: badge detail as a sheet below 1200 px, a dialog on desktop.
         One action: close. -->
    <UiDialog
        v-if="isDesktop && view"
        :open="open"
        :title="name(view.code)"
        size="lg"
        data-testid="badge-sheet"
        @update:open="emit('update:open', $event)"
    >
        <div class="flex flex-col items-center gap-5">
            <UiBadgeMedal :name="name(view.code)" :earned="view.earned" :icon="icon(view.badge)" size="lg" />
            <BadgesBadgeDetail :view="view" />
        </div>
        <template #actions="{ close }">
            <UiButton variant="secondary" @click="close">{{ $t('common.close') }}</UiButton>
        </template>
    </UiDialog>
    <UiSheet
        v-else-if="view"
        :open="open"
        data-testid="badge-sheet"
        @update:open="emit('update:open', $event)"
    >
        <template #header="{ titleId }">
            <div class="flex flex-col items-center gap-4 pt-2 text-center">
                <UiBadgeMedal :name="name(view.code)" :earned="view.earned" :icon="icon(view.badge)" size="lg" />
                <h2 :id="titleId" :class="['type-display text-[1.625rem] leading-tight text-balance', view.earned ? 'text-fg' : 'text-fg-muted']">{{ name(view.code) }}</h2>
            </div>
        </template>
        <template #default="{ rendered }">
            <BadgesBadgeDetail v-if="rendered" :view="view" />
        </template>
        <template #footer="{ close }">
            <UiButton variant="secondary" block @click="close">{{ $t('common.close') }}</UiButton>
        </template>
    </UiSheet>
</template>

<script setup lang="ts">
const props = defineProps<{
    open: boolean
    code: string | null
}>()
const emit = defineEmits<{ 'update:open': [value: boolean] }>()

const { find, name, icon } = useBadges()
const view = computed(() => find(props.code))

const { width } = useViewport()
const isDesktop = computed(() => width.value >= 1200)
</script>
