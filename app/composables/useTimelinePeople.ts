import {
    peopleAllowed,
    peopleOptions,
    selectHereSlug,
    sortTitles,
    type ExperienceMode,
    type PeopleOption,
} from '#shared/catalog'
import type { McuTitle } from '#shared/schemas'

/**
 * Character and team filters for one mode: which titles the viewer may see
 * through them (spoiler gate) and which names they may pick. The timeline,
 * the filter sheet (draft mode) and the rail all use this, so the options and
 * the result count follow the same rule.
 */
export function useTimelinePeople(mode: MaybeRefOrGetter<ExperienceMode>) {
    const { locale } = useI18n()
    const catalog = useCatalogStore()
    const settings = useSettingsStore()
    const progress = useProgressStore()
    const anchor = useHereAnchor()

    const modeTitles = computed(() => catalog.forMode(toValue(mode)))
    const watched = computed(() => {
        const set = new Set<string>()
        for (const [slug, status] of progress.statusMap) if (status === 'watched') set.add(slug)
        return set
    })
    const here = computed<McuTitle | null>(() => {
        const slug = selectHereSlug(sortTitles(modeTitles.value, settings.order), progress.watchStatusOf, anchor.value)
        return slug ? catalog.title(slug) ?? null : null
    })

    const allowed = computed(() => peopleAllowed({ spoilerFilterOn: settings.spoilerFilter, watched: watched.value, here: here.value }))
    const allowedSlug = (slug: string) => {
        const title = catalog.title(slug)
        return title ? allowed.value(title) : false
    }

    const characterOptions = computed<PeopleOption[]>(() => peopleOptions(modeTitles.value, 'characters', allowedSlug, locale.value))
    const teamOptions = computed<PeopleOption[]>(() => peopleOptions(modeTitles.value, 'teams', allowedSlug, locale.value))
    const optionKeys = computed(() => ({
        characters: new Set(characterOptions.value.map(option => option.key)),
        teams: new Set(teamOptions.value.map(option => option.key)),
    }))
    const labelOf = (kind: 'characters' | 'teams', key: string) =>
        (kind === 'characters' ? characterOptions.value : teamOptions.value).find(option => option.key === key)?.label ?? key

    return { allowed, characterOptions, teamOptions, optionKeys, labelOf }
}
