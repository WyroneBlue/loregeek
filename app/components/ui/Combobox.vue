<template>
    <!-- Single-choice field (ARIA combobox + listbox) on Reka UI; replaces
         every native <select>. Long lists are searchable (typing filters,
         case- and accent-insensitive); short lists open as a plain list with
         a read-only field. The list is the shared dropdown surface
         (surface-popover, lg-popover motion). Inside a native <dialog>
         (UiSheet, UiDialog) the list is teleported into that dialog so it
         sits in the top layer and is not clipped by the scrolling body;
         elsewhere it stays in place so outside-press checks of a host
         popover still count it as inside.
         Variants: field (settings), form (admin forms), compact (inline
         picker) and pill (filter chip, accent while a value is set). -->
    <div ref="rootEl" :class="inline ? 'inline-flex' : 'block'">
        <ComboboxRoot
            v-model="internalValue"
            v-model:open="open"
            open-on-click
            :disabled="disabled"
            :class="inline ? 'inline-flex' : 'block'"
        >
            <ComboboxAnchor :class="anchorClass">
                <!-- Inline variants size to the longest option, so the field
                     does not jump when the choice changes. -->
                <span
                    v-if="inline"
                    class="invisible col-start-1 row-start-1 whitespace-pre"
                    :class="[inputPadding, textClass]"
                    aria-hidden="true"
                >{{ longestLabel }}</span>
                <ComboboxInput
                    :id="id"
                    v-model="search"
                    :display-value="labelFor"
                    :placeholder="placeholder"
                    :readonly="!isSearchable"
                    :aria-describedby="ariaDescribedby"
                    :aria-invalid="invalid ? 'true' : undefined"
                    :aria-label="ariaLabel"
                    autocomplete="off"
                    :class="[
                        'h-full w-full min-w-0 bg-transparent text-inherit placeholder:text-fg-muted',
                        inline && 'col-start-1 row-start-1',
                        variant === 'pill' ? 'rounded-full' : 'rounded-control',
                        !isSearchable && 'cursor-pointer caret-transparent',
                        inputPadding,
                        textClass,
                    ]"
                    @focus="selectText"
                    @keydown.esc="onEscape"
                />
                <ComboboxTrigger
                    :aria-label="$t('components.combobox.toggle')"
                    tabindex="-1"
                    class="absolute inset-y-0 end-0 inline-flex items-center justify-center pe-3 ps-1 text-fg-2 transition-colors duration-150 hover:text-fg"
                    :class="variant === 'pill' && hasValue && 'text-accent hover:text-accent-hover'"
                >
                    <ChevronDown
                        class="size-4 transition-transform duration-150"
                        :class="open && 'rotate-180'"
                        aria-hidden="true"
                    />
                </ComboboxTrigger>
            </ComboboxAnchor>

            <ComboboxPortal :to="portalTarget ?? 'body'" :disabled="!portalTarget">
                <ComboboxContent
                    position="popper"
                    align="start"
                    :side-offset="6"
                    :collision-padding="12"
                    class="lg-combobox-content surface-popover z-50 w-max max-w-[min(24rem,var(--reka-combobox-content-available-width))] min-w-(--reka-combobox-trigger-width) overflow-hidden p-1.5"
                    :data-testid="testId ? `${testId}-list` : undefined"
                >
                    <ComboboxViewport class="max-h-[min(18rem,var(--reka-combobox-content-available-height))] overflow-y-auto overscroll-contain">
                        <ComboboxEmpty class="px-3 py-3 text-meta text-fg-muted">
                            {{ emptyText ?? $t('components.combobox.empty') }}
                        </ComboboxEmpty>
                        <ComboboxItem
                            v-for="option in options"
                            :key="option.value"
                            :value="toItemValue(option.value)"
                            :text-value="option.label"
                            class="flex min-h-11 cursor-pointer items-center gap-2 rounded-control-inner px-3 text-ui text-fg outline-none select-none data-highlighted:bg-surface-hover data-[state=checked]:font-semibold data-[state=checked]:text-accent"
                        >
                            <span class="min-w-0 flex-1 truncate">{{ option.label }}</span>
                            <ComboboxItemIndicator class="shrink-0">
                                <Check class="size-4" aria-hidden="true" />
                            </ComboboxItemIndicator>
                        </ComboboxItem>
                    </ComboboxViewport>
                </ComboboxContent>
            </ComboboxPortal>
        </ComboboxRoot>
    </div>
</template>

<script setup lang="ts">
import { Check, ChevronDown } from 'lucide-vue-next'
import {
    ComboboxAnchor, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem,
    ComboboxItemIndicator, ComboboxPortal, ComboboxRoot, ComboboxTrigger, ComboboxViewport,
} from 'reka-ui'

