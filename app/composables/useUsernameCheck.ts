/**
 * Username input state shared by /choose-username (V2ANM) and /profile/edit
 * (Q1PAu): lowercase as you type, the DB rule (utils/username.ts) and a
 * debounced fn_username_available check. The user's current username counts
 * as available without a check.
 */
import type { Ref } from 'vue'
import { normalizeUsername, validateUsername, type UsernameProblem } from '~/utils/username'

export const USERNAME_CHECK_DELAY_MS = 350

export type UsernameAvailability = 'idle' | 'checking' | 'available' | 'taken' | 'error'

export function useUsernameCheck(options: { current?: Ref<string | null | undefined> } = {}) {
    const { t } = useI18n()
    const profile = useProfileStore()

    const raw = ref('')
    const touched = ref(false)
    /** Set by the page when a save fails with 23505 (taken after the check). */
    const takenOnSave = ref(false)
    /** idle = not checked yet (invalid or empty); error = the check itself failed. */
    const availability = ref<UsernameAvailability>('idle')

    const username = computed(() => normalizeUsername(raw.value))
    const problem = computed<UsernameProblem | null>(() => validateUsername(username.value))
    const isCurrent = computed(() => !!options.current?.value && username.value === options.current.value)

    watch(raw, (value) => {
        const normalized = normalizeUsername(value)
        if (normalized !== value) raw.value = normalized
    })

    let timer: ReturnType<typeof setTimeout> | undefined
    let checkToken = 0

    watch(username, (value) => {
        takenOnSave.value = false
        if (timer) clearTimeout(timer)
        const token = ++checkToken
        if (validateUsername(value)) {
            availability.value = 'idle'
            return
        }
        if (isCurrent.value) {
            availability.value = 'idle'
            return
        }
        touched.value = true
        availability.value = 'checking'
        timer = setTimeout(async () => {
            try {
                const free = await profile.isUsernameAvailable(value)
                if (token === checkToken) availability.value = free ? 'available' : 'taken'
            }
            catch {
                if (token === checkToken) availability.value = 'error'
            }
        }, USERNAME_CHECK_DELAY_MS)
    })

    onBeforeUnmount(() => {
        if (timer) clearTimeout(timer)
    })

    /** Format problems show once the field loses focus or on submit; "taken" shows right away. */
    const problemKey = computed<UsernameProblem | 'taken' | null>(() => {
        if (problem.value && touched.value) return problem.value
        if (availability.value === 'taken' || takenOnSave.value) return 'taken'
        return null
    })

    const statusText = computed(() => {
        if (problemKey.value) return t(`auth.username.${problemKey.value}`)
        if (availability.value === 'checking') return t('auth.username.checking')
        if (availability.value === 'available') return t('auth.username.available')
        if (availability.value === 'error') return t('auth.username.unavailable')
        return ''
    })

    const tone = computed<'danger' | 'ok' | 'neutral'>(() => {
        if (problemKey.value) return 'danger'
        if (availability.value === 'available') return 'ok'
        return 'neutral'
    })

    /** Submit is blocked by a format problem or a known-taken name (a failed check does not block). */
    const blocked = computed(() => !!problem.value || availability.value === 'taken' || takenOnSave.value)

    return { raw, username, touched, takenOnSave, availability, problem, problemKey, statusText, tone, blocked, isCurrent }
}

export type UsernameCheck = ReturnType<typeof useUsernameCheck>
