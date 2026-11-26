/**
 * Style guard for the rebuilt UI (run by `npm run lint`).
 *
 * Components must take colours, fonts and radii from the theme tokens
 * (app/assets/css/tokens.css via the Tailwind utilities in main.css), and the
 * no-slop rule bans blur, glow and decorative gradients. This script fails on:
 *   - hex colours
 *   - pixel radii (rounded-[12px], border-radius: 12px)
 *   - font-family names / arbitrary font utilities
 *   - blur / backdrop-blur
 *   - glow / shadow-glow
 *   - gradient utilities and CSS gradients
 *
 * Scope: SCOPED_DIRS below. Legacy files inside those dirs that later phases
 * rewrite or delete are listed in LEGACY_FILES; remove entries as they go.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'

const ROOT = resolve(import.meta.dirname, '..')

export const SCOPED_DIRS = [
    'app/components/ui',
    'app/components/layout',
    'app/layouts',
    'app/pages/dev',
    'app/theme',
]

export const SCOPED_FILES = [
    'app/error.vue',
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
    'app/pages/title/[slug].vue',
    'app/components/home',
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
    'app/pages/login.vue',
    'app/pages/signup.vue',
    'app/pages/forgot-password.vue',
    'app/pages/check-email.vue',
    'app/pages/reset-password.vue',
    'app/pages/choose-username.vue',
    'app/pages/confirm.vue',
    'app/pages/onboarding.vue',
    'app/components/auth',
    'app/components/onboarding',
    'app/pages/settings',
    'app/pages/profile',
    'app/pages/journey-complete.vue',
    'app/pages/terms.vue',
    'app/pages/privacy.vue',
    'app/components/settings',
    'app/components/profile',
    'app/components/legal',
    'app/pages/search.vue',
    'app/components/search',
    'app/pages/plan',
    'app/components/plan',
    'app/pages/admin',
    'app/components/admin',
    'app/pages/notifications.vue',
    'app/pages/friends.vue',
    'app/pages/leaderboard.vue',
    'app/components/badges',
    'app/components/notifications',
    'app/components/community',
    'app/pages/quiz',
    'app/components/title/Reviews.vue',
    'app/components/title/ReviewCard.vue',
    'app/components/title/ReviewSheet.vue',
    'app/components/title/TitleRating.vue',
    'app/components/share',
    'app/components/title/CalendarSheet.vue',
    'app/composables/useShareCard.ts',
    'app/composables/useShareMilestones.ts',
    'app/composables/useInstallPrompt.ts',
    'app/utils/installPrompt.ts',
    // Phase 10: the HTML around the 3D scenes. The WebGL scene files
    // (*Scene.vue, *Canvas.vue) draw with fixed colours and stay out.
    'app/pages/explore',
    'app/components/explore',
    'app/components/three',
    'app/components/timeline/Universe.vue',
    'app/components/timeline/ViewToggle.vue',
    'app/components/planet/LocationPanel.vue',
    // Phase 11: hidden extras and the multiverse.
    'app/components/easter-eggs',
    'app/composables/useEasterEggs.ts',
    'app/composables/useUniverses.ts',
    'app/composables/useWatcherSpawn.ts',
    'app/plugins/stan-lee.client.ts',
    'app/components/title/PhoneProtectionSheet.vue',
    'app/components/title/PhoneProtectionRow.vue',
    'app/composables/usePhoneProtection.ts',
    'app/stores/phoneProtection.ts',
    'app/plugins/native',
    'app/utils/phoneProtection.ts',
    'app/utils/spoilerGuardSync.ts',
    'app/utils/widgetPayload.ts',
    'app/utils/planReminders.ts',
]

/** Pre-rebuild files in the scoped dirs, removed or rewritten in later phases. */
export const LEGACY_FILES = new Set([
    'app/components/ui/CanonBadge.vue', // phase 2/3
    'app/components/ui/PhaseTag.vue', // phase 2
    'app/components/layout/AppHeader.vue', // phase 15 (replaced by Tablet/DesktopNav)
    'app/components/layout/MobileNav.vue', // phase 15 (replaced by BottomNav)
])

interface Rule {
    name: string
    pattern: RegExp
}

const RULES: Rule[] = [
    { name: 'hex colour', pattern: /(?<![\w&-])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![\w-])/g },
    { name: 'pixel radius', pattern: /rounded(?:-[a-z]+)*-\[[\d.]+px\]|border(?:-[a-z]+)*-radius\s*:\s*[\d.]+px/g },
    { name: 'font family', pattern: /font-family\s*:\s*(?!var\(|inherit)|font-\[[^\]]+\]|\b(?:Inter|Big Shoulders|Space Grotesk|JetBrains Mono|Roboto|Helvetica|Arial)\b/g },
    { name: 'blur', pattern: /(?<![@.\w])(?:backdrop-)?blur(?:-[\w[\]./]+)?(?=[\s"'`:]|$)|blur\(/g },
    { name: 'glow', pattern: /glow/gi },
    { name: 'gradient', pattern: /\bbg-(?:gradient|linear|radial|conic)-|(?:linear|radial|conic)-gradient\(/g },
]

const EXTENSIONS = ['.vue', '.ts', '.css']

function collect(path: string, out: string[]) {
    let stat
    try {
        stat = statSync(path)
    }
    catch {
        return
    }
    if (stat.isDirectory()) {
        for (const entry of readdirSync(path)) collect(join(path, entry), out)
    }
    else if (EXTENSIONS.some(ext => path.endsWith(ext))) {
        out.push(path)
    }
}

function lineOf(text: string, index: number) {
    return text.slice(0, index).split('\n').length
}

const files: string[] = []
for (const dir of SCOPED_DIRS) collect(join(ROOT, dir), files)
for (const file of SCOPED_FILES) collect(join(ROOT, file), files)

const problems: string[] = []
for (const file of files) {
    const rel = relative(ROOT, file)
    if (LEGACY_FILES.has(rel)) continue
    const text = readFileSync(file, 'utf8')
    for (const rule of RULES) {
        for (const match of text.matchAll(rule.pattern)) {
            problems.push(`${rel}:${lineOf(text, match.index ?? 0)}  ${rule.name}: "${match[0]}"`)
        }
    }
}

if (problems.length) {
    console.error(`check-style-rules: ${problems.length} problem(s)\n${problems.join('\n')}`)
    process.exit(1)
}
console.log(`check-style-rules: ${files.length - [...LEGACY_FILES].filter(f => files.includes(join(ROOT, f))).length} files clean`)
