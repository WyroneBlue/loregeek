<template>
    <!-- Cast with photo and role (pjXj4 / CxuNm; "Hier ben je" without roles: lfK88).
         Mobile: one row that scrolls sideways; desktop: a grid of five. -->
    <div class="flex flex-col gap-3" data-testid="cast-list" :data-detail="detail">
        <ul
            class="-mx-gutter-m flex snap-x gap-3.5 overflow-x-auto px-gutter-m pb-1 tablet:mx-0 tablet:px-0 desktop:grid desktop:grid-cols-5 desktop:gap-x-4 desktop:gap-y-4 desktop:overflow-visible"
            :aria-label="label"
        >
            <li
                v-for="person in shown"
                :key="person.name"
                class="flex w-19 shrink-0 snap-start flex-col items-center gap-1.5 text-center desktop:w-auto desktop:flex-row desktop:items-center desktop:gap-2.5 desktop:text-start"
                data-testid="cast-member"
            >
                <span class="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border bg-surface-2 desktop:size-12">
                    <img
                        v-if="person.photo && !failed.has(person.name)"
                        :src="person.photo"
                        alt=""
                        class="size-full object-cover"
                        loading="lazy"
                        decoding="async"
                        @error="failed.add(person.name)"
                    >
                    <span v-else class="text-sm font-semibold text-fg-muted" aria-hidden="true">{{ initials(person.name) }}</span>
                </span>
                <span class="flex min-w-0 flex-col gap-0.5">
                    <span class="text-meta leading-snug font-semibold text-fg" data-testid="cast-name">{{ person.name }}</span>
                    <span v-if="detail === 'full' && person.character" class="text-meta leading-snug text-fg-muted" data-testid="cast-role">{{ person.character }}</span>
                </span>
            </li>
        </ul>
        <p v-if="detail === 'names'" class="flex items-center gap-2 text-meta text-fg-muted" data-testid="cast-roles-hidden">
            <EyeOff class="size-3.5 shrink-0" aria-hidden="true" />
            {{ $t('components.castList.rolesHidden') }}
        </p>
    </div>
</template>

<script setup lang="ts">
import { EyeOff } from 'lucide-vue-next'
import type { CastDetail } from '#shared/catalog'
import type { CastMember } from '~/composables/useTMDB'

const props = defineProps<{
    people: CastMember[]
    /** 'names': the "Hier ben je" title before it is watched; never 'hidden' (the page covers the section then). */
    detail: Exclude<CastDetail, 'hidden'>
    /** Accessible name of the list (the section heading). */
    label: string
}>()

/** Names-only shows the top five, like the old name line; full shows everyone (up to 10). */
const NAMES_ONLY_LIMIT = 5

const shown = computed(() => (props.detail === 'names' ? props.people.slice(0, NAMES_ONLY_LIMIT) : props.people))
const failed = reactive(new Set<string>())

function initials(name: string): string {
    return name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]!.toUpperCase()).join('')
}
</script>
