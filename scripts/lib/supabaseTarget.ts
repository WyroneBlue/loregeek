/**
 * Resolves which Supabase project a script talks to. Scripts target the LOCAL
 * stack (`npx supabase@2 start`) by default and refuse anything else unless the
 * caller passes --remote AND sets LOREGEEK_CONFIRM_REMOTE to the target's
 * hostname. The URL in .env (the remote project) is never used implicitly.
 *
 * The CLI is pinned to v2 because supabase/config.toml still uses the v2
 * format (`[inbucket]`); override with SUPABASE_CLI if needed.
 */
import { execSync } from 'node:child_process'

export interface SupabaseTarget {
    url: string
    serviceKey: string
    anonKey: string
    remote: boolean
}

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]', 'host.docker.internal'])

/** True for http(s) URLs on the local machine only. */
export function isLocalUrl(url: string): boolean {
    try {
        const parsed = new URL(url)
        return (parsed.protocol === 'http:' || parsed.protocol === 'https:') && LOCAL_HOSTS.has(parsed.hostname)
    } catch {
        return false
    }
}

export function assertLocalUrl(url: string): void {
    if (!isLocalUrl(url)) {
        throw new Error(`Refusing to run against a non-local Supabase URL (${safeHost(url)}). This script only targets the local stack.`)
    }
}

function safeHost(url: string): string {
    try {
        return new URL(url).hostname
    } catch {
        return 'invalid URL'
    }
}

interface StatusJson {
    API_URL?: string
    SERVICE_ROLE_KEY?: string
    ANON_KEY?: string
}

/** Reads the local stack's URL and keys from `supabase status`. */
export function readLocalStack(cwd: string = process.cwd()): SupabaseTarget {
    const cli = process.env.SUPABASE_CLI ?? 'npx --yes supabase@2'
    let raw: string
    try {
        raw = execSync(`${cli} status -o json`, { cwd, stdio: ['ignore', 'pipe', 'ignore'], encoding: 'utf8' })
    } catch {
        throw new Error('The local Supabase stack is not running. Start it with `npx supabase@2 start`.')
    }
    const jsonStart = raw.indexOf('{')
    const status = JSON.parse(raw.slice(jsonStart)) as StatusJson
    if (!status.API_URL || !status.SERVICE_ROLE_KEY || !status.ANON_KEY) {
        throw new Error('`supabase status` did not return API_URL, SERVICE_ROLE_KEY and ANON_KEY.')
    }
    assertLocalUrl(status.API_URL)
    return { url: status.API_URL, serviceKey: status.SERVICE_ROLE_KEY, anonKey: status.ANON_KEY, remote: false }
}

export interface ResolveOptions {
    argv: readonly string[]
    env: NodeJS.ProcessEnv
    /** Whether the script supports --remote at all. */
    allowRemote: boolean
}

/**
 * Remote use needs both the --remote flag and LOREGEEK_CONFIRM_REMOTE equal to
 * the hostname of SUPABASE_URL, so a stray flag or env var alone never reaches
 * the remote project.
 */
export function resolveRemoteTarget(options: ResolveOptions): SupabaseTarget | null {
    if (!options.argv.includes('--remote')) return null
    if (!options.allowRemote) throw new Error('This script never runs against a remote project.')
    const url = options.env.SUPABASE_URL
    const serviceKey = options.env.SUPABASE_SERVICE_KEY
    const anonKey = options.env.SUPABASE_KEY ?? options.env.SUPABASE_ANON_KEY ?? ''
    if (!url || !serviceKey) throw new Error('--remote needs SUPABASE_URL and SUPABASE_SERVICE_KEY in the environment.')
    const host = safeHost(url)
    if (options.env.LOREGEEK_CONFIRM_REMOTE !== host) {
        throw new Error(`--remote also needs LOREGEEK_CONFIRM_REMOTE=${host} to confirm the target.`)
    }
    return { url, serviceKey, anonKey, remote: true }
}

export function resolveTarget(options: ResolveOptions): SupabaseTarget {
    return resolveRemoteTarget(options) ?? readLocalStack()
}
