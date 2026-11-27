/**
 * Collectibles as data: admin validation (contract + areas and slots that
 * exist in code), the table <-> contract mapping, the delete rule, the
 * migration section (table, RLS, seed, discovery code check) and the admin
 * copy for every area and slot.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
    COLLECTIBLE_AREA_IDS,
    COLLECTIBLE_AREAS,
    DEFAULT_COLLECTIBLES,
    NON_COLLECTIBLE_EXTRA_CODES,
} from '#shared/catalog/collectibles'
import { adminCollectibleSchema, COLLECTIBLE_LOCALES, collectiblesSchema, type Collectible } from '#shared/schemas'
import { fieldMessagesFromZod, parseForm, serverStatus } from '~/utils/adminForm'
import {
    COLLECTIBLE_COLUMNS,
    collectibleDeleteConflict,
    collectibleFromRow,
    collectibleToRow,
    type CollectibleRow,
} from '../../server/utils/collectibles'
import { zodFieldErrors } from '../../server/utils/validate'

const ROOT = resolve(import.meta.dirname, '../..')
const read = (path: string) => readFileSync(join(ROOT, path), 'utf8')
const readJson = (path: string) => JSON.parse(read(path)) as Record<string, unknown>

const stone = DEFAULT_COLLECTIBLES[0]!

function item(overrides: Partial<Collectible> = {}): Collectible {
    return { ...stone, code: 'caps_shield', set: 'caps_shield', ...overrides }
}

function fieldsOf(input: unknown): string[] {
    const result = adminCollectibleSchema.safeParse(input)
    return result.success ? [] : Object.keys(zodFieldErrors(result.error)).sort()
}

describe('admin collectible validation', () => {
    it('accepts the six seeded stones', () => {
        expect(DEFAULT_COLLECTIBLES).toHaveLength(6)
        for (const entry of DEFAULT_COLLECTIBLES) expect(fieldsOf(entry), entry.code).toEqual([])
    })

    it('refuses the codes of the extras that are not collectibles', () => {
        for (const code of NON_COLLECTIBLE_EXTRA_CODES) expect(fieldsOf(item({ code })), code).toEqual(['code'])
    })

    it('a code is snake_case and at most 40 characters', () => {
        expect(fieldsOf(item({ code: 'Caps-Shield' }))).toEqual(['code'])
        expect(fieldsOf(item({ code: 'a'.repeat(41) }))).toEqual(['code'])
        expect(fieldsOf(item({ code: 'a'.repeat(40) }))).toEqual([])
    })

    it('accepts every area with each of its slots and with a random slot', () => {
        for (const area of COLLECTIBLE_AREA_IDS) {
            expect(fieldsOf(item({ placement: { mode: 'fixed', area, slot: null } })), area).toEqual([])
            for (const slot of COLLECTIBLE_AREAS[area].slots) {
                expect(fieldsOf(item({ placement: { mode: 'fixed', area, slot } })), `${area}/${slot}`).toEqual([])
            }
        }
    })

    it('refuses an area that does not exist and a slot of another area', () => {
        expect(fieldsOf(item({ placement: { mode: 'fixed', area: 'checkout', slot: null } }))).toEqual(['placement.area'])
        expect(fieldsOf(item({ placement: { mode: 'fixed', area: 'quiz', slot: 'facts_heading' } }))).toEqual(['placement.slot'])
        expect(fieldsOf(item({ placement: { mode: 'fixed', area: 'scene_earth', slot: 'page_end' } }))).toEqual(['placement.slot'])
    })

    it('a fixed place needs an area; a random place takes none', () => {
        expect(fieldsOf({ ...item(), placement: { mode: 'fixed', slot: null } })).toEqual(['placement.area'])
        expect(fieldsOf({ ...item(), placement: { mode: 'random', area: 'home' } })).toEqual(['placement'])
        expect(fieldsOf({ ...item(), placement: { mode: 'sometimes' } })).toEqual(['placement.mode'])
    })

    it('the model is a .glb under /models/, never a URL or a path that climbs out', () => {
        for (const url of ['https://example.com/a.glb', '//example.com/a.glb', '/models/../secret.glb', '/models/a.gltf', '/img/a.glb', '/models/.glb', '/models/A.glb']) {
            expect(fieldsOf(item({ model: { url, node: 'Shield' } })), url).toEqual(['model.url'])
        }
        expect(fieldsOf(item({ model: { url: '/models/shields/caps-shield_v2.glb', node: 'Shield' } }))).toEqual([])
        expect(fieldsOf(item({ model: { url: '/models/shield.glb', node: ' ' } }))).toEqual(['model.node'])
    })

    it('needs an English name; other languages are optional and never empty', () => {
        expect(fieldsOf({ ...item(), names: { nl: 'Schild' } })).toEqual(['names.en'])
        expect(fieldsOf(item({ names: { en: 'Shield' } }))).toEqual([])
        expect(fieldsOf(item({ names: { en: 'Shield', ja: '' } }))).toEqual(['names.ja'])
        expect(fieldsOf({ ...item(), names: { en: 'Shield', de: 'Schild' } })).toEqual(['names'])
    })

    it('checks colour, sort order and enabled, and rejects unknown keys', () => {
        expect(fieldsOf(item({ colour: 'red' }))).toEqual(['colour'])
        expect(fieldsOf(item({ sort_order: -1 }))).toEqual(['sort_order'])
        expect(fieldsOf(item({ sort_order: 1.5 }))).toEqual(['sort_order'])
        expect(fieldsOf({ ...item(), enabled: 'yes' })).toEqual(['enabled'])
        expect(fieldsOf({ ...item(), hint: 'behind the sofa' })).toEqual(['_'])
    })

    it('every admin message has its own copy', () => {
        const errors = (readJson('i18n/locales/en/admin.json').admin as { errors: Record<string, string> }).errors
        const result = adminCollectibleSchema.safeParse({
            ...item({ code: 'snap', colour: 'red', model: { url: 'shield.glb', node: 'Shield' } }),
            placement: { mode: 'fixed', area: 'checkout', slot: null },
        })
        expect(result.success).toBe(false)
        if (result.success) return
        const messages = fieldMessagesFromZod(result.error)
        expect(messages).toEqual({
            'code': { key: 'admin.errors.reservedCode' },
            'colour': { key: 'admin.errors.hexColour' },
            'model.url': { key: 'admin.errors.modelPath' },
            'placement.area': { key: 'admin.errors.unknownArea' },
        })
        const slot = adminCollectibleSchema.safeParse(item({ placement: { mode: 'fixed', area: 'quiz', slot: 'scene' } }))
        expect(slot.success ? null : fieldMessagesFromZod(slot.error)).toEqual({ 'placement.slot': { key: 'admin.errors.unknownSlot' } })
        for (const key of ['reservedCode', 'hexColour', 'modelPath', 'unknownArea', 'unknownSlot']) expect(errors[key], key).toBeTruthy()
    })

    it('an empty admin form names the required fields', () => {
        const parsed = parseForm(adminCollectibleSchema, {
            code: '', franchise: 'mcu', set: '', names: { en: '' }, model: { url: '', node: '' }, colour: '',
            placement: { mode: 'fixed', area: null, slot: null }, sort_order: '', enabled: true,
        }, ['sort_order'])
        expect(Object.keys(parsed.errors ?? {}).sort()).toEqual(['code', 'colour', 'model.node', 'model.url', 'names.en', 'placement.area', 'set', 'sort_order'])
        expect(parsed.errors?.['placement.area']).toEqual({ key: 'admin.errors.required' })
        expect(parsed.errors?.['names.en']).toEqual({ key: 'admin.errors.required' })
    })
})

describe('collectible table mapping', () => {
    const fixed = item({ placement: { mode: 'fixed', area: 'title', slot: 'facts_heading' }, enabled: false, sort_order: 7 })

    it('maps the contract to columns and back', () => {
        const row = collectibleToRow(fixed, 3)
        expect(row).toEqual({
            code: 'caps_shield',
            franchise_id: 3,
            set_code: 'caps_shield',
            names: stone.names,
            model_url: stone.model.url,
            model_node: stone.model.node,
            colour: stone.colour,
            placement_mode: 'fixed',
            placement_area: 'title',
            placement_slot: 'facts_heading',
            sort_order: 7,
            enabled: false,
        })
        expect(Object.keys(row).sort()).toEqual(COLLECTIBLE_COLUMNS.split(', ').sort())
        expect(collectibleFromRow(row, 'mcu')).toEqual(fixed)
    })

    it('a random place stores no area or slot; a random slot is null', () => {
        const random = collectibleToRow(item(), 1)
        expect([random.placement_mode, random.placement_area, random.placement_slot]).toEqual(['random', null, null])
        expect(collectibleFromRow(random, 'mcu').placement).toEqual({ mode: 'random' })

        const anySlot = item({ placement: { mode: 'fixed', area: 'home', slot: null } })
        const row = collectibleToRow(anySlot, 1)
        expect([row.placement_area, row.placement_slot]).toEqual(['home', null])
        expect(collectibleFromRow(row, 'mcu')).toEqual(anySlot)
    })

    it('mapped rows pass the public response schema', () => {
        const rows: CollectibleRow[] = DEFAULT_COLLECTIBLES.map(entry => collectibleToRow(entry, 1))
        expect(collectiblesSchema.parse(rows.map(row => collectibleFromRow(row, 'mcu')))).toEqual(DEFAULT_COLLECTIBLES)
    })
})

describe('deleting a collectible', () => {
    it('is allowed while nobody has found it', () => {
        expect(collectibleDeleteConflict('caps_shield', 0)).toBeNull()
    })

    it('is refused with a 409 that points at disabling once it has been found', () => {
        const error = collectibleDeleteConflict('space_stone', 3)
        expect(error?.statusCode).toBe(409)
        expect(error?.message).toContain('disable it instead')
        expect(error?.data).toEqual({ code: 'collectible_has_discoveries', discoveries: 3 })
    })

    it('the admin page reads the status of a failed request', () => {
        expect(serverStatus({ statusCode: 409 })).toBe(409)
        expect(serverStatus({ status: 409 })).toBe(409)
        expect(serverStatus({ data: { statusCode: 400 } })).toBe(400)
        expect(serverStatus(new Error('offline'))).toBeNull()
        expect(serverStatus(null)).toBeNull()
    })
})

describe('collectible routes', () => {
    const handlers = read('server/admin/collectibles.ts')

    it('every admin route is one handler of adminCollectibles', () => {
        for (const [file, handler] of [['index.get.ts', 'list'], ['index.post.ts', 'create'], ['[code].put.ts', 'update'], ['[code].delete.ts', 'remove']] as const) {
            expect(read(`server/api/admin/collectibles/${file}`)).toContain(`export default adminCollectibles.${handler}`)
        }
    })

    it('every handler checks for an admin first and writes through fn_admin_write (audit log)', () => {
        expect(handlers).toMatch(/async function adminContext\(event: H3Event\)[^}]*await requireAdmin\(event\)/)
        const bodies = handlers.split('defineEventHandler(').slice(1)
        expect(bodies).toHaveLength(4)
        for (const body of bodies) expect(body.trimStart().split('\n')[1]).toContain('await adminContext(event)')
        expect(handlers.match(/await adminWrite\(ctx, \{/g)).toHaveLength(3)
        expect(handlers.match(/readZodBody\(event, adminCollectibleSchema\)/g)).toHaveLength(2)
        expect(handlers).not.toMatch(/\.(insert|update|upsert|delete)\(/)
    })

    it('a delete counts the discoveries before it writes', () => {
        const remove = handlers.slice(handlers.indexOf('const remove ='))
        expect(remove.indexOf("from('easter_egg_discoveries')")).toBeGreaterThan(-1)
        expect(remove.indexOf('collectibleDeleteConflict(')).toBeLessThan(remove.indexOf('adminWrite('))
    })

    it('the public route returns enabled items of the franchise, validated, in order', () => {
        const route = read('server/api/collectibles.get.ts')
        expect(route).toContain("const FRANCHISE = 'mcu'")
        expect(route).toContain(".eq('franchises.code', FRANCHISE)")
        expect(route).toContain(".eq('enabled', true)")
        expect(route).toContain(".order('sort_order', { ascending: true })")
        expect(route).toContain('collectiblesSchema.safeParse(')
        expect(route).toContain('config.public.supabase.key')
        expect(route).not.toContain('serviceKey')
    })
})

describe('collectibles in the migration', () => {
    const sql = read('supabase/migrations/20261127000000_loregeek_redesign.sql')
    const section = sql.slice(sql.indexOf('-- 7. COLLECTIBLES'))
    const table = section.slice(section.indexOf('create table if not exists collectibles ('), section.indexOf('create index if not exists idx_collectibles_franchise'))

    it('has its own section at the end of the one migration', () => {
        expect(sql.indexOf('-- 7. COLLECTIBLES')).toBeGreaterThan(sql.indexOf('-- 6. XP REBUILD AND RECALCULATION'))
        expect(table).not.toBe('')
    })

    it('the table has the contract columns and the same checks as the schema', () => {
        expect(table).toContain('code text primary key')
        expect(table).toContain('franchise_id bigint not null references franchises(id) on delete cascade')
        for (const column of ['set_code text not null', 'names jsonb not null', 'model_url text not null', 'model_node text not null', 'colour text not null', 'placement_area text,', 'placement_slot text,', 'enabled boolean not null default true', 'created_at timestamptz not null default now()', 'updated_at timestamptz not null default now()']) {
            expect(table, column).toContain(column)
        }
        expect(table).toContain("check (code ~ '^[a-z0-9]+(_[a-z0-9]+)*$' and char_length(code) <= 40)")
        expect(table).toContain("btrim(coalesce(names ->> 'en', '')) <> ''")
        expect(table).toContain("check (model_url ~ '^/models/[a-z0-9][a-z0-9/_-]*\\.glb$')")
        expect(table).toContain("check (colour ~ '^#[0-9A-Fa-f]{6}$')")
        expect(table).toContain("check (placement_mode in ('random', 'fixed'))")
        expect(table).toMatch(/placement_mode = 'random' and placement_area is null and placement_slot is null\)\s+or \(placement_mode = 'fixed' and placement_area is not null\)/)
        expect(section).toMatch(/create trigger trg_collectibles_touch_updated_at\s+before update on collectibles\s+for each row execute function fn_touch_updated_at\(\);/)
    })

    it('RLS is on: anyone reads enabled rows, clients never write', () => {
        expect(section).toContain('alter table collectibles enable row level security;')
        const policies = [...section.matchAll(/create policy "([^"]+)" on collectibles ([^;]+);/g)].map(match => [match[1], match[2]])
        expect(policies).toEqual([['collectibles read enabled', 'for select using (enabled)']])
        expect(section).toContain('revoke all on collectibles from anon, authenticated;')
        const grants = [...section.matchAll(/grant ([^;]+) on collectibles to ([^;]+);/g)].map(match => [match[1], match[2]])
        expect(grants).toEqual([['select', 'anon, authenticated']])
        // The last word on client privileges is the select grant.
        expect(section.lastIndexOf('grant select on collectibles to anon, authenticated;')).toBeGreaterThan(section.lastIndexOf('revoke all on collectibles'))
    })

    it('admin writes go through fn_admin_write', () => {
        expect(sql).toMatch(/if p_table not in \([^)]*'collectibles'\) then/)
        expect(read('server/utils/adminCrud.ts')).toMatch(/export type AdminTable = [^\n]*'collectibles'/)
    })

    it('seeds the six stones as DEFAULT_COLLECTIBLES, named in all nine languages', () => {
        const seed = section.slice(section.indexOf('insert into collectibles ('), section.indexOf('on conflict (code) do nothing;'))
        expect(seed).toContain("select v.code, f.id, 'infinity_stones', v.names, '/models/stones/infinity-stones.glb', v.model_node, v.colour, 'random', v.sort_order")
        expect(seed).toContain("join franchises f on f.code = 'mcu'")
        const rows = [...seed.matchAll(/^ {4}\('([a-z_]+)', '(\{.*\})'::jsonb, '([^']+)', '(#[0-9A-F]{6})', (\d+)\),?$/gm)].map(match => ({
            code: match[1]!,
            names: JSON.parse(match[2]!.replaceAll("''", "'")) as Record<string, string>,
            node: match[3]!,
            colour: match[4]!,
            sort_order: Number(match[5]),
        }))
        expect(rows.map(row => row.code)).toEqual(DEFAULT_COLLECTIBLES.map(entry => entry.code))
        // The seeded model ships with the app (the routes only check the path format).
        expect(existsSync(join(ROOT, 'public/models/stones/infinity-stones.glb'))).toBe(true)
        for (const [index, row] of rows.entries()) {
            const expected = DEFAULT_COLLECTIBLES[index]!
            expect(expected).toMatchObject({ franchise: 'mcu', set: 'infinity_stones', placement: { mode: 'random' }, enabled: true, model: { url: '/models/stones/infinity-stones.glb' } })
            expect([row.node, row.colour, row.sort_order], row.code).toEqual([expected.model.node, expected.colour, expected.sort_order])
            expect(Object.keys(row.names).sort(), row.code).toEqual([...COLLECTIBLE_LOCALES].sort())
            expect(row.names).toMatchObject(expected.names)
            for (const locale of COLLECTIBLE_LOCALES) {
                const explore = readJson(`i18n/locales/${locale}/explore.json`) as { extras: { stones: Record<string, { name: string }> } }
                expect(row.names[locale], `${row.code} ${locale}`).toBe(explore.extras.stones[row.code]!.name)
            }
        }
    })

    it('a discovery code is one of the fixed extras or a collectible, checked by a definer trigger', () => {
        // The fixed list of nine codes is gone from the table.
        const discoveries = sql.slice(sql.indexOf('create table if not exists easter_egg_discoveries ('), sql.indexOf('create table if not exists admin_audit_log ('))
        expect(discoveries).not.toContain('space_stone')
        expect(discoveries).toContain("check (code ~ '^[a-z0-9]+(_[a-z0-9]+)*$' and char_length(code) <= 40)")
        expect(section).toContain('alter table easter_egg_discoveries drop constraint if exists easter_egg_discoveries_code_check;')
        expect(section).toMatch(/add constraint easter_egg_discoveries_code_check\s+check \(code ~ '\^\[a-z0-9\]\+\(_\[a-z0-9\]\+\)\*\$' and char_length\(code\) <= 40\);/)

        const fn = section.slice(section.indexOf('create or replace function trg_easter_egg_discoveries_code()'))
        const body = fn.slice(0, fn.indexOf('$$;'))
        expect(body).toMatch(/security definer\s+set search_path = public, pg_temp/)
        expect(body).toContain(`if new.code in (${NON_COLLECTIBLE_EXTRA_CODES.map(code => `'${code}'`).join(', ')}) then`)
        expect(body).toContain('if exists (select 1 from collectibles c where c.code = new.code) then')
        expect(body).toContain("using errcode = '23514'")
        expect(section).toMatch(/create trigger trg_easter_egg_discoveries_code\s+before insert or update of code on easter_egg_discoveries\s+for each row execute function trg_easter_egg_discoveries_code\(\);/)
        expect(section).toContain('revoke execute on function trg_easter_egg_discoveries_code() from public, anon, authenticated;')
        // No foreign key: the_watcher, stan_lee and snap are not collectibles.
        expect(section).not.toMatch(/references collectibles/)
    })

    it('the hand-written database types know the table', () => {
        const types = read('types/supabase.ts')
        const block = types.slice(types.indexOf('      collectibles: {'), types.indexOf('      context_summaries: {'))
        for (const column of COLLECTIBLE_COLUMNS.split(', ')) expect(block, column).toContain(`          ${column}: `)
        expect(block).toContain('foreignKeyName: "collectibles_franchise_id_fkey"')
    })
})

describe('admin copy for collectibles (en and nl)', () => {
    const slots = [...new Set(COLLECTIBLE_AREA_IDS.flatMap(area => [...COLLECTIBLE_AREAS[area].slots]))]

    it.each(['en', 'nl'])('%s labels every area, slot and language', (locale) => {
        const admin = readJson(`i18n/locales/${locale}/admin.json`).admin as {
            nav: Record<string, string>
            collectibles: { areas: Record<string, string>, slots: Record<string, string>, locales: Record<string, string> }
        }
        expect(admin.nav.collectibles).toBeTruthy()
        expect(Object.keys(admin.collectibles.areas).sort()).toEqual([...COLLECTIBLE_AREA_IDS].sort())
        expect(Object.keys(admin.collectibles.slots).sort()).toEqual([...slots].sort())
        expect(Object.keys(admin.collectibles.locales).sort()).toEqual(COLLECTIBLE_LOCALES.filter(code => code !== 'en').sort())
    })

    it('the sidebar links to the page', () => {
        expect(read('app/layouts/admin.vue')).toContain("{ key: 'collectibles', to: '/admin/collectibles', icon: Gem }")
    })
})