export interface ComboboxOption {
    value: string
    label: string
}

/** Lists longer than this get a search field (unless `searchable` says otherwise). */
const SEARCH_THRESHOLD = 7

const props = withDefaults(defineProps<{
    options: readonly ComboboxOption[]
    variant?: 'field' | 'form' | 'compact' | 'pill'
    /** Default: searchable when there are more than SEARCH_THRESHOLD options. */
    searchable?: boolean
    /** Id of the input, for an outside <label for>. */
    id?: string
    /** Accessible name when there is no <label for> (filter pills). */
    ariaLabel?: string
    ariaDescribedby?: string
    placeholder?: string
    /** Shown when nothing matches the search; defaults to the shared text. */
    emptyText?: string
    disabled?: boolean
    /** Form variant: hard validation error (red border, aria-invalid). */
    invalid?: boolean
    /** Form variant: editorial warning (accent border). */
    warning?: boolean
    /** Prefix for the list's data-testid (`<testId>-list`). */
    testId?: string
}>(), {
    variant: 'field',
    searchable: undefined,
    id: undefined,
    ariaLabel: undefined,
    ariaDescribedby: undefined,
    placeholder: undefined,
    emptyText: undefined,
    testId: undefined,
})

/** The chosen option's value; `null` is the option with value ''. */
const model = defineModel<string | null>({ default: null })

// Reka throws on an item whose value is '' (it reserves '' for "cleared"),
// so an option with value '' travels under this sentinel inside the component.
const NONE = '__none__'
const toItemValue = (value: string) => value || NONE

const rootEl = ref<HTMLElement | null>(null)
const open = ref(false)
/** Text in the input: the chosen label, or the search while typing. */
const search = ref('')
const portalTarget = ref<HTMLElement | null>(null)

const internalValue = computed({
    get: () => toItemValue(model.value ?? ''),
    set: (value: string | null) => { model.value = value && value !== NONE ? value : null },
})

const isSearchable = computed(() => props.searchable ?? props.options.length > SEARCH_THRESHOLD)
const inline = computed(() => props.variant === 'compact' || props.variant === 'pill')
const hasValue = computed(() => !!model.value)
const longestLabel = computed(() =>
    props.options.reduce((longest, option) => (option.label.length > longest.length ? option.label : longest), props.placeholder ?? ''),
)

const textClass = computed(() => ({
    field: 'text-ui',
    form: 'text-ui',
    compact: 'text-sm font-semibold',
    pill: 'text-sm font-medium',
}[props.variant]))

const inputPadding = computed(() => ({
    field: 'ps-3 pe-10',
    form: 'ps-3.5 pe-10',
    compact: 'ps-3 pe-9',
    pill: 'ps-4 pe-9',
}[props.variant]))

const anchorClass = computed(() => {
    const base = [
        'relative items-center border transition-colors duration-150',
        inline.value ? 'inline-grid' : 'flex w-full',
        props.disabled && 'pointer-events-none opacity-40',
    ]
    const interactive = open.value ? 'border-border-hover' : 'hover:border-border-hover'
    switch (props.variant) {
        case 'form':
            return [...base, 'h-12 rounded-control bg-surface-2 text-fg', props.invalid
                ? 'border-danger'
                : props.warning ? 'border-accent' : ['border-border-strong', interactive]]
        case 'compact':
            return [...base, 'h-11 rounded-control bg-surface-2 text-fg border-border-strong', interactive]
        case 'pill':
            return [...base, 'h-11 rounded-full', hasValue.value
                ? 'border-accent bg-accent-soft text-accent'
                : 'border-border bg-surface-2 text-fg hover:bg-surface-hover']
        default:
            return [...base, 'h-11 rounded-control bg-surface text-fg border-border', interactive]
    }
})

function labelFor(value: unknown): string {
    return props.options.find(option => toItemValue(option.value) === value)?.label ?? ''
}

// Typing replaces the shown choice instead of appending to it.
function selectText(event: FocusEvent) {
    if (isSearchable.value && event.target instanceof HTMLInputElement) event.target.select()
}

// Esc closes only the list: a host popover (@keydown.esc.stop) or a native
// <dialog> (cancel) would otherwise close around it. Closing through the
// prop skips Reka's own search reset, so the chosen label is put back here.
function onEscape(event: KeyboardEvent) {
    if (!open.value) return
    event.preventDefault()
    event.stopPropagation()
    open.value = false
    search.value = labelFor(internalValue.value)
}

onMounted(() => {
    portalTarget.value = rootEl.value?.closest('dialog') ?? null
})
</script>
