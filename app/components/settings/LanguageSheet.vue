<template>
    <!-- GZ0Yj: the nine interface languages, each in its own script. Sheet on
         mobile and tablet, dialog on desktop. Picking one applies it and closes. -->
    <UiResponsiveSheet
        :open="open"
        :title="$t('language.title')"
        dialog-size="md"
        data-testid="language-sheet"
        @update:open="emit('update:open', $event)"
    >
        <ul class="flex flex-col gap-1">
            <li v-for="code in APP_LOCALES" :key="code">
                <button
                    type="button"
                    :lang="code"
                    :aria-current="code === current ? 'true' : undefined"
                    :class="[
                        'flex min-h-14 w-full items-center gap-3 rounded-control px-4 py-2.5 text-start transition-colors duration-150',
                        code === current ? 'bg-surface' : 'hover:bg-surface/60',
                    ]"
                    :data-testid="`language-option-${code}`"
                    @click="choose(code)"
                >
                    <span class="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span :class="['self-start text-base text-fg', code === current ? 'font-semibold' : 'font-medium']" dir="auto">{{ $t(`language.native.${code}`) }}</span>
                        <span v-if="HINTS.includes(code)" class="text-meta text-fg-muted" :lang="locale">{{ $t(`language.hint.${code}`) }}</span>
                    </span>
                    <template v-if="code === current">
                        <Check class="size-5 shrink-0 text-accent" aria-hidden="true" />
                        <span class="sr-only">{{ $t('language.selected') }}</span>
                    </template>
                </button>
            </li>
        </ul>
    </UiResponsiveSheet>
</template>

<script setup lang="ts">
import { Check } from 'lucide-vue-next'
import { APP_LOCALES, type AppLocale } from '~/utils/storage'

defineProps<{ open: boolean }>()
const emit = defineEmits<{ 'update:open': [value: boolean] }>()

/** Languages whose native name needs a hint in the current language (GZ0Yj). */
const HINTS: readonly AppLocale[] = ['ar', 'zh', 'ja']

const settings = useSettingsStore()
const { locale } = useI18n()
const current = computed(() => settings.locale)

function choose(code: AppLocale) {
    settings.setLocale(code)
    emit('update:open', false)
}
</script>
