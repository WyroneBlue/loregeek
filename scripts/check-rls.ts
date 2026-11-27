/**
 * RLS smoke test against the LOCAL Supabase stack only.
 *
 *   npx supabase@2 start && npx supabase@2 db reset && npx tsx scripts/seed.ts
 *   npx tsx scripts/check-rls.ts
 *
 * Creates throwaway users through the local service key (from `supabase status`),
 * proves the policies and grants from docs/build-plan.md section 4 hold, and
 * deletes the users again. Refuses any non-local URL; there is no --remote.
 */
import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js'
import { assertLocalUrl, resolveTarget } from './lib/supabaseTarget'

interface Result {
    name: string
    ok: boolean
    detail?: string
}

const results: Result[] = []

function check(name: string, ok: boolean, detail?: string): void {
    results.push({ name, ok, detail })
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && detail ? `  (${detail})` : ''}`)
}

const target = (() => {
    try {
        const t = resolveTarget({ argv: process.argv.slice(2), env: process.env, allowRemote: false })
        assertLocalUrl(t.url)
        return t
    } catch (error) {
        console.error(error instanceof Error ? error.message : error)
        process.exit(1)
    }
})()

const clientOptions = { auth: { persistSession: false, autoRefreshToken: false } }
const service = createClient(target.url, target.serviceKey, clientOptions)
const anon = createClient(target.url, target.anonKey, clientOptions)
const runId = Date.now().toString(36)
const PASSWORD = `rls-${runId}-Passw0rd!`
const createdUsers: string[] = []

interface TestUser {
    user: User
    client: SupabaseClient
    username: string
}

async function createTestUser(label: string): Promise<TestUser> {
    const email = `rls-${label}-${runId}@example.test`
    const { data, error } = await service.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true })
    if (error || !data.user) throw new Error(`createUser ${label}: ${error?.message}`)
    createdUsers.push(data.user.id)
    const client = createClient(target.url, target.anonKey, clientOptions)
    const signIn = await client.auth.signInWithPassword({ email, password: PASSWORD })
    if (signIn.error) throw new Error(`signIn ${label}: ${signIn.error.message}`)
    return { user: data.user, client, username: `rls_${label}_${runId}`.slice(0, 20) }
}

async function titleId(slug: string): Promise<number> {
    const { data, error } = await service.from('titles').select('id').eq('slug', slug).single()
    if (error || !data) throw new Error(`title ${slug} missing; run the seed first (${error?.message})`)
    return data.id as number
}

async function xpOf(userId: string): Promise<number> {
    const { data } = await service.from('profiles').select('xp_total').eq('id', userId).single()
    return (data?.xp_total as number | undefined) ?? -1
}

/** Every table that holds per-user rows (SHOULD 4). */
const USER_TABLES: Array<{ table: string, columns: string[] }> = [
    { table: 'profiles', columns: ['id'] },
    { table: 'progress', columns: ['user_id'] },
    { table: 'user_badges', columns: ['user_id'] },
    { table: 'xp_events', columns: ['user_id'] },
    { table: 'quiz_scores', columns: ['user_id'] },
    { table: 'quiz_answers', columns: ['user_id'] },
    { table: 'friends', columns: ['user_id', 'friend_id'] },
    { table: 'notifications', columns: ['user_id'] },
    { table: 'notification_preferences', columns: ['user_id'] },
    { table: 'push_subscriptions', columns: ['user_id'] },
    { table: 'ratings', columns: ['user_id'] },
    { table: 'reviews', columns: ['user_id'] },
    { table: 'review_submissions', columns: ['user_id'] },
    { table: 'review_reports', columns: ['user_id'] },
    { table: 'ai_requests', columns: ['user_id'] },
    { table: 'watch_plans', columns: ['user_id'] },
    { table: 'recap_reads', columns: ['user_id'] },
    { table: 'easter_egg_discoveries', columns: ['user_id'] },
]

async function main(): Promise<void> {
    console.log(`RLS check against local Supabase at ${new URL(target.url).host}\n`)

    const ironMan = await titleId('iron-man')
    const loki = await titleId('loki')
    const { data: question } = await service
        .from('quiz_questions')
        .select('id, correct_index, options')
        .eq('title_id', ironMan)
        .order('id')
        .limit(1)
        .single()
    if (!question) throw new Error('No quiz question for iron-man; run the seed first')
    const correct = question.correct_index as number
    const wrong = correct === 0 ? 1 : 0

    const a = await createTestUser('a')
    const b = await createTestUser('b')

    // ---------- profiles ----------
    const foreignInsert = await a.client.from('profiles').insert({ id: b.user.id, username: `${b.username}x`.slice(0, 20) })
    check('user cannot create a profile for someone else', foreignInsert.error !== null)
    const adminInsert = await a.client.from('profiles').insert({ id: a.user.id, is_admin: true })
    check('user cannot insert own profile with is_admin', adminInsert.error !== null)
    const xpInsert = await a.client.from('profiles').insert({ id: a.user.id, xp_total: 99999 })
    check('user cannot insert own profile with xp_total', xpInsert.error !== null)
    check('user can insert own profile', (await a.client.from('profiles').insert({ id: a.user.id, username: a.username })).error === null)
    check('second user can insert own profile', (await b.client.from('profiles').insert({ id: b.user.id, username: b.username })).error === null)

    const readOther = await a.client.from('profiles').select('id, city, is_admin').eq('id', b.user.id)
    check('user cannot read another user\'s profile', !readOther.error && readOther.data.length === 0, JSON.stringify(readOther.data))
    const readOwn = await a.client.from('profiles').select('id').eq('id', a.user.id)
    check('user can read own profile', readOwn.data?.length === 1)
    const anonProfiles = await anon.from('profiles').select('id').limit(5)
    check('anon cannot read profiles', anonProfiles.error !== null || anonProfiles.data.length === 0)

    for (const [column, value] of [['xp_total', 99999], ['level_int', 99], ['is_admin', true]] as const) {
        const res = await a.client.from('profiles').update({ [column]: value }).eq('id', a.user.id)
        check(`user cannot update own ${column}`, res.error !== null)
    }
    const { data: afterUpdate } = await service.from('profiles').select('xp_total, level_int, is_admin').eq('id', a.user.id).single()
    check('own xp_total/level_int/is_admin unchanged', afterUpdate?.xp_total === 0 && afterUpdate?.level_int === 1 && afterUpdate?.is_admin === false, JSON.stringify(afterUpdate))
    const nameUpdate = await a.client.from('profiles').update({ display_name: 'Agent A', show_in_global_ranking: true }).eq('id', a.user.id)
    check('user can update own display_name and privacy flags', nameUpdate.error === null, nameUpdate.error?.message)
    // PostgREST upsert = INSERT ... ON CONFLICT (id) DO UPDATE SET id = excluded.id, ... (onboarding.vue).
    const upsert = await a.client.from('profiles').upsert({ id: a.user.id, display_name: 'Agent A2', onboarding_completed: true }, { onConflict: 'id' })
    const { data: upserted } = await service.from('profiles').select('display_name, onboarding_completed').eq('id', a.user.id).single()
    check('user can merge-upsert own profile', upsert.error === null && upserted?.display_name === 'Agent A2' && upserted?.onboarding_completed === true, upsert.error?.message)
    const foreignUpsert = await a.client.from('profiles').upsert({ id: b.user.id, display_name: 'Hijacked' }, { onConflict: 'id' })
    const { data: bAfterUpsert } = await service.from('profiles').select('display_name').eq('id', b.user.id).single()
    check('user cannot upsert another user\'s profile', foreignUpsert.error !== null && bAfterUpsert?.display_name !== 'Hijacked')
    const adminUpsert = await a.client.from('profiles').upsert({ id: a.user.id, is_admin: true }, { onConflict: 'id' })
    check('upsert cannot set is_admin', adminUpsert.error !== null)
    const badName = await a.client.from('profiles').update({ username: 'Not Valid!' }).eq('id', a.user.id)
    check('username format is enforced', badName.error !== null)

    // ---------- XP and badges are server-only ----------
    const xpEvent = await a.client.from('xp_events').insert({ user_id: a.user.id, event_type: 'watch', xp_delta: 1000, dedupe_key: 'hack:1' })
    check('user cannot insert xp_events', xpEvent.error !== null)
    const { data: firstBadge } = await service.from('badges').select('id').eq('code', 'first_watch').single()
    const badgeInsert = await a.client.from('user_badges').insert({ user_id: a.user.id, badge_id: firstBadge?.id })
    check('user cannot insert user_badges', badgeInsert.error !== null)
    const recalc = await a.client.rpc('fn_recalc_xp', { uid: a.user.id })
    check('user cannot call fn_recalc_xp', recalc.error !== null)
    const createNotification = await a.client.rpc('fn_create_notification', { p_user_id: b.user.id, p_type: 'friend', p_title: 'spam' })
    check('user cannot call fn_create_notification', createNotification.error !== null)

    const adminWriteAsUser = await a.client.rpc('fn_admin_write', { p_admin_id: a.user.id, p_entity: 'badges', p_table: 'badges', p_action: 'delete', p_key_column: 'code', p_key: 'first_watch' })
    check('user cannot call fn_admin_write', adminWriteAsUser.error !== null)
    const auditCount = async (): Promise<number> => (await service.from('admin_audit_log').select('*', { count: 'exact', head: true })).count ?? -1
    const auditBefore = await auditCount()
    const badWrite = await service.rpc('fn_admin_write', {
        p_admin_id: a.user.id, p_entity: 'badges', p_table: 'badges', p_action: 'create',
        p_row: { code: `rls_${runId}`, name: 'x', category: 'not-a-category', rule: {} }, p_summary: 'create badge {code}',
    })
    check('fn_admin_write: a failed write leaves no audit row', badWrite.error !== null && await auditCount() === auditBefore)
    const goodWrite = await service.rpc('fn_admin_write', {
        p_admin_id: a.user.id, p_entity: 'badges', p_table: 'badges', p_action: 'create',
        p_row: { code: `rls_${runId}`, name: 'RLS', category: 'milestone', rule: { type: 'watch_any', count: 1 }, icon: 'play' }, p_summary: 'create badge {code}',
    })
    const { data: auditRow } = await service.from('admin_audit_log').select('summary, entity_id').order('id', { ascending: false }).limit(1).single()
    check('fn_admin_write: write and audit row land together', goodWrite.error === null && auditRow?.summary === `create badge rls_${runId}`, JSON.stringify(goodWrite.error ?? auditRow))
    const deleted = await service.rpc('fn_admin_write', { p_admin_id: a.user.id, p_entity: 'badges', p_table: 'badges', p_action: 'delete', p_key_column: 'code', p_key: `rls_${runId}`, p_summary: 'delete badge {code}' })
    check('fn_admin_write: delete is audited', deleted.error === null && await auditCount() === auditBefore + 2)
    const notAllowed = await service.rpc('fn_admin_write', { p_admin_id: a.user.id, p_entity: 'profiles', p_table: 'profiles', p_action: 'update', p_key: a.user.id, p_row: { is_admin: true } })
    check('fn_admin_write refuses tables outside its list', notAllowed.error !== null)

    // fn_publish_recap: service role only, atomic (promote or merge, drop the draft, one audit row).
    const publishAsUser = await a.client.rpc('fn_publish_recap', { p_title_id: ironMan, p_admin_id: a.user.id })
    check('user cannot call fn_publish_recap', publishAsUser.error !== null)
    const publishAsAnon = await anon.rpc('fn_publish_recap', { p_title_id: ironMan, p_admin_id: a.user.id })
    check('anon cannot call fn_publish_recap', publishAsAnon.error !== null)
    await service.from('context_summaries').delete().eq('title_id', ironMan)
    const recapRows = async (): Promise<Array<{ status: string, summary_text: string | null }>> =>
        ((await service.from('context_summaries').select('status, summary_text').eq('title_id', ironMan)).data ?? []) as Array<{ status: string, summary_text: string | null }>
    const recapAudit = async (): Promise<number> => (await service.from('admin_audit_log').select('*', { count: 'exact', head: true }).eq('admin_id', a.user.id).eq('entity', 'context_summaries')).count ?? -1
    const noDraft = await service.rpc('fn_publish_recap', { p_title_id: ironMan, p_admin_id: a.user.id })
    check('fn_publish_recap: no draft is an error and writes no audit row', noDraft.error !== null && await recapAudit() === 0)
    await service.from('context_summaries').insert({ title_id: ironMan, status: 'draft', summary_text: `draft ${runId}` })
    const promoted = await service.rpc('fn_publish_recap', { p_title_id: ironMan, p_admin_id: a.user.id })
    const afterPromote = await recapRows()
    check('fn_publish_recap: a lone draft becomes the published row', promoted.error === null && afterPromote.length === 1 && afterPromote[0]?.status === 'published' && afterPromote[0]?.summary_text === `draft ${runId}` && await recapAudit() === 1, JSON.stringify(promoted.error ?? afterPromote))
    await service.from('context_summaries').insert({ title_id: ironMan, status: 'draft', summary_text: `second ${runId}` })
    const merged = await service.rpc('fn_publish_recap', { p_title_id: ironMan, p_admin_id: a.user.id })
    const afterMerge = await recapRows()
    check('fn_publish_recap: draft merges into published, draft removed, one more audit row', merged.error === null && afterMerge.length === 1 && afterMerge[0]?.status === 'published' && afterMerge[0]?.summary_text === `second ${runId}` && await recapAudit() === 2, JSON.stringify(merged.error ?? afterMerge))
    await service.from('context_summaries').delete().eq('title_id', ironMan)
    await service.from('admin_audit_log').delete().eq('admin_id', a.user.id)

    // ---------- progress -> XP trigger ----------
    await a.client.from('progress').insert({ user_id: a.user.id, title_id: loki, status: 'watched' })
    check('watching a series gives 150 XP', await xpOf(a.user.id) === 150)
    await a.client.from('progress').update({ status: 'queued' }).eq('user_id', a.user.id).eq('title_id', loki)
    await a.client.from('progress').update({ status: 'watched' }).eq('user_id', a.user.id).eq('title_id', loki)
    check('re-ticking a title does not award XP twice', await xpOf(a.user.id) === 150)
    await a.client.from('progress').update({ status: 'queued' }).eq('user_id', a.user.id).eq('title_id', loki)
    check('un-watching removes the watch XP', await xpOf(a.user.id) === 0)

    // ---------- quiz ----------
    const directAnswer = await a.client.from('quiz_answers').insert({ user_id: a.user.id, question_id: question.id, first_answer_index: correct, first_correct: true })
    check('user cannot insert quiz_answers directly', directAnswer.error !== null)
    const hiddenColumn = await a.client.from('quiz_questions').select('correct_index').limit(1)
    check('user cannot read quiz_questions.correct_index', hiddenColumn.error !== null)
    const anonHidden = await anon.from('quiz_questions').select('id, correct_index').limit(1)
    check('anon cannot read quiz_questions.correct_index', anonHidden.error !== null)
    const starSelect = await anon.from('quiz_questions').select('*').limit(1)
    check('select(*) on quiz_questions fails for clients (SMALL 6)', starSelect.error !== null)
    const visibleColumns = await anon.from('quiz_questions').select('id, title_id, question, options, difficulty').limit(5)
    check('quiz questions are readable without correct_index', !visibleColumns.error && visibleColumns.data.length > 0)

    const notWatched = await a.client.rpc('fn_answer_quiz', { p_question_id: question.id, p_answer: correct })
    check('fn_answer_quiz refuses a title the user has not watched', notWatched.error !== null)
    await a.client.from('progress').insert({ user_id: a.user.id, title_id: ironMan, status: 'watched' })
    const xpBeforeQuiz = await xpOf(a.user.id)
    const wrongFirst = await a.client.rpc('fn_answer_quiz', { p_question_id: question.id, p_answer: wrong })
    check('wrong first answer gives no XP', wrongFirst.data?.correct === false && wrongFirst.data?.xp_awarded === 0 && wrongFirst.data?.first_attempt === true, JSON.stringify(wrongFirst.data ?? wrongFirst.error))
    const correctRetry = await a.client.rpc('fn_answer_quiz', { p_question_id: question.id, p_answer: correct })
    check('correct retry gives no XP', correctRetry.data?.correct === true && correctRetry.data?.xp_awarded === 0 && correctRetry.data?.first_attempt === false, JSON.stringify(correctRetry.data ?? correctRetry.error))
    check('A earned no quiz XP', await xpOf(a.user.id) === xpBeforeQuiz)

    await b.client.from('progress').insert({ user_id: b.user.id, title_id: ironMan, status: 'watched' })
    const correctFirst = await b.client.rpc('fn_answer_quiz', { p_question_id: question.id, p_answer: correct })
    check('correct first answer on a watched title gives 25 XP', correctFirst.data?.xp_awarded === 25, JSON.stringify(correctFirst.data ?? correctFirst.error))
    check('fn_answer_quiz returns the right option as correct_option (no correct_index key)', correctFirst.data?.correct_option === correct && !('correct_index' in (correctFirst.data ?? {})), JSON.stringify(correctFirst.data))
    check('B total is 100 (film) + 25 (quiz)', await xpOf(b.user.id) === 125)
    const answeredAgain = await b.client.rpc('fn_answer_quiz', { p_question_id: question.id, p_answer: correct })
    check('answering the same question again gives no XP', answeredAgain.data?.xp_awarded === 0 && await xpOf(b.user.id) === 125)

    const badAnswer = await service.from('quiz_questions').update({ correct_index: 99 }).eq('id', question.id)
    check('DB rejects a correct_index outside the options', badAnswer.error !== null)
    // A pre-existing quiz XP row: the first correct answer must not report XP it did not write.
    const conflictQuestion = await service.from('quiz_questions').select('id, correct_index').eq('title_id', ironMan).neq('id', question.id).order('id').limit(1).single()
    if (conflictQuestion.data) {
        await service.from('xp_events').insert({ user_id: b.user.id, title_id: ironMan, event_type: 'quiz', xp_delta: 25, dedupe_key: `quiz:${conflictQuestion.data.id}` })
        const conflict = await b.client.rpc('fn_answer_quiz', { p_question_id: conflictQuestion.data.id, p_answer: conflictQuestion.data.correct_index })
        check('fn_answer_quiz reports 0 XP when the XP row already existed', conflict.data?.first_attempt === true && conflict.data?.xp_awarded === 0, JSON.stringify(conflict.data ?? conflict.error))
        await service.from('xp_events').delete().eq('user_id', b.user.id).eq('dedupe_key', `quiz:${conflictQuestion.data.id}`)
    } else {
        check('fn_answer_quiz conflict case has a second iron-man question', false)
    }

    // ---------- friends ----------
    const selfAccepted = await a.client.from('friends').insert({ user_id: a.user.id, friend_id: b.user.id, status: 'accepted' })
    check('user cannot insert an accepted friendship', selfAccepted.error !== null)
    const selfFriend = await a.client.from('friends').insert({ user_id: a.user.id, friend_id: a.user.id })
    check('user cannot befriend themselves', selfFriend.error !== null)
    const request = await a.client.from('friends').insert({ user_id: a.user.id, friend_id: b.user.id })
    check('user can send a pending request', request.error === null, request.error?.message)
    const reverse = await b.client.from('friends').insert({ user_id: b.user.id, friend_id: a.user.id })
    check('a second row for the same pair is rejected', reverse.error !== null)
    await a.client.from('friends').update({ status: 'accepted' }).eq('user_id', a.user.id).eq('friend_id', b.user.id)
    const { data: stillPending } = await service.from('friends').select('status').eq('user_id', a.user.id).eq('friend_id', b.user.id).single()
    check('sender cannot accept their own request', stillPending?.status === 'pending', stillPending?.status)
    const hijack = await b.client.from('friends').update({ user_id: b.user.id }).eq('user_id', a.user.id).eq('friend_id', b.user.id)
    check('recipient cannot rewrite the pair', hijack.error !== null)
    const accept = await b.client.from('friends').update({ status: 'accepted' }).eq('user_id', a.user.id).eq('friend_id', b.user.id).select()
    check('recipient can accept', !accept.error && accept.data?.length === 1, accept.error?.message)
    const bNotifications = await b.client.from('notifications').select('type, data').eq('type', 'friend')
    check('friend request notified the recipient', (bNotifications.data ?? []).some(n => (n.data as { kind?: string }).kind === 'request'))
    const foreignNotifications = await a.client.from('notifications').select('id').eq('user_id', b.user.id)
    check('user cannot read another user\'s notifications', (foreignNotifications.data ?? []).length === 0)
    const notificationEdit = await a.client.from('notifications').update({ type: 'badge' }).eq('user_id', a.user.id)
    check('notifications: only the read flag is writable', notificationEdit.error !== null)

    // Request spam: insert, delete, insert ... notifies the target once.
    const d = await createTestUser('d')
    await d.client.from('profiles').insert({ id: d.user.id, username: d.username })
    for (let i = 0; i < 3; i++) {
        await d.client.from('friends').insert({ user_id: d.user.id, friend_id: a.user.id })
        await d.client.from('friends').delete().eq('user_id', d.user.id).eq('friend_id', a.user.id)
    }
    const spam = await service.from('notifications').select('id').eq('user_id', a.user.id).eq('type', 'friend').eq('data->>kind', 'request').eq('data->>user_id', d.user.id)
    check('repeated friend requests notify the target only once', spam.data?.length === 1, `got ${spam.data?.length}`)

    const friendProfiles = await a.client.rpc('fn_friend_profiles')
    const friendRow = (friendProfiles.data ?? []).find((f: { friend_id: string }) => f.friend_id === b.user.id)
    check('fn_friend_profiles shows an accepted friend with progress', friendRow?.status === 'accepted' && Array.isArray(friendRow?.watched_slugs), JSON.stringify(friendProfiles.error ?? friendRow))
    const found = await a.client.rpc('fn_find_profile_by_username', { p_username: b.username.toUpperCase() })
    const foundRow = found.data?.[0] as Record<string, unknown> | undefined
    check('fn_find_profile_by_username finds by name and exposes no private fields', foundRow?.id === b.user.id && !('city' in (foundRow ?? {})) && !('is_admin' in (foundRow ?? {})))

    // ---------- leaderboard ----------
    const global = await a.client.rpc('fn_leaderboard', { p_scope: 'global' })
    const globalIds = (global.data ?? []).map((r: { user_id: string }) => r.user_id)
    const { data: optedIn } = await service.from('profiles').select('id').eq('show_in_global_ranking', true)
    const optedInIds = new Set((optedIn ?? []).map(p => p.id as string))
    check('fn_leaderboard(global) lists the opted-in user', globalIds.includes(a.user.id))
    check('fn_leaderboard(global) hides users who did not opt in', !globalIds.includes(b.user.id) && globalIds.every((id: string) => optedInIds.has(id)), JSON.stringify(global.error))
    const friendsBoard = await a.client.rpc('fn_leaderboard', { p_scope: 'friends' })
    const friendsIds = (friendsBoard.data ?? []).map((r: { user_id: string }) => r.user_id)
    check('fn_leaderboard(friends) lists self and accepted friends', friendsIds.includes(a.user.id) && friendsIds.includes(b.user.id))
    await b.client.from('profiles').update({ share_progress_with_friends: false }).eq('id', b.user.id)
    const friendsHidden = await a.client.rpc('fn_leaderboard', { p_scope: 'friends' })
    check('fn_leaderboard(friends) hides a friend who stopped sharing', !(friendsHidden.data ?? []).some((r: { user_id: string }) => r.user_id === b.user.id))
    const anonBoard = await anon.rpc('fn_leaderboard', { p_scope: 'global' })
    check('anon cannot call fn_leaderboard', anonBoard.error !== null)

    // ---------- usernames ----------
    const anonAvailable = await anon.rpc('fn_username_available', { p_username: 'someone' })
    check('anon cannot call fn_username_available', anonAvailable.error !== null)
    const taken = await b.client.rpc('fn_username_available', { p_username: a.username })
    const own = await a.client.rpc('fn_username_available', { p_username: a.username })
    const free = await b.client.rpc('fn_username_available', { p_username: `free_${runId}`.slice(0, 20) })
    const invalid = await b.client.rpc('fn_username_available', { p_username: 'No' })
    check('fn_username_available: taken, own, free and invalid names', taken.data === false && own.data === true && free.data === true && invalid.data === false)

    // ---------- ratings ----------
    const unwatchedRating = await a.client.from('ratings').insert({ user_id: a.user.id, title_id: await titleId('black-panther'), rating: 3 })
    check('a rating on an unwatched title is denied', unwatchedRating.error !== null, JSON.stringify(unwatchedRating.error))
    const watchedRating = await a.client.from('ratings').insert({ user_id: a.user.id, title_id: ironMan, rating: 4 })
    check('a rating on a watched title is allowed', watchedRating.error === null, JSON.stringify(watchedRating.error))
    const otherRatings = await b.client.from('ratings').select('user_id').eq('title_id', ironMan)
    check('user cannot read another user\'s ratings', (otherRatings.data ?? []).every(r => r.user_id === b.user.id))
    const stats = await anon.from('title_rating_stats').select('*').eq('title_id', ironMan).maybeSingle()
    check('title_rating_stats aggregates for anon (title_id, avg, count only)', Number(stats.data?.rating_count) >= 1 && Object.keys(stats.data ?? {}).sort().join(',') === 'avg_rating,rating_count,title_id', JSON.stringify(stats.data ?? stats.error))

    // ---------- public tables ----------
    for (const table of ['franchises', 'titles', 'badges', 'ticket_providers', 'locations', 'title_locations', 'universes', 'timeline_branches', 'app_config', 'retcons', 'context_summaries']) {
        const res = await anon.from(table).select('*').limit(1)
        check(`anon can read ${table}`, !res.error && res.data.length === 1, res.error?.message)
    }
    for (const table of ['title_videos', 'title_tickets', 'upcoming_releases']) {
        const res = await anon.from(table).select('*').limit(1)
        check(`anon can query ${table}`, !res.error, res.error?.message)
    }
    const anonWrite = await anon.from('titles').update({ title: 'hacked' }).eq('id', ironMan).select()
    check('anon cannot write public tables', anonWrite.error !== null || (anonWrite.data ?? []).length === 0)
    const userWrite = await a.client.from('badges').insert({ code: 'hack', name: 'x', category: 'milestone', rule: {} })
    check('user cannot write public tables', userWrite.error !== null)
    await service.from('context_summaries').upsert({ title_id: ironMan, summary_text: 'draft', status: 'draft' }, { onConflict: 'title_id,status' })
    const drafts = await anon.from('context_summaries').select('id').eq('status', 'draft')
    check('draft recaps are hidden', !drafts.error && drafts.data.length === 0)
    await service.from('context_summaries').delete().eq('title_id', ironMan).eq('status', 'draft')
    for (const table of ['progress', 'ratings', 'friends', 'watch_plans', 'notification_preferences', 'push_subscriptions', 'quiz_answers', 'recap_reads', 'easter_egg_discoveries', 'notifications', 'user_badges', 'xp_events']) {
        const res = await anon.from(table).select('*').limit(1)
        check(`anon has no access to ${table}`, res.error !== null)
    }
    const anonReviewWrite = await anon.from('reviews').insert({ user_id: a.user.id, title_id: ironMan, body: 'anonymous review text' })
    check('anon cannot write reviews', anonReviewWrite.error !== null)
    const userReviewWrite = await a.client.from('reviews').insert({ user_id: a.user.id, title_id: ironMan, body: 'bypassing moderation', status: 'approved' })
    check('user cannot write reviews directly (moderated route only)', userReviewWrite.error !== null)
    // reviews: server routes only (hardening 2). No column is readable by clients,
    // least of all user_id, moderation and report_count; not even the own row.
    const { data: ownReview } = await service.from('reviews').insert({ user_id: a.user.id, title_id: ironMan, body: 'An approved review long enough.', status: 'approved' }).select('id').single()
    const anonReviewSecrets = await anon.from('reviews').select('id, user_id, moderation').limit(1)
    check('anon cannot select reviews.user_id/moderation', anonReviewSecrets.error !== null, JSON.stringify(anonReviewSecrets.data))
    const anonReviewBody = await anon.from('reviews').select('id, body').eq('status', 'approved').limit(1)
    check('anon cannot select reviews at all (GET /api/reviews only)', anonReviewBody.error !== null, JSON.stringify(anonReviewBody.data))
    const userReviewSecrets = await b.client.from('reviews').select('id, user_id, moderation, report_count').limit(1)
    check('user cannot select reviews.user_id/moderation/report_count', userReviewSecrets.error !== null, JSON.stringify(userReviewSecrets.data))
    const ownReviewRead = await a.client.from('reviews').select('id, body').eq('id', ownReview?.id)
    check('user cannot select even the own review directly (GET /api/reviews/mine)', ownReviewRead.error !== null, JSON.stringify(ownReviewRead.data))
    const ownReviewDelete = await a.client.from('reviews').delete().eq('id', ownReview?.id)
    const { data: reviewStill } = await service.from('reviews').select('id').eq('id', ownReview?.id).maybeSingle()
    check('user cannot delete reviews directly (DELETE /api/reviews/:id)', ownReviewDelete.error !== null && reviewStill !== null, ownReviewDelete.error?.message)
    await service.from('reviews').delete().eq('id', ownReview?.id)

    // Quota claims: service role only, count + insert atomic under a per-user lock.
    for (const [label, client] of [['user', a.client], ['anon', anon]] as const) {
        const aiClaim = await client.rpc('fn_claim_ai_request', { p_user_id: a.user.id, p_kind: 'recap', p_limit: 100 })
        check(`${label} cannot call fn_claim_ai_request`, aiClaim.error !== null)
        const reviewClaim = await client.rpc('fn_claim_review_submission', { p_user_id: a.user.id, p_title_id: ironMan, p_limit: 100 })
        check(`${label} cannot call fn_claim_review_submission`, reviewClaim.error !== null)
    }
    const parallelAi = await Promise.all(Array.from({ length: 8 }, () => service.rpc('fn_claim_ai_request', { p_user_id: a.user.id, p_kind: 'recap', p_limit: 3 })))
    const aiGranted = parallelAi.filter(r => r.data === true).length
    const { count: aiRows } = await service.from('ai_requests').select('*', { count: 'exact', head: true }).eq('user_id', a.user.id)
    check('fn_claim_ai_request: 8 parallel claims, limit 3 -> exactly 3 granted and logged', aiGranted === 3 && aiRows === 3 && parallelAi.every(r => r.error === null), JSON.stringify({ aiGranted, aiRows, errors: parallelAi.map(r => r.error?.message).filter(Boolean) }))
    const otherKindUser = await service.rpc('fn_claim_ai_request', { p_user_id: b.user.id, p_kind: 'recap', p_limit: 3 })
    check('fn_claim_ai_request: the quota is per user', otherKindUser.data === true)
    const badKind = await service.rpc('fn_claim_ai_request', { p_user_id: a.user.id, p_kind: 'anything', p_limit: 99 })
    check('ai_requests only accepts known kinds', badKind.error !== null)
    const parallelReviews = await Promise.all(Array.from({ length: 8 }, () => service.rpc('fn_claim_review_submission', { p_user_id: b.user.id, p_title_id: ironMan, p_limit: 3 })))
    const reviewGranted = parallelReviews.filter(r => r.data === true).length
    const { count: submissionRows } = await service.from('review_submissions').select('*', { count: 'exact', head: true }).eq('user_id', b.user.id)
    check('fn_claim_review_submission: 8 parallel claims, limit 3 -> exactly 3 granted and logged', reviewGranted === 3 && submissionRows === 3, JSON.stringify({ reviewGranted, submissionRows }))

    // ---------- retention of the rate-limit logs (90 days, privacy text) ----------
    for (const [label, client] of [['user', a.client], ['anon', anon]] as const) {
        const purge = await client.rpc('fn_purge_rate_limit_logs')
        check(`${label} cannot call fn_purge_rate_limit_logs`, purge.error !== null)
    }
    const shortWindow = await service.rpc('fn_purge_rate_limit_logs', { p_older_than: '1 hour' })
    check('fn_purge_rate_limit_logs refuses a window shorter than a day', shortWindow.error !== null)
    const old = new Date(Date.now() - 91 * 86_400_000).toISOString()
    const recent = new Date(Date.now() - 89 * 86_400_000).toISOString()
    const seeded = await Promise.all([
        service.from('review_submissions').insert([{ user_id: a.user.id, title_id: ironMan, created_at: old }, { user_id: a.user.id, title_id: ironMan, created_at: recent }]),
        service.from('ai_requests').insert([{ user_id: b.user.id, kind: 'recap', created_at: old }, { user_id: b.user.id, kind: 'recap', created_at: recent }]),
    ])
    const countLogs = async (table: string, userId: string) =>
        (await service.from(table).select('*', { count: 'exact', head: true }).eq('user_id', userId)).count ?? -1
    const before90 = { reviews: await countLogs('review_submissions', a.user.id), ai: await countLogs('ai_requests', b.user.id) }
    const purged = await service.rpc('fn_purge_rate_limit_logs')
    const after90 = { reviews: await countLogs('review_submissions', a.user.id), ai: await countLogs('ai_requests', b.user.id) }
    check(
        'fn_purge_rate_limit_logs deletes only rows older than 90 days in both logs',
        seeded.every(r => r.error === null) && purged.error === null && (purged.data as number) >= 2
        && after90.reviews === before90.reviews - 1 && after90.ai === before90.ai - 1,
        JSON.stringify({ errors: [...seeded.map(r => r.error?.message), purged.error?.message].filter(Boolean), purged: purged.data, before90, after90 }),
    )

    for (const table of ['admin_audit_log', 'generated_recaps', 'review_submissions', 'ai_requests']) {
        const res = await a.client.from(table).select('*').limit(1)
        check(`user cannot read ${table}`, res.error !== null || res.data.length === 0)
    }

    // ---------- account deletion leaves no rows (SHOULD 4) ----------
    const c = await createTestUser('c')
    await c.client.from('profiles').insert({ id: c.user.id, username: c.username })
    const quizTitle = ironMan
    // Ratings need a watched progress row, so progress goes first.
    const progressWrite = await c.client.from('progress').insert({ user_id: c.user.id, title_id: quizTitle, status: 'watched' })
    const writes = await Promise.all([
        Promise.resolve(progressWrite),
        c.client.from('ratings').insert({ user_id: c.user.id, title_id: quizTitle, rating: 5 }),
        c.client.from('notification_preferences').insert({ user_id: c.user.id, quiz: true }),
        c.client.from('push_subscriptions').insert({ user_id: c.user.id, platform: 'web', token: `token-${runId}` }),
        c.client.from('recap_reads').insert({ user_id: c.user.id, title_id: quizTitle }),
        c.client.from('easter_egg_discoveries').insert({ user_id: c.user.id, code: 'the_watcher' }),
        c.client.from('watch_plans').insert({ user_id: c.user.id, target_slug: 'black-panther', reminder_days: [1, 3], timezone: 'Europe/Amsterdam' }),
        c.client.from('quiz_scores').insert({ user_id: c.user.id, quiz_id: 'phase-1', score: 3, max_score: 5 }),
        c.client.from('friends').insert({ user_id: c.user.id, friend_id: a.user.id }),
    ])
    const writeErrors = writes.map(w => w.error?.message).filter(Boolean)
    check('deleted-user fixture: own writes succeed', writeErrors.length === 0, writeErrors.join('; '))
    await c.client.rpc('fn_answer_quiz', { p_question_id: question.id, p_answer: correct })
    await service.from('user_badges').insert({ user_id: c.user.id, badge_id: firstBadge?.id })
    await a.client.from('friends').update({ status: 'accepted' }).eq('user_id', c.user.id).eq('friend_id', a.user.id)
    const { data: review } = await service.from('reviews').insert({ user_id: c.user.id, title_id: quizTitle, body: 'A review long enough to pass.', status: 'approved' }).select('id').single()
    await service.from('review_reports').insert({ review_id: review?.id, user_id: c.user.id, reason: 'test' })
    await service.from('review_submissions').insert({ user_id: c.user.id, title_id: quizTitle })
    await service.rpc('fn_claim_ai_request', { p_user_id: c.user.id, p_kind: 'recap', p_limit: 5 })
    const { data: audit } = await service.from('admin_audit_log').insert({ admin_id: c.user.id, entity: 'titles', entity_id: '1', action: 'update', summary: 'rls check' }).select('id').single()

    const countRows = async (): Promise<Record<string, number>> => {
        const counts: Record<string, number> = {}
        for (const { table, columns } of USER_TABLES) {
            let total = 0
            for (const column of columns) {
                const { count } = await service.from(table).select('*', { count: 'exact', head: true }).eq(column, c.user.id)
                total += count ?? 0
            }
            counts[table] = total
        }
        return counts
    }
    const before = await countRows()
    const empty = Object.entries(before).filter(([, n]) => n === 0).map(([t]) => t)
    check('deleted-user fixture: every user table has rows', empty.length === 0, `empty: ${empty.join(', ')}`)

    const deletion = await service.auth.admin.deleteUser(c.user.id)
    createdUsers.splice(createdUsers.indexOf(c.user.id), 1)
    check('deleting the auth user succeeds', deletion.error === null, deletion.error?.message)
    const after = await countRows()
    const left = Object.entries(after).filter(([, n]) => n > 0)
    check('a deleted user leaves no rows in any user table', left.length === 0, JSON.stringify(left))
    const { data: auditAfter } = await service.from('admin_audit_log').select('admin_id').eq('id', audit?.id).single()
    check('admin_audit_log keeps the entry with admin_id set to null', auditAfter !== null && auditAfter.admin_id === null)
    await service.from('admin_audit_log').delete().eq('id', audit?.id)
}

async function cleanup(): Promise<void> {
    for (const id of createdUsers) await service.auth.admin.deleteUser(id)
}

main()
    .catch((error: unknown) => {
        check('script ran to completion', false, error instanceof Error ? error.message : String(error))
    })
    .finally(async () => {
        await cleanup()
        const failed = results.filter(r => !r.ok)
        console.log(`\n${results.length - failed.length}/${results.length} checks passed`)
        process.exit(failed.length > 0 ? 1 : 0)
    })
