// @ts-check
import vueI18n from '@intlify/eslint-plugin-vue-i18n'
import withNuxt from './.nuxt/eslint.config.mjs'

// No raw user-facing text in templates: copy goes through i18n.
// Scoped to the rebuilt UI. Legacy pages/components (rewritten in later
// phases) are not yet covered; widen this list as each phase lands, and
// switch to 'app/**/*.vue' in phase 15.
const I18N_STRICT_FILES = [
    'app/app.vue',
    'app/error.vue',
    'app/layouts/default.vue',
    'app/layouts/auth.vue',
    'app/pages/dev/**/*.vue',
    'app/pages/quiz/index.vue',
    'app/pages/timeline.vue',
    'app/components/timeline/TitleRow.vue',
    'app/components/timeline/FilterFields.vue',
    'app/components/timeline/FilterSheet.vue',
    'app/components/timeline/FilterRail.vue',
    'app/components/timeline/PhaseJumpList.vue',
    'app/components/timeline/HereMarker.vue',
    'app/components/timeline/PhaseHeader.vue',
    'app/components/timeline/TimelineProgress.vue',
    'app/pages/index.vue',
    'app/pages/title/[[]slug].vue',
    'app/components/home/*.vue',
    'app/components/title/RecapSheet.vue',
    'app/components/title/TrailerSheet.vue',
    'app/components/title/TicketsSheet.vue',
    'app/components/title/SeasonTabs.vue',
    'app/components/title/RetconNote.vue',
    'app/components/title/TitleFacts.vue',
    'app/components/title/TitleHero.vue',
    'app/components/title/TitleActions.vue',
    'app/components/title/UpcomingPanel.vue',
    'app/components/title/RelatedTitles.vue',
    'app/components/title/StreamingLink.vue',
    'app/components/layout/BottomNav.vue',
    'app/components/layout/TabletNav.vue',
    'app/components/layout/DesktopNav.vue',
    'app/components/layout/ToastRegion.vue',
    'app/components/ui/Avatar.vue',
    'app/components/ui/BadgeMedal.vue',
    'app/components/ui/Button.vue',
    'app/components/ui/Chip.vue',
    'app/components/ui/Dialog.vue',
    'app/components/ui/EmptyState.vue',
    'app/components/ui/HeroTitle.vue',
    'app/components/ui/IconButton.vue',
    'app/components/ui/InfoBar.vue',
    'app/components/ui/Input.vue',
    'app/components/ui/ListRow.vue',
    'app/components/ui/Logo.vue',
    'app/components/ui/Poster.vue',
    'app/components/ui/ResponsiveSheet.vue',
    'app/components/ui/ProgressBar.vue',
    'app/components/ui/SearchField.vue',
    'app/components/ui/SegmentedControl.vue',
    'app/components/ui/Sheet.vue',
    'app/components/ui/Skeleton.vue',
    'app/components/ui/SpoilerCover.vue',
    'app/components/ui/StarRating.vue',
    'app/components/ui/StatusCheck.vue',
    'app/components/ui/Toast.vue',
    'app/components/ui/ToggleSwitch.vue',
    'app/components/ui/Wordmark.vue',
    'app/components/ui/XPBar.vue',
]

export default withNuxt(
    {
        files: I18N_STRICT_FILES,
        plugins: { '@intlify/vue-i18n': vueI18n },
        settings: {
            'vue-i18n': { messageSyntaxVersion: '^11.0.0' },
        },
        rules: {
            '@intlify/vue-i18n/no-raw-text': ['error', {
                // Punctuation, digits and separators are not copy.
                ignorePattern: '^[\\s\\d·.,:;!?%×+\\-–—/()#±]+$',
            }],
        },
    },
)
