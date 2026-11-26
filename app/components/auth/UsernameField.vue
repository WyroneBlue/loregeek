<template>
    <!-- Username input with "@" prefix, live rule and availability status
         (V2ANM, Q1PAu). State comes from useUsernameCheck(). -->
    <div class="flex flex-col gap-1.5">
        <label :for="inputId" class="text-sm font-medium text-fg-2">{{ $t('auth.username.label') }}</label>
        <div
            :class="[
                'flex h-12 items-center rounded-control border bg-surface-2 transition-colors duration-150 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent',
                BORDER[check.tone.value],
            ]"
        >
            <span class="ps-3.5 text-ui text-fg-muted" aria-hidden="true">{{ $t('auth.username.prefix') }}</span>
            <input
                :id="inputId"
                v-model="raw"
                type="text"
                name="username"
                autocomplete="username"
                autocapitalize="none"
                autocorrect="off"
                spellcheck="false"
                maxlength="24"
                dir="ltr"
                :aria-invalid="check.problemKey.value ? 'true' : undefined"
                :aria-describedby="helpId"
                class="h-full min-w-0 flex-1 bg-transparent ps-1.5 pe-3.5 text-ui text-fg focus:outline-none"
                data-testid="username-input"
                @blur="touched = true"
            >
            <CircleCheck v-if="check.availability.value === 'available'" class="me-3.5 size-4.5 shrink-0 text-watched" aria-hidden="true" />
            <CircleAlert v-else-if="check.problemKey.value" class="me-3.5 size-4.5 shrink-0 text-danger" aria-hidden="true" />
        </div>
        <p :id="helpId" class="flex flex-wrap gap-x-1.5 text-meta" aria-live="polite" data-testid="username-help">
            <span v-if="check.statusText.value" :class="TEXT[check.tone.value]" data-testid="username-status">{{ check.statusText.value }}</span>
            <span class="text-fg-muted"><span v-if="check.statusText.value" aria-hidden="true">· </span>{{ $t('auth.username.rule') }}</span>
        </p>
    </div>
</template>

<script setup lang="ts">
import { CircleAlert, CircleCheck } from 'lucide-vue-next'
import type { UsernameCheck } from '~/composables/useUsernameCheck'

const props = withDefaults(defineProps<{
    check: UsernameCheck
    id?: string
}>(), { id: 'username' })

// The check owns its refs (useUsernameCheck); the field writes through them.
const { raw, touched } = props.check

const inputId = computed(() => props.id)
const helpId = computed(() => `${props.id}-help`)

const BORDER = { danger: 'border-danger', ok: 'border-watched', neutral: 'border-border-strong' } as const
const TEXT = { danger: 'text-danger', ok: 'text-watched', neutral: 'text-fg-muted' } as const
</script>
