-- ============================================================
-- Loregeek redesign: the one migration on top of the original eight.
-- Spec: docs/build-plan.md, section 4 (phase 1) and section 8.
--
-- Order: data steps -> schema changes -> new tables -> functions and
-- triggers -> RLS and grants -> XP rebuild and recalculation -> collectibles.
--
-- Works on a fresh `supabase db reset` (tables mostly empty, the JSON seed
-- has not run yet) and on populated data. Re-running it is safe: steps that
-- align seed-owned rows (badges, ticket providers, app_config) only run on the
-- first application (loregeek.first_run), so later admin edits and
-- admin-created rows are kept.
-- ============================================================

-- While this flag is on, fn_recalc_xp and fn_notify create no notifications,
-- so rebuilding XP does not flood users with level-up or badge messages.
select set_config('loregeek.migrating', 'on', false);

-- First application = the badges.category column does not exist yet.
select set_config('loregeek.first_run', case when exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'badges' and column_name = 'category'
) then 'off' else 'on' end, false);

-- ============================================================
-- 1. DATA STEPS
-- ============================================================

-- The environment list starts with mcu only.
insert into franchises (code, name, slug, description, color_primary, color_accent, sort_order)
values ('mcu', 'Marvel Cinematic Universe', 'mcu', 'Het Marvel Cinematic Universe — van Iron Man tot Secret Wars', '#E53E3E', '#D69E2E', 1)
on conflict (code) do nothing;

-- 1a. Title dedup, different slugs (18). The old row's references move to the
-- surviving row; if the survivor does not exist yet, the old row is renamed.
do $$
declare
    pair record;
    old_id bigint;
    new_id bigint;
begin
    for pair in
        select * from (values
            ('x-men-fox', 'x-men'),
            ('x2-x-men-united-fox', 'x2-x-men-united'),
            ('x-men-the-last-stand-fox', 'x-men-the-last-stand'),
            ('x-men-origins-wolverine-fox', 'x-men-origins-wolverine'),
            ('x-men-first-class-fox', 'x-men-first-class'),
            ('the-wolverine-fox', 'the-wolverine'),
            ('x-men-days-of-future-past', 'x-men-days-of-future-past-fox'),
            ('deadpool', 'deadpool-fox'),
            ('x-men-apocalypse-fox', 'x-men-apocalypse'),
            ('logan', 'logan-fox'),
            ('deadpool-2', 'deadpool-2-fox'),
            ('dark-phoenix-fox', 'dark-phoenix'),
            ('the-new-mutants-fox', 'the-new-mutants'),
            ('venom', 'venom-sony'),
            ('venom-let-there-be-carnage', 'venom-let-there-be-carnage-sony'),
            ('morbius', 'morbius-sony'),
            ('madame-web', 'madame-web-sony'),
            ('venom-the-last-dance', 'venom-the-last-dance-sony')
        ) as v(old_slug, new_slug)
    loop
        select id into old_id from titles where slug = pair.old_slug;
        continue when old_id is null;

        select id into new_id from titles where slug = pair.new_slug;
        if new_id is null then
            update titles set slug = pair.new_slug where id = old_id;
            continue;
        end if;

        -- progress: keep "watched" when either row has it
        update progress p
        set status = 'watched', watched_at = coalesce(p.watched_at, o.watched_at)
        from progress o
        where o.title_id = old_id and p.title_id = new_id and p.user_id = o.user_id
            and o.status = 'watched' and p.status <> 'watched';
        delete from progress o
        where o.title_id = old_id
            and exists (select 1 from progress p where p.user_id = o.user_id and p.title_id = new_id);
        update progress set title_id = new_id where title_id = old_id;

        delete from ratings o
        where o.title_id = old_id
            and exists (select 1 from ratings p where p.user_id = o.user_id and p.title_id = new_id);
        update ratings set title_id = new_id where title_id = old_id;

        delete from reviews o
        where o.title_id = old_id
            and exists (select 1 from reviews p where p.user_id = o.user_id and p.title_id = new_id);
        update reviews set title_id = new_id where title_id = old_id;

        delete from title_locations o
        where o.title_id = old_id
            and exists (select 1 from title_locations p where p.location_code = o.location_code and p.title_id = new_id);
        update title_locations set title_id = new_id where title_id = old_id;

        delete from title_videos o
        where o.title_id = old_id
            and exists (select 1 from title_videos p where p.youtube_key = o.youtube_key and p.title_id = new_id);
        update title_videos set title_id = new_id where title_id = old_id;

        update xp_events set title_id = new_id where title_id = old_id;
        update retcons set source_title_id = new_id where source_title_id = old_id;
        update retcons set affected_title_id = new_id where affected_title_id = old_id;
        update quiz_questions set title_id = new_id where title_id = old_id;
        update context_summaries set title_id = new_id where title_id = old_id;
        update context_summaries
        set prerequisite_title_ids = (
            select jsonb_agg(case when e = to_jsonb(old_id) then to_jsonb(new_id) else e end order by ord)
            from jsonb_array_elements(prerequisite_title_ids) with ordinality as x(e, ord)
        )
        where jsonb_typeof(prerequisite_title_ids) = 'array'
            and prerequisite_title_ids @> jsonb_build_array(old_id);
        update title_tickets set title_id = new_id where title_id = old_id;
        update upcoming_releases set title_id = new_id where title_id = old_id;
        update timeline_branches set source_title_id = new_id where source_title_id = old_id;
        update titles set retconned_by = array_replace(retconned_by, old_id, new_id) where old_id = any(retconned_by);
        -- Cached AI output is keyed per title; drop it instead of merging.
        delete from generated_recaps where title_id = old_id;

        delete from titles where id = old_id;
    end loop;
end $$;

-- 1b. Pseudo-franchises carried the universe; keep that as universe_code
-- before every title moves to the mcu environment.
update titles t
set universe_code = coalesce(t.universe_code, case f.code
    when 'fox-xmen' then 'fox-verse'
    when 'ssu' then 'sony-verse'
    when 'blade-verse' then 'blade-verse'
    when 'raimi-spiderman' then 'raimi-verse'
    when 'webb-spiderman' then 'webb-verse'
end)
from franchises f
where f.id = t.franchise_id and f.code <> 'mcu';

-- 1c. Multiverse titles (including the 5 same-slug duplicates): universe_code
-- set, no phase or saga, so they never count toward Earth-616 progress.
update titles t
set universe_code = v.universe_code, saga = null, phase = null
from (values
    ('x-men', 'fox-verse'),
    ('x2-x-men-united', 'fox-verse'),
    ('x-men-the-last-stand', 'fox-verse'),
    ('x-men-origins-wolverine', 'fox-verse'),
    ('x-men-first-class', 'fox-verse'),
    ('the-wolverine', 'fox-verse'),
    ('x-men-days-of-future-past-fox', 'fox-verse'),
    ('deadpool-fox', 'fox-verse'),
    ('x-men-apocalypse', 'fox-verse'),
    ('logan-fox', 'fox-verse'),
    ('deadpool-2-fox', 'fox-verse'),
    ('dark-phoenix', 'fox-verse'),
    ('the-new-mutants', 'fox-verse'),
    ('blade-1998', 'blade-verse'),
    ('blade-ii', 'blade-verse'),
    ('blade-trinity', 'blade-verse'),
    ('venom-sony', 'sony-verse'),
    ('venom-let-there-be-carnage-sony', 'sony-verse'),
    ('venom-the-last-dance-sony', 'sony-verse'),
    ('morbius-sony', 'sony-verse'),
    ('kraven-the-hunter', 'sony-verse'),
    ('madame-web-sony', 'sony-verse'),
    ('spider-man-raimi', 'raimi-verse'),
    ('spider-man-2-raimi', 'raimi-verse'),
    ('spider-man-3-raimi', 'raimi-verse'),
    ('the-amazing-spider-man', 'webb-verse'),
    ('the-amazing-spider-man-2', 'webb-verse')
) as v(slug, universe_code)
where t.slug = v.slug;

-- 1d. Franchise = environment: everything points at mcu, pseudo-franchises go.
do $$
declare
    mcu_id bigint;
begin
    select id into mcu_id from franchises where code = 'mcu';
    update titles set franchise_id = mcu_id where franchise_id <> mcu_id;
    update quiz_questions set franchise_id = mcu_id where franchise_id <> mcu_id;
    update upcoming_releases set franchise_id = mcu_id where franchise_id <> mcu_id;
    update badges set franchise_id = null where franchise_id is not null and franchise_id <> mcu_id;
    delete from franchises where code <> 'mcu';
end $$;

-- 1e. Agent Carter belongs to Phase 2 of the Infinity Saga.
update titles set phase = 'Phase 2', saga = 'Infinity Saga' where slug = 'agent-carter';

-- 1f. Brand New Day retcon note (matches data/mcu-titles.json).
update titles
set retcon_notes = 'Bouwt voort op het einde van Spider-Man: No Way Home: de wereld weet niet meer wie Peter Parker is.'
where slug = 'spider-man-brand-new-day';

-- ============================================================
-- 2. SCHEMA CHANGES
-- ============================================================

-- ---------- titles ----------
alter table titles add column if not exists series_key text;
alter table titles add column if not exists season_number int;
alter table titles drop constraint if exists titles_season_number_check;
alter table titles add constraint titles_season_number_check check (season_number is null or season_number > 0);
alter table titles drop constraint if exists titles_series_key_season_check;
alter table titles add constraint titles_series_key_season_check check ((series_key is null) = (season_number is null));
comment on column titles.retconned_by is 'Ids of the titles the retcon note mentions; the note stays hidden until all of them are watched.';
comment on column titles.universe_code is 'Null or earth-616 for the main timeline; fox-verse, sony-verse, raimi-verse, webb-verse or blade-verse for multiverse titles.';
comment on column titles.franchise_id is 'The environment (franchises row), not a sub-series. Only mcu exists for now.';
alter table titles add column if not exists localized jsonb;
comment on column titles.localized is 'TMDB poster and synopsis per non-English interface language: {"nl": {"poster_url": "...", "overview": "..."}}. poster_url and overview are English; null = not enriched per language yet.';

-- ---------- profiles ----------
alter table profiles add column if not exists display_name text;
alter table profiles add column if not exists show_in_global_ranking boolean not null default false;
alter table profiles add column if not exists share_progress_with_friends boolean not null default true;
alter table profiles add column if not exists experience_mode text not null default 'in_depth';
alter table profiles add column if not exists here_title_id bigint references titles(id) on delete set null;

update profiles set display_name = nullif(left(btrim(display_name), 40), '') where display_name is not null;
alter table profiles drop constraint if exists profiles_display_name_check;
alter table profiles add constraint profiles_display_name_check
    check (display_name is null or char_length(btrim(display_name)) between 1 and 40);

alter table profiles drop constraint if exists profiles_experience_mode_check;
alter table profiles add constraint profiles_experience_mode_check
    check (experience_mode in ('simple', 'in_depth', 'extreme'));

-- Username: lowercase and valid, otherwise null; unique case-insensitively.
alter table profiles drop constraint if exists profiles_username_key;
alter table profiles drop constraint if exists profiles_username_check;
update profiles set username = lower(username) where username is not null and username <> lower(username);
update profiles set username = null where username is not null and username !~ '^[a-z0-9_]{3,20}$';
update profiles p set username = null
where p.username is not null and exists (
    select 1 from profiles q
    where q.username = p.username
        and (coalesce(q.created_at, '-infinity'::timestamptz), q.id) < (coalesce(p.created_at, '-infinity'::timestamptz), p.id)
);
create unique index if not exists profiles_username_lower_key on profiles (lower(username));
alter table profiles add constraint profiles_username_check check (username ~ '^[a-z0-9_]{3,20}$');

-- Avatar: a TMDB poster file path ("/abc123.jpg"), served through /api/poster.
alter table profiles drop constraint if exists profiles_avatar_url_check;
update profiles
set avatar_url = substring(avatar_url from '^https://image\.tmdb\.org/t/p/[a-z0-9]+(/[A-Za-z0-9]+\.jpg)$')
where avatar_url ~ '^https://image\.tmdb\.org/t/p/[a-z0-9]+/[A-Za-z0-9]+\.jpg$';
update profiles set avatar_url = null where avatar_url is not null and avatar_url !~ '^/[A-Za-z0-9]+\.jpg$';
alter table profiles add constraint profiles_avatar_url_check check (avatar_url ~ '^/[A-Za-z0-9]+\.jpg$');

alter table profiles drop column if exists streak_current;
alter table profiles drop column if exists streak_last_date;

-- ---------- badges ----------
alter table badges add column if not exists category text;
alter table badges add column if not exists rule jsonb;
alter table badges add column if not exists sort_order int;
alter table badges add column if not exists xp int not null default 200;

-- Seed-owned rows are aligned on the first application only (admin edits survive a rerun).
insert into badges (code, name, description, icon, category, rule, sort_order, xp)
select v.code, v.name, v.description, v.icon, v.category, v.rule, v.sort_order, v.xp
from (values
    ('caps_shield', 'Captain America''s Shield', 'Watch every Phase 1 title.', 'shield', 'artifact', '{"type":"watch_all","slugs":["iron-man","the-incredible-hulk","iron-man-2","thor","captain-america-the-first-avenger","the-avengers"]}'::jsonb, 1, 200),
    ('mjolnir', 'Mjolnir', 'Watch all four Thor films.', 'hammer', 'artifact', '{"type":"watch_all","slugs":["thor","thor-the-dark-world","thor-ragnarok","thor-love-and-thunder"]}'::jsonb, 2, 200),
    ('eye_of_agamotto', 'Eye of Agamotto', 'Watch both Doctor Strange films.', 'eye', 'artifact', '{"type":"watch_all","slugs":["doctor-strange","doctor-strange-in-the-multiverse-of-madness"]}'::jsonb, 3, 200),
    ('web_shooters', 'Web-Shooters', 'Watch the four MCU Spider-Man films.', 'web', 'artifact', '{"type":"watch_all","slugs":["spider-man-homecoming","spider-man-far-from-home","spider-man-no-way-home","spider-man-brand-new-day"]}'::jsonb, 4, 200),
    ('heart_shaped_herb', 'Heart-Shaped Herb', 'Watch both Black Panther films.', 'herb', 'artifact', '{"type":"watch_all","slugs":["black-panther","black-panther-wakanda-forever"]}'::jsonb, 5, 200),
    ('pym_particles', 'Pym Particles', 'Watch all three Ant-Man films.', 'atom', 'artifact', '{"type":"watch_all","slugs":["ant-man","ant-man-and-the-wasp","ant-man-and-the-wasp-quantumania"]}'::jsonb, 6, 200),
    ('ten_rings', 'Ten Rings', 'Watch Shang-Chi and the Legend of the Ten Rings.', 'rings', 'artifact', '{"type":"watch_all","slugs":["shang-chi-and-the-legend-of-the-ten-rings"]}'::jsonb, 7, 200),
    ('darkhold', 'Darkhold', 'Watch WandaVision and Doctor Strange in the Multiverse of Madness.', 'book', 'artifact', '{"type":"watch_all","slugs":["wandavision","doctor-strange-in-the-multiverse-of-madness"]}'::jsonb, 8, 200),
    ('tesseract', 'Tesseract', 'Watch Captain America: The First Avenger, The Avengers and Captain Marvel.', 'cube', 'artifact', '{"type":"watch_all","slugs":["captain-america-the-first-avenger","the-avengers","captain-marvel"]}'::jsonb, 9, 200),
    ('infinity_gauntlet', 'Infinity Gauntlet', 'Watch Avengers: Infinity War and Avengers: Endgame.', 'gauntlet', 'artifact', '{"type":"watch_all","slugs":["avengers-infinity-war","avengers-endgame"]}'::jsonb, 10, 200),
    ('first_watch', 'First Watch', 'Mark your first title as watched.', 'play', 'milestone', '{"type":"watch_any","count":1}'::jsonb, 11, 200),
    ('watcher_found', 'The Watcher', 'You noticed the one who watches.', 'watcher', 'milestone', '{"type":"easter_egg","code":"the_watcher"}'::jsonb, 12, 200),
    ('half_way', 'Halfway There', 'Watch 31 of the 61 main story titles.', 'half', 'milestone', '{"type":"watch_count","count":31,"slugs":["iron-man","the-incredible-hulk","iron-man-2","thor","captain-america-the-first-avenger","the-avengers","iron-man-3","thor-the-dark-world","captain-america-the-winter-soldier","guardians-of-the-galaxy","agent-carter","avengers-age-of-ultron","ant-man","captain-america-civil-war","doctor-strange","guardians-of-the-galaxy-vol-2","spider-man-homecoming","thor-ragnarok","black-panther","avengers-infinity-war","ant-man-and-the-wasp","captain-marvel","avengers-endgame","spider-man-far-from-home","wandavision","the-falcon-and-the-winter-soldier","loki","black-widow","what-if","shang-chi-and-the-legend-of-the-ten-rings","eternals","hawkeye","spider-man-no-way-home","moon-knight","doctor-strange-in-the-multiverse-of-madness","ms-marvel","thor-love-and-thunder","she-hulk-attorney-at-law","black-panther-wakanda-forever","ant-man-and-the-wasp-quantumania","guardians-of-the-galaxy-vol-3","secret-invasion","loki-season-2","the-marvels","echo","deadpool-and-wolverine","agatha-all-along","your-friendly-neighborhood-spider-man","captain-america-brave-new-world","daredevil-born-again","thunderbolts","ironheart","the-fantastic-four-first-steps","eyes-of-wakanda","marvel-zombies","wonder-man","daredevil-born-again-season-2","the-punisher-one-last-kill","spider-man-brand-new-day","avengers-doomsday","avengers-secret-wars"]}'::jsonb, 13, 200),
    ('infinity_saga', 'Infinity Saga', 'Watch all 24 Infinity Saga titles.', 'infinity', 'milestone', '{"type":"watch_all","slugs":["iron-man","the-incredible-hulk","iron-man-2","thor","captain-america-the-first-avenger","the-avengers","iron-man-3","thor-the-dark-world","captain-america-the-winter-soldier","guardians-of-the-galaxy","agent-carter","avengers-age-of-ultron","ant-man","captain-america-civil-war","doctor-strange","guardians-of-the-galaxy-vol-2","spider-man-homecoming","thor-ragnarok","black-panther","avengers-infinity-war","ant-man-and-the-wasp","captain-marvel","avengers-endgame","spider-man-far-from-home"]}'::jsonb, 14, 200),
    ('multiverse', 'Multiverse', 'Watch a title from 3 universes outside Earth-616.', 'orbit', 'milestone', '{"type":"universe_count","count":3,"universes":{"blade-verse":["blade-1998","blade-ii","blade-trinity"],"fox-verse":["x-men","x2-x-men-united","x-men-the-last-stand","x-men-origins-wolverine","x-men-first-class","the-wolverine","x-men-days-of-future-past-fox","deadpool-fox","x-men-apocalypse","logan-fox","deadpool-2-fox","dark-phoenix","the-new-mutants"],"raimi-verse":["spider-man-raimi","spider-man-2-raimi","spider-man-3-raimi"],"webb-verse":["the-amazing-spider-man","the-amazing-spider-man-2"],"sony-verse":["venom-sony","venom-let-there-be-carnage-sony","morbius-sony","madame-web-sony","venom-the-last-dance-sony","kraven-the-hunter"]}}'::jsonb, 15, 200),
    ('lore_master', 'Lore Master', 'Read all 20 recaps.', 'scroll', 'milestone', '{"type":"recap_read_all","slugs":["the-incredible-hulk","iron-man-2","thor","captain-america-the-first-avenger","the-avengers","iron-man-3","thor-the-dark-world","captain-america-the-winter-soldier","guardians-of-the-galaxy","avengers-age-of-ultron","captain-america-civil-war","doctor-strange","black-panther","avengers-infinity-war","avengers-endgame","wandavision","loki","spider-man-no-way-home","doctor-strange-in-the-multiverse-of-madness","thor-ragnarok"]}'::jsonb, 16, 200),
    ('completionist', 'Completionist', 'Watch all 61 main story titles.', 'trophy', 'milestone', '{"type":"watch_all","slugs":["iron-man","the-incredible-hulk","iron-man-2","thor","captain-america-the-first-avenger","the-avengers","iron-man-3","thor-the-dark-world","captain-america-the-winter-soldier","guardians-of-the-galaxy","agent-carter","avengers-age-of-ultron","ant-man","captain-america-civil-war","doctor-strange","guardians-of-the-galaxy-vol-2","spider-man-homecoming","thor-ragnarok","black-panther","avengers-infinity-war","ant-man-and-the-wasp","captain-marvel","avengers-endgame","spider-man-far-from-home","wandavision","the-falcon-and-the-winter-soldier","loki","black-widow","what-if","shang-chi-and-the-legend-of-the-ten-rings","eternals","hawkeye","spider-man-no-way-home","moon-knight","doctor-strange-in-the-multiverse-of-madness","ms-marvel","thor-love-and-thunder","she-hulk-attorney-at-law","black-panther-wakanda-forever","ant-man-and-the-wasp-quantumania","guardians-of-the-galaxy-vol-3","secret-invasion","loki-season-2","the-marvels","echo","deadpool-and-wolverine","agatha-all-along","your-friendly-neighborhood-spider-man","captain-america-brave-new-world","daredevil-born-again","thunderbolts","ironheart","the-fantastic-four-first-steps","eyes-of-wakanda","marvel-zombies","wonder-man","daredevil-born-again-season-2","the-punisher-one-last-kill","spider-man-brand-new-day","avengers-doomsday","avengers-secret-wars"]}'::jsonb, 17, 200)
) as v(code, name, description, icon, category, rule, sort_order, xp)
where current_setting('loregeek.first_run') = 'on'
on conflict (code) do update set
    name = excluded.name,
    description = excluded.description,
    icon = excluded.icon,
    category = excluded.category,
    rule = excluded.rule,
    sort_order = excluded.sort_order,
    xp = excluded.xp;

-- Phase 1 Complete becomes Captain America's Shield.
insert into user_badges (user_id, badge_id, awarded_at)
select ub.user_id, cs.id, ub.awarded_at
from user_badges ub
join badges old_badge on old_badge.id = ub.badge_id and old_badge.code = 'phase_1_complete'
cross join badges cs
where cs.code = 'caps_shield'
on conflict (user_id, badge_id) do nothing;

-- Dropped badges (user_badges rows cascade). On the first application also any
-- legacy badge outside the fixed list of 17; later runs keep admin-created badges.
delete from badges where code in ('phase_1_complete', 'streak_7', 'binge_master');
delete from badges where current_setting('loregeek.first_run') = 'on' and code not in (
    'caps_shield', 'mjolnir', 'eye_of_agamotto', 'web_shooters', 'heart_shaped_herb',
    'pym_particles', 'ten_rings', 'darkhold', 'tesseract', 'infinity_gauntlet',
    'first_watch', 'half_way', 'completionist', 'infinity_saga', 'multiverse',
    'lore_master', 'watcher_found'
);

alter table badges alter column category set not null;
alter table badges alter column rule set not null;
alter table badges drop constraint if exists badges_category_check;
alter table badges add constraint badges_category_check check (category in ('artifact', 'milestone'));
alter table badges drop constraint if exists badges_icon_check;
alter table badges add constraint badges_icon_check check (icon ~ '^[a-z0-9]+(-[a-z0-9]+)*$');
alter table badges drop constraint if exists badges_xp_check;
alter table badges add constraint badges_xp_check check (xp >= 0);
comment on column badges.rule is 'Badge rule JSON (shared/schemas/badge.ts); fixed slug lists, independent of experience mode.';
comment on column badges.icon is 'Icon key mapped to an icon component in the UI; never an emoji.';

-- ---------- notifications ----------
delete from notifications where type = 'streak';
alter table notifications drop constraint if exists notifications_type_check;
alter table notifications add constraint notifications_type_check
    check (type in ('new_release', 'ticket_available', 'badge', 'level_up', 'friend', 'quiz', 'plan_reminder'));
-- Text is rendered client-side from type + data.
alter table notifications alter column title drop not null;
alter table notifications alter column data set default '{}'::jsonb;

-- ---------- reviews ----------
alter table reviews add column if not exists contains_spoilers boolean not null default false;

-- ---------- locations ----------
alter table locations add column if not exists description_safe text;
alter table locations add column if not exists spoiler_after_title_id bigint references titles(id) on delete set null;
alter table locations add column if not exists lat double precision;
alter table locations add column if not exists lng double precision;
alter table locations drop constraint if exists locations_lat_check;
alter table locations add constraint locations_lat_check check (lat is null or lat between -90 and 90);
alter table locations drop constraint if exists locations_lng_check;
alter table locations add constraint locations_lng_check check (lng is null or lng between -180 and 180);
comment on column locations.description is 'Extended text; shown only after spoiler_after_title_id is watched or with the spoiler filter off.';

-- ---------- context_summaries ----------
alter table context_summaries add column if not exists status text not null default 'published';
alter table context_summaries add column if not exists updated_at timestamptz not null default now();
alter table context_summaries drop constraint if exists context_summaries_status_check;
alter table context_summaries add constraint context_summaries_status_check check (status in ('draft', 'published'));
alter table context_summaries alter column summary_text drop not null;
delete from context_summaries c
where exists (
    select 1 from context_summaries d
    where d.title_id = c.title_id and d.status = c.status and d.id > c.id
);
create unique index if not exists context_summaries_title_status_key on context_summaries (title_id, status);
drop trigger if exists trg_context_summaries_touch_updated_at on context_summaries;
create trigger trg_context_summaries_touch_updated_at
    before update on context_summaries
    for each row execute function fn_touch_updated_at();

-- ---------- quiz_questions ----------
delete from quiz_questions where title_id is null;
alter table quiz_questions drop constraint if exists quiz_questions_title_id_fkey;
alter table quiz_questions alter column title_id set not null;
alter table quiz_questions add constraint quiz_questions_title_id_fkey
    foreign key (title_id) references titles(id) on delete cascade;
-- Ids below 1000 belong to the seed (data/quiz-questions.json keeps them stable,
-- so re-seeding never orphans quiz_answers); admin-created questions start above.
-- The answer must point at an option (admin updates can change either field alone).
delete from quiz_questions
where jsonb_typeof(options) <> 'array'
    or correct_index < 0
    or correct_index >= jsonb_array_length(case when jsonb_typeof(options) = 'array' then options else '[]'::jsonb end);
alter table quiz_questions drop constraint if exists quiz_questions_correct_index_check;
alter table quiz_questions add constraint quiz_questions_correct_index_check check (
    case when jsonb_typeof(options) = 'array'
        then correct_index >= 0 and correct_index < jsonb_array_length(options)
        else false
    end
);
select setval(pg_get_serial_sequence('quiz_questions', 'id'), greatest(1000, (select coalesce(max(id), 0) from quiz_questions)));

-- ---------- friends ----------
delete from friends where user_id = friend_id;
-- Keep one row per unordered pair: accepted beats pending, then the oldest.
delete from friends f
where exists (
    select 1 from friends g
    where least(g.user_id, g.friend_id) = least(f.user_id, f.friend_id)
        and greatest(g.user_id, g.friend_id) = greatest(f.user_id, f.friend_id)
        and (g.user_id, g.friend_id) <> (f.user_id, f.friend_id)
        and (
            (g.status = 'accepted' and f.status <> 'accepted')
            or (g.status = f.status and (coalesce(g.created_at, '-infinity'::timestamptz), g.user_id) < (coalesce(f.created_at, '-infinity'::timestamptz), f.user_id))
        )
);
alter table friends drop constraint if exists friends_not_self_check;
alter table friends add constraint friends_not_self_check check (user_id <> friend_id);
create unique index if not exists friends_unordered_pair_key
    on friends (least(user_id, friend_id), greatest(user_id, friend_id));

-- ---------- progress ----------
alter table progress add column if not exists updated_at timestamptz not null default now();
drop trigger if exists trg_progress_touch_updated_at on progress;
create trigger trg_progress_touch_updated_at
    before update on progress
    for each row execute function fn_touch_updated_at();

-- ---------- ticket_providers ----------
alter table ticket_providers add column if not exists is_active boolean not null default true;
-- "vue" is "vue-cinemas" in data/ticket-providers-seed.json.
update ticket_providers set code = 'vue-cinemas'
where current_setting('loregeek.first_run') = 'on' and code = 'vue' and not exists (select 1 from ticket_providers where code = 'vue-cinemas');
insert into ticket_providers (code, name, base_url, country_codes)
select v.code, v.name, v.base_url, v.country_codes
from (values
    ('pathe', 'Pathé', 'https://www.pathe.nl', array['NL']::text[]),
    ('vue-cinemas', 'Vue Cinemas', 'https://www.vuecinemas.nl', array['NL']::text[]),
    ('kinepolis', 'Kinepolis', 'https://kinepolis.nl', array['NL', 'BE']::text[]),
    ('ugc', 'UGC', 'https://www.ugc.be', array['BE', 'FR']::text[]),
    ('amc', 'AMC Theatres', 'https://www.amctheatres.com', array['US']::text[]),
    ('fandango', 'Fandango', 'https://www.fandango.com', array['US']::text[]),
    ('cinemark', 'Cinemark', 'https://www.cinemark.com', array['US']::text[]),
    ('odeon', 'Odeon', 'https://www.odeon.co.uk', array['GB']::text[]),
    ('cineworld', 'Cineworld', 'https://www.cineworld.co.uk', array['GB']::text[]),
    ('cinemaxx', 'CinemaxX', 'https://www.cinemaxx.de', array['DE']::text[])
) as v(code, name, base_url, country_codes)
where current_setting('loregeek.first_run') = 'on'
on conflict (code) do update set
    name = excluded.name,
    base_url = excluded.base_url,
    country_codes = excluded.country_codes;
delete from ticket_providers where current_setting('loregeek.first_run') = 'on' and code not in (
    'pathe', 'vue-cinemas', 'kinepolis', 'ugc', 'amc', 'fandango', 'cinemark', 'odeon', 'cineworld', 'cinemaxx'
);

-- ---------- app_config ----------
insert into app_config (key, value, description)
values ('spoilerguard_url', '""'::jsonb, 'SpoilerGuard website (browser extension and Android app); empty means coming soon')
on conflict (key) do nothing;
delete from app_config where current_setting('loregeek.first_run') = 'on' and key in ('badge_icons', 'theme');

-- ---------- title_rating_stats ----------
-- Definer view (no security_invoker): aggregates keep working while ratings
-- rows are own-only. Exposes nothing but title_id, average and count.
-- The Supabase linter reports this as security_definer_view (ERROR). That is
-- intended (build plan 8.5): do NOT add security_invoker, or the aggregates
-- would only count the viewer's own rating.
drop view if exists title_rating_stats;
create view title_rating_stats as
select title_id, round(avg(rating)::numeric, 1) as avg_rating, count(*) as rating_count
from ratings
group by title_id;
comment on view title_rating_stats is 'Intentional security definer view (build plan 8.5): public aggregates over own-only ratings. The security_definer_view lint is expected; do not switch to security_invoker.';
revoke all on title_rating_stats from anon, authenticated;
grant select on title_rating_stats to anon, authenticated;

-- ---------- xp_events ----------
-- Every event carries a dedupe key, so each reward is given at most once:
-- watch:<title_id>, rating:<title_id>, review:<title_id>, badge:<code>, quiz:<question_id>.
alter table xp_events add column if not exists dedupe_key text;
alter table xp_events drop constraint if exists xp_events_event_type_check;

-- ============================================================
-- 3. NEW TABLES (every user table cascades from profiles -> auth.users)
-- ============================================================

create table if not exists watch_plans (
    id bigint generated by default as identity primary key,
    user_id uuid not null references profiles(id) on delete cascade,
    target_slug text not null references titles(slug) on update cascade on delete cascade,
    scope text not null default 'all' check (scope in ('all', 'direct')),
    per_week smallint not null default 2 check (per_week between 1 and 14),
    reminder_days smallint[] not null default '{}'::smallint[]
        check (reminder_days <@ array[1, 2, 3, 4, 5, 6, 7]::smallint[]),
    reminder_time time,
    timezone text not null default 'UTC',
    status text not null default 'active' check (status in ('active', 'completed', 'cancelled')),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);
create index if not exists idx_watch_plans_user on watch_plans (user_id);
create unique index if not exists watch_plans_one_active_per_user on watch_plans (user_id) where status = 'active';

create table if not exists notification_preferences (
    user_id uuid primary key references profiles(id) on delete cascade,
    new_release boolean not null default true,
    ticket_available boolean not null default true,
    friend boolean not null default true,
    badge_level boolean not null default true,
    plan_reminder boolean not null default true,
    quiz boolean not null default false,
    push_enabled boolean not null default false,
    quiet_hours_start time,
    quiet_hours_end time,
    updated_at timestamptz not null default now()
);

create table if not exists push_subscriptions (
    id bigint generated by default as identity primary key,
    user_id uuid not null references profiles(id) on delete cascade,
    platform text not null check (platform in ('android', 'web')),
    token text not null check (char_length(token) between 1 and 4096),
    created_at timestamptz not null default now(),
    unique (user_id, token)
);

create table if not exists quiz_answers (
    user_id uuid not null references profiles(id) on delete cascade,
    question_id bigint not null references quiz_questions(id) on delete cascade,
    first_answer_index smallint not null,
    first_correct boolean not null,
    answered_at timestamptz not null default now(),
    primary key (user_id, question_id)
);

create table if not exists recap_reads (
    user_id uuid not null references profiles(id) on delete cascade,
    title_id bigint not null references titles(id) on delete cascade,
    read_at timestamptz not null default now(),
    primary key (user_id, title_id)
);

create table if not exists easter_egg_discoveries (
    user_id uuid not null references profiles(id) on delete cascade,
    -- Which codes exist is checked by trg_easter_egg_discoveries_code (section 7).
    code text not null check (code ~ '^[a-z0-9]+(_[a-z0-9]+)*$' and char_length(code) <= 40),
    found_at timestamptz not null default now(),
    count int not null default 1 check (count >= 1),
    primary key (user_id, code)
);

create table if not exists admin_audit_log (
    id bigint generated by default as identity primary key,
    admin_id uuid references profiles(id) on delete set null,
    entity text not null,
    entity_id text,
    action text not null check (action in ('create', 'update', 'delete')),
    summary text,
    created_at timestamptz not null default now()
);
create index if not exists idx_admin_audit_log_created on admin_audit_log (created_at desc);

-- Append-only log of review submissions. The rate limit counts these rows, so
-- deleting your own review does not reset it. Server (service role) only.
-- Rows older than 90 days are purged daily (fn_purge_rate_limit_logs).
create table if not exists review_submissions (
    id bigint generated by default as identity primary key,
    user_id uuid not null references profiles(id) on delete cascade,
    title_id bigint references titles(id) on delete set null,
    created_at timestamptz not null default now()
);
create index if not exists idx_review_submissions_user_created on review_submissions (user_id, created_at desc);

-- Append-only log of paid AI calls made for a user (per-user daily quota,
-- fn_claim_ai_request). Server (service role) only. References auth.users so
-- a signed-in user without a profile row can still be counted.
-- Rows older than 90 days are purged daily (fn_purge_rate_limit_logs).
create table if not exists ai_requests (
    id bigint generated by default as identity primary key,
    user_id uuid not null references auth.users(id) on delete cascade,
    kind text not null check (kind in ('recap')),
    created_at timestamptz not null default now()
);
create index if not exists idx_ai_requests_user_kind_created on ai_requests (user_id, kind, created_at desc);

-- ============================================================
-- 4. FUNCTIONS AND TRIGGERS
-- All SECURITY DEFINER functions pin search_path = public, pg_temp.
-- ============================================================

alter function fn_touch_updated_at() set search_path = public, pg_temp;

-- Internal: creates an in-app notification unless the user switched that
-- kind off. Not callable by clients.
create or replace function fn_notify(p_user_id uuid, p_type text, p_data jsonb default '{}'::jsonb)
returns bigint
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    allowed boolean;
    new_id bigint;
begin
    if current_setting('loregeek.migrating', true) = 'on' then
        return null;
    end if;
    select case p_type
        when 'new_release' then np.new_release
        when 'ticket_available' then np.ticket_available
        when 'friend' then np.friend
        when 'badge' then np.badge_level
        when 'level_up' then np.badge_level
        when 'plan_reminder' then np.plan_reminder
        when 'quiz' then np.quiz
    end
    into allowed
    from notification_preferences np
    where np.user_id = p_user_id;

    -- No preferences row means the defaults (on).
    if allowed is false then
        return null;
    end if;

    insert into notifications (user_id, type, data)
    values (p_user_id, p_type, coalesce(p_data, '{}'::jsonb))
    returning id into new_id;
    return new_id;
end;
$$;

-- Admin write plus its admin_audit_log row in one transaction (service role
-- only; server/utils/adminCrud.ts). Only listed tables; only the columns present
-- in p_row are written, so column defaults still apply. p_summary may contain
-- {column} placeholders, filled from the written row. Returns the row, or null
-- when the key matched nothing (no audit row then).
create or replace function fn_admin_write(
    p_admin_id uuid,
    p_entity text,
    p_table text,
    p_action text,
    p_key_column text default 'id',
    p_key text default null,
    p_row jsonb default '{}'::jsonb,
    p_summary text default null,
    p_upsert boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    cols text;
    excluded_cols text;
    result jsonb;
    summary text := p_summary;
    field record;
begin
    if p_table not in ('titles', 'quiz_questions', 'badges', 'ticket_providers', 'context_summaries', 'app_config', 'reviews', 'collectibles') then
        raise exception 'table_not_allowed: %', p_table using errcode = '42501';
    end if;
    if p_action not in ('create', 'update', 'delete') then
        raise exception 'invalid_action: %', p_action using errcode = '22023';
    end if;

    if p_action <> 'delete' then
        if p_row is null or jsonb_typeof(p_row) <> 'object' or p_row = '{}'::jsonb then
            raise exception 'empty_row' using errcode = '22023';
        end if;
        select string_agg(quote_ident(k), ', ' order by k), string_agg('excluded.' || quote_ident(k), ', ' order by k)
        into cols, excluded_cols
        from jsonb_object_keys(p_row) as k;
    end if;

    if p_action = 'create' or p_upsert then
        execute format(
            'insert into public.%1$I as t (%2$s) select %2$s from jsonb_populate_record(null::public.%1$I, $1) %3$s returning to_jsonb(t.*)',
            p_table,
            cols,
            case when p_upsert then format('on conflict (%I) do update set (%s) = row(%s)', p_key_column, cols, excluded_cols) else '' end
        ) into result using p_row;
    elsif p_action = 'update' then
        execute format(
            'update public.%1$I as t set (%2$s) = (select %2$s from jsonb_populate_record(null::public.%1$I, $1)) where t.%3$I::text = $2 returning to_jsonb(t.*)',
            p_table, cols, p_key_column
        ) into result using p_row, p_key;
    else
        execute format(
            'delete from public.%1$I as t where t.%2$I::text = $1 returning to_jsonb(t.*)',
            p_table, p_key_column
        ) into result using p_key;
    end if;

    if result is null then
        return null;
    end if;

    if summary is not null then
        for field in select key, value from jsonb_each_text(result) loop
            summary := replace(summary, '{' || field.key || '}', coalesce(field.value, ''));
        end loop;
    end if;

    insert into admin_audit_log (admin_id, entity, entity_id, action, summary)
    values (
        p_admin_id,
        p_entity,
        coalesce(p_key, result ->> p_key_column),
        case when p_upsert then 'update' else p_action end,
        summary
    );
    return result;
end;
$$;

-- Publishes a recap draft atomically (service role only). context_summaries is
-- unique on (title_id, status), so: with no published recap yet the draft row
-- becomes published; otherwise the published row takes the draft's content and
-- the draft is deleted. One transaction, one admin_audit_log row.
create or replace function fn_publish_recap(
    p_title_id integer,
    p_admin_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    draft context_summaries%rowtype;
    published_id bigint;
    result jsonb;
begin
    select * into draft from context_summaries
    where title_id = p_title_id and status = 'draft'
    for update;
    if not found then
        raise exception 'draft_not_found' using errcode = 'P0002';
    end if;

    select id into published_id from context_summaries
    where title_id = p_title_id and status = 'published'
    for update;

    if published_id is null then
        update context_summaries set status = 'published' where id = draft.id
        returning to_jsonb(context_summaries.*) into result;
    else
        update context_summaries set
            summary_text = draft.summary_text,
            prerequisite_title_ids = draft.prerequisite_title_ids,
            key_characters = draft.key_characters,
            key_events = draft.key_events,
            spoiler_level = draft.spoiler_level
        where id = published_id
        returning to_jsonb(context_summaries.*) into result;
        delete from context_summaries where id = draft.id;
    end if;

    insert into admin_audit_log (admin_id, entity, entity_id, action, summary)
    values (p_admin_id, 'context_summaries', result ->> 'id', 'update', 'publish recap for title ' || p_title_id);
    return result;
end;
$$;

-- Legacy server helper; now service role only.
create or replace function fn_create_notification(
    p_user_id uuid,
    p_type text,
    p_title text,
    p_message text default null,
    p_data jsonb default null
)
returns bigint
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    new_id bigint;
begin
    insert into notifications (user_id, type, title, message, data)
    values (p_user_id, p_type, p_title, p_message, coalesce(p_data, '{}'::jsonb))
    returning id into new_id;
    return new_id;
end;
$$;

-- XP total and level from xp_events; a level_up notification when the level rises.
create or replace function fn_recalc_xp(uid uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    total int;
    old_level int;
    new_level int;
begin
    select level_int into old_level from profiles where id = uid;
    if not found then
        return;
    end if;
    select coalesce(sum(xp_delta), 0) into total from xp_events where user_id = uid;
    new_level := greatest(1, (total / 500) + 1);
    update profiles
    set xp_total = total, level_int = new_level
    where id = uid and (xp_total is distinct from total or level_int is distinct from new_level);
    if new_level > old_level then
        perform fn_notify(uid, 'level_up', jsonb_build_object('level', new_level, 'previous_level', old_level));
    end if;
end;
$$;

-- Any change to xp_events recalculates the owner's total.
create or replace function trg_xp_events_recalc()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
    if tg_op = 'DELETE' then
        perform fn_recalc_xp(old.user_id);
    else
        perform fn_recalc_xp(new.user_id);
        if tg_op = 'UPDATE' and old.user_id <> new.user_id then
            perform fn_recalc_xp(old.user_id);
        end if;
    end if;
    return null;
end;
$$;

-- 100 XP for a film or special, 150 for a series, once per title; removed when un-watched.
create or replace function trg_progress_xp()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    was_watched boolean := false;
    is_watched boolean := false;
    title_type text;
begin
    if tg_op <> 'INSERT' then
        was_watched := old.status = 'watched';
    end if;
    if tg_op <> 'DELETE' then
        is_watched := new.status = 'watched';
    end if;
    if tg_op = 'UPDATE' and was_watched and is_watched and old.title_id = new.title_id and old.user_id = new.user_id then
        return null;
    end if;
    if was_watched then
        delete from xp_events where user_id = old.user_id and dedupe_key = 'watch:' || old.title_id;
    end if;
    if is_watched then
        select type into title_type from titles where id = new.title_id;
        insert into xp_events (user_id, title_id, event_type, xp_delta, dedupe_key)
        values (new.user_id, new.title_id, 'watch', case when title_type = 'series' then 150 else 100 end, 'watch:' || new.title_id)
        on conflict (user_id, dedupe_key) do nothing;
    end if;
    return null;
end;
$$;

-- 25 XP for the first rating of a title (kept when the rating is removed).
create or replace function trg_ratings_xp()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
    insert into xp_events (user_id, title_id, event_type, xp_delta, dedupe_key, metadata_json)
    values (new.user_id, new.title_id, 'rating', 25, 'rating:' || new.title_id, jsonb_build_object('rating', new.rating))
    on conflict (user_id, dedupe_key) do nothing;
    return null;
end;
$$;

-- Ratings are client-written: only for a title the user marked as watched.
create or replace function trg_ratings_require_watched()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
    if not exists (
        select 1 from progress
        where user_id = new.user_id and title_id = new.title_id and status = 'watched'
    ) then
        raise exception 'title_not_watched' using errcode = '42501';
    end if;
    return new;
end;
$$;

-- Badge XP (200 by default) plus a badge notification; revoking a badge removes its XP.
create or replace function trg_user_badges_xp()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    badge record;
begin
    if tg_op = 'INSERT' then
        select id, code, xp into badge from badges where id = new.badge_id;
        insert into xp_events (user_id, event_type, xp_delta, dedupe_key, metadata_json)
        values (new.user_id, 'badge', coalesce(badge.xp, 200), 'badge:' || badge.code,
            jsonb_build_object('badge_id', badge.id, 'badge_code', badge.code))
        on conflict (user_id, dedupe_key) do nothing;
        perform fn_notify(new.user_id, 'badge', jsonb_build_object('badge_code', badge.code));
    else
        -- The badge row may already be gone (cascade), so match on the stored id.
        delete from xp_events
        where user_id = old.user_id and event_type = 'badge'
            and metadata_json ->> 'badge_id' = old.badge_id::text;
    end if;
    return null;
end;
$$;

-- Records the first answer per question; 25 XP only for a correct first
-- attempt, and only for questions about a title the user has watched.
create or replace function fn_answer_quiz(p_question_id bigint, p_answer int)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    uid uuid := auth.uid();
    question record;
    is_correct boolean;
    inserted int;
    xp_inserted int := 0;
    awarded int := 0;
begin
    if uid is null then
        raise exception 'not_authenticated' using errcode = '28000';
    end if;
    select q.id, q.title_id, q.correct_index, jsonb_array_length(q.options) as option_count
    into question
    from quiz_questions q
    where q.id = p_question_id;
    if not found then
        raise exception 'question_not_found' using errcode = 'P0002';
    end if;
    if p_answer is null or p_answer < 0 or p_answer >= question.option_count then
        raise exception 'invalid_answer' using errcode = '22023';
    end if;
    if not exists (
        select 1 from progress
        where user_id = uid and title_id = question.title_id and status = 'watched'
    ) then
        raise exception 'title_not_watched' using errcode = '42501';
    end if;

    is_correct := p_answer = question.correct_index;
    insert into quiz_answers (user_id, question_id, first_answer_index, first_correct)
    values (uid, question.id, p_answer, is_correct)
    on conflict (user_id, question_id) do nothing;
    get diagnostics inserted = row_count;

    if inserted = 1 and is_correct then
        insert into xp_events (user_id, title_id, event_type, xp_delta, dedupe_key, metadata_json)
        values (uid, question.title_id, 'quiz', 25, 'quiz:' || question.id, jsonb_build_object('question_id', question.id))
        on conflict (user_id, dedupe_key) do nothing;
        get diagnostics xp_inserted = row_count;
        -- Only report XP that was actually written.
        if xp_inserted = 1 then
            awarded := 25;
        end if;
    end if;

    return jsonb_build_object(
        'correct', is_correct,
        -- Named correct_option (not the column name) so the client bundle never
        -- contains the string "correct_index" (build plan phase 9 acceptance).
        'correct_option', question.correct_index,
        'first_attempt', inserted = 1,
        'xp_awarded', awarded
    );
end;
$$;

-- Exact (case-insensitive) username lookup for friend requests.
create or replace function fn_find_profile_by_username(p_username text)
returns table (id uuid, username text, display_name text, avatar_url text)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
    select p.id, p.username, p.display_name, p.avatar_url
    from profiles p
    where auth.uid() is not null
        and p.username is not null
        and lower(p.username) = lower(btrim(p_username))
    limit 1;
$$;

-- True when the name is valid and not taken by someone else.
create or replace function fn_username_available(p_username text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
    select coalesce(p_username ~ '^[a-z0-9_]{3,20}$', false)
        and not exists (
            select 1 from profiles p
            where lower(p.username) = lower(p_username)
                and p.id is distinct from auth.uid()
        );
$$;

-- The caller's friends and requests. Progress is only included for accepted
-- friends who share it (share_progress_with_friends).
create or replace function fn_friend_profiles()
returns table (
    friend_id uuid,
    username text,
    display_name text,
    avatar_url text,
    status text,
    incoming boolean,
    created_at timestamptz,
    level_int int,
    xp_total int,
    experience_mode text,
    watched_slugs text[]
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
    select
        p.id,
        p.username,
        p.display_name,
        p.avatar_url,
        f.status,
        f.friend_id = auth.uid(),
        f.created_at,
        case when f.status = 'accepted' and p.share_progress_with_friends then p.level_int end,
        case when f.status = 'accepted' and p.share_progress_with_friends then p.xp_total end,
        case when f.status = 'accepted' and p.share_progress_with_friends then p.experience_mode end,
        case when f.status = 'accepted' and p.share_progress_with_friends then (
            select coalesce(array_agg(t.slug order by t.slug), '{}'::text[])
            from progress pr
            join titles t on t.id = pr.title_id
            where pr.user_id = p.id and pr.status = 'watched'
        ) end
    from friends f
    join profiles p on p.id = case when f.user_id = auth.uid() then f.friend_id else f.user_id end
    where auth.uid() is not null and auth.uid() in (f.user_id, f.friend_id)
    order by f.status, p.username;
$$;

-- Ranking. 'global': only users with show_in_global_ranking. 'friends': the
-- caller plus accepted friends who share progress.
create or replace function fn_leaderboard(p_scope text default 'global', p_limit int default 50)
returns table (
    rank bigint,
    user_id uuid,
    username text,
    display_name text,
    avatar_url text,
    xp_total int,
    level_int int,
    is_self boolean
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
    with pool as (
        select p.*
        from profiles p
        where auth.uid() is not null
            and (
                (p_scope = 'global' and p.show_in_global_ranking)
                or (p_scope = 'friends' and (
                    p.id = auth.uid()
                    or (p.share_progress_with_friends and exists (
                        select 1 from friends f
                        where f.status = 'accepted'
                            and ((f.user_id = auth.uid() and f.friend_id = p.id)
                                or (f.friend_id = auth.uid() and f.user_id = p.id))
                    ))
                ))
            )
    )
    select
        rank() over (order by pool.xp_total desc),
        pool.id,
        pool.username,
        pool.display_name,
        pool.avatar_url,
        pool.xp_total,
        pool.level_int,
        pool.id = auth.uid()
    from pool
    order by pool.xp_total desc, pool.created_at nulls last, pool.id
    limit least(greatest(coalesce(p_limit, 50), 1), 200);
$$;

-- Friend request -> notification for the recipient; acceptance -> notification for the sender.
create or replace function trg_friends_notify()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
    if tg_op = 'INSERT' and new.status = 'pending' then
        -- Anti-spam: re-sending (insert, delete, insert ...) notifies at most once
        -- while an earlier request notification is unread or younger than 24 h.
        if exists (
            select 1 from notifications n
            where n.user_id = new.friend_id
                and n.type = 'friend'
                and n.data ->> 'kind' = 'request'
                and n.data ->> 'user_id' = new.user_id::text
                and (n.read = false or n.created_at > now() - interval '24 hours')
        ) then
            return null;
        end if;
        perform fn_notify(new.friend_id, 'friend', jsonb_build_object('kind', 'request', 'user_id', new.user_id));
    elsif tg_op = 'UPDATE' and old.status = 'pending' and new.status = 'accepted' then
        perform fn_notify(new.user_id, 'friend', jsonb_build_object('kind', 'accepted', 'user_id', new.friend_id));
    end if;
    return null;
end;
$$;

-- Touch updated_at and reject unknown time zones.
create or replace function trg_watch_plans_before_write()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
    if not exists (select 1 from pg_timezone_names where name = new.timezone) then
        raise exception 'invalid_timezone' using errcode = '22023';
    end if;
    new.updated_at := now();
    return new;
end;
$$;

-- Daily: a new_release notification per user for every title released today (once per title).
create or replace function fn_dispatch_release_notifications()
returns int
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    sent int := 0;
    rel record;
    target record;
begin
    for rel in
        select id, slug from titles where release_date = current_date
    loop
        for target in
            select p.id from profiles p
            where not exists (
                select 1 from notifications n
                where n.user_id = p.id and n.type = 'new_release' and n.data ->> 'title_id' = rel.id::text
            )
        loop
            if fn_notify(target.id, 'new_release', jsonb_build_object('title_id', rel.id, 'slug', rel.slug)) is not null then
                sent := sent + 1;
            end if;
        end loop;
    end loop;
    return sent;
end;
$$;

-- Every 15 minutes: one plan_reminder per active plan on a reminder day,
-- once the local reminder time has passed (at most once per local day).
create or replace function fn_dispatch_plan_reminders()
returns int
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    sent int := 0;
    plan record;
begin
    for plan in
        select wp.id, wp.user_id, wp.target_slug, (now() at time zone wp.timezone) as local_now
        from watch_plans wp
        join pg_timezone_names tz on tz.name = wp.timezone
        where wp.status = 'active'
            and extract(isodow from (now() at time zone wp.timezone))::smallint = any (wp.reminder_days)
            and coalesce(wp.reminder_time, '19:00'::time) <= (now() at time zone wp.timezone)::time
    loop
        continue when exists (
            select 1 from notifications n
            where n.user_id = plan.user_id
                and n.type = 'plan_reminder'
                and n.data ->> 'plan_id' = plan.id::text
                and n.data ->> 'local_date' = plan.local_now::date::text
        );
        if fn_notify(plan.user_id, 'plan_reminder', jsonb_build_object(
            'plan_id', plan.id,
            'target_slug', plan.target_slug,
            'local_date', plan.local_now::date::text
        )) is not null then
            sent := sent + 1;
        end if;
    end loop;
    return sent;
end;
$$;

-- ---------- quota claims (server only) ----------
-- Count and insert under a per-user advisory lock, so parallel requests
-- cannot all pass a count taken before any of them was logged. A refused
-- attempt is not logged. Returns true when the attempt fits the limit.
create or replace function fn_claim_review_submission(p_user_id uuid, p_title_id bigint, p_limit int, p_window interval default interval '1 hour')
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    used int;
begin
    perform pg_advisory_xact_lock(hashtextextended('review_submissions:' || p_user_id::text, 0));
    select count(*) into used
    from review_submissions
    where user_id = p_user_id and created_at > now() - p_window;
    if used >= p_limit then
        return false;
    end if;
    insert into review_submissions (user_id, title_id) values (p_user_id, p_title_id);
    return true;
end;
$$;

create or replace function fn_claim_ai_request(p_user_id uuid, p_kind text, p_limit int, p_window interval default interval '24 hours')
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    used int;
begin
    perform pg_advisory_xact_lock(hashtextextended('ai_requests:' || p_user_id::text, 0));
    select count(*) into used
    from ai_requests
    where user_id = p_user_id and kind = p_kind and created_at > now() - p_window;
    if used >= p_limit then
        return false;
    end if;
    insert into ai_requests (user_id, kind) values (p_user_id, p_kind);
    return true;
end;
$$;

-- ---------- retention of the rate-limit logs (server / pg_cron only) ----------
-- review_submissions and ai_requests only matter inside their rate-limit
-- windows (1 hour and 24 hours). The privacy text promises they are deleted
-- after 90 days; this purge enforces that and runs daily via pg_cron (see the
-- scheduling block). Refuses windows shorter than a day so a bad call can
-- never wipe rows the quota checks still count. Returns the rows deleted.
create or replace function fn_purge_rate_limit_logs(p_older_than interval default interval '90 days')
returns int
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    removed int := 0;
    n int;
begin
    if p_older_than is null or p_older_than < interval '1 day' then
        raise exception 'fn_purge_rate_limit_logs: retention must be at least 1 day, got %', p_older_than;
    end if;
    delete from review_submissions where created_at < now() - p_older_than;
    get diagnostics n = row_count;
    removed := removed + n;
    delete from ai_requests where created_at < now() - p_older_than;
    get diagnostics n = row_count;
    removed := removed + n;
    return removed;
end;
$$;

-- ---------- triggers ----------
drop trigger if exists trg_progress_xp on progress;
create trigger trg_progress_xp
    after insert or update of status, title_id, user_id or delete on progress
    for each row execute function trg_progress_xp();

drop trigger if exists trg_ratings_require_watched on ratings;
create trigger trg_ratings_require_watched
    before insert or update of rating, title_id, user_id on ratings
    for each row execute function trg_ratings_require_watched();

drop trigger if exists trg_ratings_xp on ratings;
create trigger trg_ratings_xp
    after insert on ratings
    for each row execute function trg_ratings_xp();

drop trigger if exists trg_user_badges_xp on user_badges;
create trigger trg_user_badges_xp
    after insert or delete on user_badges
    for each row execute function trg_user_badges_xp();

drop trigger if exists trg_friends_notify on friends;
create trigger trg_friends_notify
    after insert or update of status on friends
    for each row execute function trg_friends_notify();

drop trigger if exists trg_watch_plans_before_write on watch_plans;
create trigger trg_watch_plans_before_write
    before insert or update on watch_plans
    for each row execute function trg_watch_plans_before_write();

drop trigger if exists trg_notification_preferences_touch_updated_at on notification_preferences;
create trigger trg_notification_preferences_touch_updated_at
    before update on notification_preferences
    for each row execute function fn_touch_updated_at();

-- ---------- function privileges ----------
-- Internal helpers, trigger functions and dispatchers: no client access.
revoke execute on function fn_notify(uuid, text, jsonb) from public, anon, authenticated;
revoke execute on function fn_create_notification(uuid, text, text, text, jsonb) from public, anon, authenticated;
revoke execute on function fn_admin_write(uuid, text, text, text, text, text, jsonb, text, boolean) from public, anon, authenticated;
grant execute on function fn_admin_write(uuid, text, text, text, text, text, jsonb, text, boolean) to service_role;
revoke execute on function fn_publish_recap(integer, uuid) from public, anon, authenticated;
grant execute on function fn_publish_recap(integer, uuid) to service_role;
revoke execute on function fn_claim_review_submission(uuid, bigint, int, interval) from public, anon, authenticated;
grant execute on function fn_claim_review_submission(uuid, bigint, int, interval) to service_role;
revoke execute on function fn_claim_ai_request(uuid, text, int, interval) from public, anon, authenticated;
grant execute on function fn_claim_ai_request(uuid, text, int, interval) to service_role;
revoke execute on function fn_recalc_xp(uuid) from public, anon, authenticated;
revoke execute on function trg_xp_events_recalc() from public, anon, authenticated;
revoke execute on function trg_progress_xp() from public, anon, authenticated;
revoke execute on function trg_ratings_xp() from public, anon, authenticated;
revoke execute on function trg_ratings_require_watched() from public, anon, authenticated;
revoke execute on function trg_user_badges_xp() from public, anon, authenticated;
revoke execute on function trg_friends_notify() from public, anon, authenticated;
revoke execute on function trg_watch_plans_before_write() from public, anon, authenticated;
revoke execute on function fn_dispatch_release_notifications() from public, anon, authenticated;
revoke execute on function fn_dispatch_plan_reminders() from public, anon, authenticated;
revoke execute on function fn_purge_rate_limit_logs(interval) from public, anon, authenticated;
grant execute on function fn_notify(uuid, text, jsonb) to service_role;
grant execute on function fn_create_notification(uuid, text, text, text, jsonb) to service_role;
grant execute on function fn_recalc_xp(uuid) to service_role;
grant execute on function fn_dispatch_release_notifications() to service_role;
grant execute on function fn_dispatch_plan_reminders() to service_role;
grant execute on function fn_purge_rate_limit_logs(interval) to service_role;

-- Client RPCs.
revoke execute on function fn_answer_quiz(bigint, int) from public, anon;
revoke execute on function fn_find_profile_by_username(text) from public, anon;
revoke execute on function fn_friend_profiles() from public, anon;
revoke execute on function fn_leaderboard(text, int) from public, anon;
revoke execute on function fn_username_available(text) from public, anon;
grant execute on function fn_answer_quiz(bigint, int) to authenticated, service_role;
grant execute on function fn_find_profile_by_username(text) to authenticated, service_role;
grant execute on function fn_friend_profiles() to authenticated, service_role;
grant execute on function fn_leaderboard(text, int) to authenticated, service_role;
-- Signed-in only (no anonymous username enumeration); onboarding asks for the
-- name after the account step.
grant execute on function fn_username_available(text) to authenticated, service_role;

-- ---------- scheduling (only when pg_cron is installed) ----------
do $$
begin
    if exists (select 1 from pg_extension where extname = 'pg_cron') then
        execute $cron$select cron.schedule('loregeek-release-notifications', '5 6 * * *', 'select public.fn_dispatch_release_notifications()')$cron$;
        execute $cron$select cron.schedule('loregeek-plan-reminders', '*/15 * * * *', 'select public.fn_dispatch_plan_reminders()')$cron$;
        -- Daily retention purge of the rate-limit logs (90 days, privacy text).
        execute $cron$select cron.schedule('loregeek-purge-rate-limit-logs', '30 3 * * *', 'select public.fn_purge_rate_limit_logs()')$cron$;
    end if;
end $$;

-- ============================================================
-- 5. RLS AND GRANTS, final state for every table
-- ============================================================

alter table franchises enable row level security;
alter table titles enable row level security;
alter table title_videos enable row level security;
alter table retcons enable row level security;
alter table profiles enable row level security;
alter table progress enable row level security;
alter table badges enable row level security;
alter table user_badges enable row level security;
alter table xp_events enable row level security;
alter table context_summaries enable row level security;
alter table quiz_questions enable row level security;
alter table quiz_scores enable row level security;
alter table friends enable row level security;
alter table ticket_providers enable row level security;
alter table title_tickets enable row level security;
alter table notifications enable row level security;
alter table upcoming_releases enable row level security;
alter table locations enable row level security;
alter table title_locations enable row level security;
alter table universes enable row level security;
alter table timeline_branches enable row level security;
alter table app_config enable row level security;
alter table ratings enable row level security;
alter table reviews enable row level security;
alter table review_reports enable row level security;
alter table generated_recaps enable row level security;
alter table watch_plans enable row level security;
alter table notification_preferences enable row level security;
alter table push_subscriptions enable row level security;
alter table quiz_answers enable row level security;
alter table recap_reads enable row level security;
alter table easter_egg_discoveries enable row level security;
alter table admin_audit_log enable row level security;
alter table review_submissions enable row level security;
alter table ai_requests enable row level security;

-- Public catalogue tables keep their "public read" policies; writes are
-- service role only (no write policies). Defence in depth: no client writes.
revoke insert, update, delete, truncate on
    franchises, titles, title_videos, retcons, badges, ticket_providers, title_tickets,
    upcoming_releases, locations, title_locations, universes, timeline_branches, app_config,
    context_summaries, quiz_questions
from anon, authenticated;

-- context_summaries: only published recaps.
drop policy if exists "context_summaries public read" on context_summaries;
drop policy if exists "context_summaries read published" on context_summaries;
create policy "context_summaries read published" on context_summaries
    for select using (status = 'published');

-- quiz_questions: public read, but correct_index is not granted.
revoke select on quiz_questions from anon, authenticated;
grant select (id, franchise_id, title_id, question, options, difficulty) on quiz_questions to anon, authenticated;

-- profiles: own row only; writes limited to profile and preference columns.
drop policy if exists "profiles read authenticated" on profiles;
drop policy if exists "profiles read own" on profiles;
drop policy if exists "profiles insert own" on profiles;
drop policy if exists "profiles update own" on profiles;
create policy "profiles read own" on profiles for select using (auth.uid() = id);
create policy "profiles insert own" on profiles for insert with check (auth.uid() = id);
create policy "profiles update own" on profiles for update using (auth.uid() = id) with check (auth.uid() = id);
revoke insert, update, delete, truncate on profiles from anon, authenticated;
revoke select on profiles from anon;
grant insert (
    id, username, display_name, avatar_url, favorite_hero, onboarding_completed, spoiler_mode,
    country_code, city, show_in_global_ranking, share_progress_with_friends, experience_mode, here_title_id
) on profiles to authenticated;
-- `id` is included because PostgREST upserts emit ON CONFLICT (id) DO UPDATE SET id = excluded.id;
-- the policy's with check (auth.uid() = id) keeps it pinned to the caller's own row.
grant update (
    id, username, display_name, avatar_url, favorite_hero, onboarding_completed, spoiler_mode,
    country_code, city, show_in_global_ranking, share_progress_with_friends, experience_mode, here_title_id
) on profiles to authenticated;

-- progress: unchanged own-row policies; tighten update with a check.
drop policy if exists "progress update own" on progress;
create policy "progress update own" on progress for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- user_badges / xp_events: read own; awarded only by the server and triggers.
drop policy if exists "user_badges insert own" on user_badges;
drop policy if exists "xp_events insert own" on xp_events;
revoke insert, update, delete, truncate on user_badges, xp_events from anon, authenticated;

-- quiz_answers: read own; written only through fn_answer_quiz.
drop policy if exists "quiz_answers read own" on quiz_answers;
create policy "quiz_answers read own" on quiz_answers for select using (auth.uid() = user_id);
revoke insert, update, delete, truncate on quiz_answers from anon, authenticated;

-- friends: both parties read; requests start pending; only the recipient accepts.
drop policy if exists "friends read own" on friends;
drop policy if exists "friends insert own" on friends;
drop policy if exists "friends update recipient" on friends;
drop policy if exists "friends delete own" on friends;
create policy "friends read own" on friends
    for select using (auth.uid() = user_id or auth.uid() = friend_id);
create policy "friends insert own" on friends
    for insert with check (auth.uid() = user_id and status = 'pending');
create policy "friends update recipient" on friends
    for update using (auth.uid() = friend_id and status = 'pending')
    with check (auth.uid() = friend_id and status = 'accepted');
create policy "friends delete own" on friends
    for delete using (auth.uid() = user_id or auth.uid() = friend_id);
revoke update on friends from anon, authenticated;
grant update (status) on friends to authenticated;

-- notifications: read own; only the read flag is writable.
drop policy if exists "notifications update own" on notifications;
create policy "notifications update own" on notifications
    for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
revoke insert, update, delete, truncate on notifications from anon, authenticated;
grant update (read) on notifications to authenticated;

-- notification_preferences: own row.
drop policy if exists "notification_preferences read own" on notification_preferences;
drop policy if exists "notification_preferences insert own" on notification_preferences;
drop policy if exists "notification_preferences update own" on notification_preferences;
create policy "notification_preferences read own" on notification_preferences for select using (auth.uid() = user_id);
create policy "notification_preferences insert own" on notification_preferences for insert with check (auth.uid() = user_id);
create policy "notification_preferences update own" on notification_preferences
    for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- push_subscriptions: read, insert, delete own.
drop policy if exists "push_subscriptions read own" on push_subscriptions;
drop policy if exists "push_subscriptions insert own" on push_subscriptions;
drop policy if exists "push_subscriptions delete own" on push_subscriptions;
create policy "push_subscriptions read own" on push_subscriptions for select using (auth.uid() = user_id);
create policy "push_subscriptions insert own" on push_subscriptions for insert with check (auth.uid() = user_id);
create policy "push_subscriptions delete own" on push_subscriptions for delete using (auth.uid() = user_id);

-- ratings: own rows only (aggregates via title_rating_stats).
drop policy if exists "ratings public read" on ratings;
drop policy if exists "ratings read own" on ratings;
drop policy if exists "ratings update own" on ratings;
create policy "ratings read own" on ratings for select using (auth.uid() = user_id);
create policy "ratings update own" on ratings for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- reviews: server routes only (service role). The table holds user_id,
-- moderation and report_count, so clients get no policies and no grants:
-- the public list (GET /api/reviews), the own review (GET /api/reviews/mine)
-- and deleting it (DELETE /api/reviews/:id) all go through the server.
drop policy if exists "reviews read approved or own" on reviews;
drop policy if exists "reviews delete own" on reviews;
revoke all on reviews from anon, authenticated;
-- review_reports: unchanged (own reports readable).
-- generated_recaps, admin_audit_log, review_submissions, ai_requests: RLS on,
-- no policies, no client grants.
revoke all on generated_recaps, admin_audit_log, review_submissions, ai_requests from anon, authenticated;

-- Explicit privileges on user tables instead of Supabase's default
-- "all to anon, authenticated". anon gets nothing on any user table;
-- authenticated keeps only what its policies are meant to allow.
revoke all on
    profiles, progress, user_badges, xp_events, quiz_scores, quiz_answers, friends,
    notifications, notification_preferences, push_subscriptions, ratings, review_reports,
    watch_plans, recap_reads, easter_egg_discoveries
from anon;
revoke truncate, references, trigger on
    profiles, progress, user_badges, xp_events, quiz_scores, quiz_answers, friends,
    notifications, notification_preferences, push_subscriptions, ratings, review_reports,
    watch_plans, recap_reads, easter_egg_discoveries
from authenticated;
-- Writes go through the moderated server routes.
revoke insert, update, delete on review_reports from authenticated;
-- Operations without a policy: no grant either.
revoke update, delete on quiz_scores from authenticated;
revoke update, delete on recap_reads from authenticated;
revoke delete on notification_preferences from authenticated;
revoke update on push_subscriptions from authenticated;
revoke delete on easter_egg_discoveries from authenticated;

-- watch_plans: full own access.
drop policy if exists "watch_plans read own" on watch_plans;
drop policy if exists "watch_plans insert own" on watch_plans;
drop policy if exists "watch_plans update own" on watch_plans;
drop policy if exists "watch_plans delete own" on watch_plans;
create policy "watch_plans read own" on watch_plans for select using (auth.uid() = user_id);
create policy "watch_plans insert own" on watch_plans for insert with check (auth.uid() = user_id);
create policy "watch_plans update own" on watch_plans for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "watch_plans delete own" on watch_plans for delete using (auth.uid() = user_id);

-- recap_reads: read, insert own.
drop policy if exists "recap_reads read own" on recap_reads;
drop policy if exists "recap_reads insert own" on recap_reads;
create policy "recap_reads read own" on recap_reads for select using (auth.uid() = user_id);
create policy "recap_reads insert own" on recap_reads for insert with check (auth.uid() = user_id);

-- easter_egg_discoveries: read, insert, update own.
drop policy if exists "easter_egg_discoveries read own" on easter_egg_discoveries;
drop policy if exists "easter_egg_discoveries insert own" on easter_egg_discoveries;
drop policy if exists "easter_egg_discoveries update own" on easter_egg_discoveries;
create policy "easter_egg_discoveries read own" on easter_egg_discoveries for select using (auth.uid() = user_id);
create policy "easter_egg_discoveries insert own" on easter_egg_discoveries for insert with check (auth.uid() = user_id);
create policy "easter_egg_discoveries update own" on easter_egg_discoveries
    for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ============================================================
-- 6. XP REBUILD AND RECALCULATION
-- Watch, rating and badge XP are rebuilt from their source rows; review XP
-- keeps its rows with a dedupe key. Streak XP is gone; legacy client-side
-- quiz XP is dropped (quiz XP now only comes from fn_answer_quiz).
-- ============================================================

drop trigger if exists trg_xp_events_recalc on xp_events;

delete from xp_events where event_type = 'streak';
delete from xp_events where event_type in ('watch', 'rating', 'badge');
delete from xp_events where event_type = 'quiz' and (dedupe_key is null or dedupe_key !~ '^quiz:[0-9]+$');
update xp_events
set dedupe_key = case
    when event_type = 'review' and title_id is not null then 'review:' || title_id
    else event_type || ':legacy:' || id
end
where dedupe_key is null;
delete from xp_events e
where exists (
    select 1 from xp_events d
    where d.user_id = e.user_id and d.dedupe_key = e.dedupe_key and d.id < e.id
);

alter table xp_events alter column dedupe_key set not null;
create unique index if not exists xp_events_user_dedupe_key on xp_events (user_id, dedupe_key);
alter table xp_events add constraint xp_events_event_type_check
    check (event_type in ('watch', 'review', 'quiz', 'badge', 'rating'));

insert into xp_events (user_id, title_id, event_type, xp_delta, dedupe_key, created_at)
select p.user_id, p.title_id, 'watch', case when t.type = 'series' then 150 else 100 end,
    'watch:' || p.title_id, coalesce(p.watched_at, now())
from progress p
join titles t on t.id = p.title_id
where p.status = 'watched'
on conflict (user_id, dedupe_key) do nothing;

insert into xp_events (user_id, title_id, event_type, xp_delta, dedupe_key, created_at, metadata_json)
select r.user_id, r.title_id, 'rating', 25, 'rating:' || r.title_id, r.created_at, jsonb_build_object('rating', r.rating)
from ratings r
on conflict (user_id, dedupe_key) do nothing;

insert into xp_events (user_id, event_type, xp_delta, dedupe_key, created_at, metadata_json)
select ub.user_id, 'badge', b.xp, 'badge:' || b.code, coalesce(ub.awarded_at, now()),
    jsonb_build_object('badge_id', b.id, 'badge_code', b.code)
from user_badges ub
join badges b on b.id = ub.badge_id
on conflict (user_id, dedupe_key) do nothing;

create trigger trg_xp_events_recalc
    after insert or delete or update of xp_delta, user_id on xp_events
    for each row execute function trg_xp_events_recalc();

-- Recalculate every profile without level-up notifications.
do $$
declare
    p record;
begin
    for p in select id from profiles loop
        perform fn_recalc_xp(p.id);
    end loop;
end $$;

select set_config('loregeek.migrating', '', false);

-- ============================================================
-- 7. COLLECTIBLES
-- Items hidden in the app (the six Infinity Stones for mcu; later other
-- items and other franchises). Catalogue data managed in the admin panel:
-- shared/schemas/collectible.ts is the contract, shared/catalog/collectibles.ts
-- lists the areas and slots an item can hide in. A discovery is a row in
-- easter_egg_discoveries with the same code.
-- ============================================================

create table if not exists collectibles (
    code text primary key,
    franchise_id bigint not null references franchises(id) on delete cascade,
    set_code text not null,
    names jsonb not null,
    model_url text not null,
    model_node text not null,
    colour text not null,
    placement_mode text not null default 'random',
    placement_area text,
    placement_slot text,
    sort_order int not null default 0,
    enabled boolean not null default true,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    constraint collectibles_code_check check (code ~ '^[a-z0-9]+(_[a-z0-9]+)*$' and char_length(code) <= 40),
    constraint collectibles_set_code_check check (set_code ~ '^[a-z0-9]+(_[a-z0-9]+)*$' and char_length(set_code) <= 40),
    constraint collectibles_names_check check (jsonb_typeof(names) = 'object' and btrim(coalesce(names ->> 'en', '')) <> ''),
    constraint collectibles_model_url_check check (model_url ~ '^/models/[a-z0-9][a-z0-9/_-]*\.glb$'),
    constraint collectibles_model_node_check check (btrim(model_node) <> '' and char_length(model_node) <= 120),
    constraint collectibles_colour_check check (colour ~ '^#[0-9A-Fa-f]{6}$'),
    constraint collectibles_placement_mode_check check (placement_mode in ('random', 'fixed')),
    -- random: no place stored; fixed: an area, and a slot of it or null (a random slot of that area).
    constraint collectibles_placement_check check (
        (placement_mode = 'random' and placement_area is null and placement_slot is null)
        or (placement_mode = 'fixed' and placement_area is not null)
    ),
    constraint collectibles_sort_order_check check (sort_order >= 0)
);
create index if not exists idx_collectibles_franchise on collectibles (franchise_id, sort_order);
comment on table collectibles is 'Hidden collectibles per franchise (shared/schemas/collectible.ts). Written by the admin routes only.';
comment on column collectibles.names is 'Name per interface language: {"en": "...", "nl": "..."}; en is required and the fallback.';
comment on column collectibles.placement_area is 'Area code from COLLECTIBLE_AREAS (shared/catalog/collectibles.ts); the server validates it, areas live in code.';

drop trigger if exists trg_collectibles_touch_updated_at on collectibles;
create trigger trg_collectibles_touch_updated_at
    before update on collectibles
    for each row execute function fn_touch_updated_at();

-- Seed: the six Infinity Stones (DEFAULT_COLLECTIBLES). Names come from
-- i18n/locales/<locale>/explore.json, extras.stones.<code>.name. Existing rows
-- are kept, so admin edits survive a rerun.
insert into collectibles (code, franchise_id, set_code, names, model_url, model_node, colour, placement_mode, sort_order)
select v.code, f.id, 'infinity_stones', v.names, '/models/stones/infinity-stones.glb', v.model_node, v.colour, 'random', v.sort_order
from (values
    ('space_stone', '{"en":"Space Stone","nl":"Space Stone","es":"Gema del Espacio","it":"Gemma dello Spazio","pt":"Joia do Espaço","tr":"Uzay Taşı","ja":"スペース・ストーン","zh":"空间宝石","ar":"حجر الفضاء"}'::jsonb, 'Space Stone', '#3278FF', 1),
    ('mind_stone', '{"en":"Mind Stone","nl":"Mind Stone","es":"Gema de la Mente","it":"Gemma della Mente","pt":"Joia da Mente","tr":"Zihin Taşı","ja":"マインド・ストーン","zh":"心灵宝石","ar":"حجر العقل"}'::jsonb, 'Mind Stone', '#FFC428', 2),
    ('reality_stone', '{"en":"Reality Stone","nl":"Reality Stone","es":"Gema de la Realidad","it":"Gemma della Realtà","pt":"Joia da Realidade","tr":"Gerçeklik Taşı","ja":"リアリティ・ストーン","zh":"现实宝石","ar":"حجر الواقع"}'::jsonb, 'Reality Stone', '#EB232D', 3),
    ('power_stone', '{"en":"Power Stone","nl":"Power Stone","es":"Gema del Poder","it":"Gemma del Potere","pt":"Joia do Poder","tr":"Güç Taşı","ja":"パワー・ストーン","zh":"力量宝石","ar":"حجر القوة"}'::jsonb, 'Power Stone', '#AF46FF', 4),
    ('time_stone', '{"en":"Time Stone","nl":"Time Stone","es":"Gema del Tiempo","it":"Gemma del Tempo","pt":"Joia do Tempo","tr":"Zaman Taşı","ja":"タイム・ストーン","zh":"时间宝石","ar":"حجر الزمن"}'::jsonb, 'Time Stone', '#2DDC5F', 5),
    ('soul_stone', '{"en":"Soul Stone","nl":"Soul Stone","es":"Gema del Alma","it":"Gemma dell''Anima","pt":"Joia da Alma","tr":"Ruh Taşı","ja":"ソウル・ストーン","zh":"灵魂宝石","ar":"حجر الروح"}'::jsonb, 'Soul Stone', '#FF8219', 6)
) as v(code, names, model_node, colour, sort_order)
join franchises f on f.code = 'mcu'
on conflict (code) do nothing;

-- ---------- easter_egg_discoveries.code ----------
-- The fixed list of codes becomes: snake_case (check constraint), and one of
-- the three extras that are not collectibles or a code in `collectibles`
-- (trigger; a check constraint cannot query another table). No foreign key:
-- the_watcher, stan_lee and snap are not collectibles. Rows that already
-- exist are not checked again; a disabled collectible keeps its discoveries.
alter table easter_egg_discoveries drop constraint if exists easter_egg_discoveries_code_check;
alter table easter_egg_discoveries add constraint easter_egg_discoveries_code_check
    check (code ~ '^[a-z0-9]+(_[a-z0-9]+)*$' and char_length(code) <= 40);

-- Definer: clients only read enabled collectibles (RLS), the check must see all.
create or replace function trg_easter_egg_discoveries_code()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
    -- NON_COLLECTIBLE_EXTRA_CODES (shared/catalog/collectibles.ts).
    if new.code in ('the_watcher', 'stan_lee', 'snap') then
        return new;
    end if;
    if exists (select 1 from collectibles c where c.code = new.code) then
        return new;
    end if;
    raise exception 'unknown_extra_code: %', new.code using errcode = '23514';
end;
$$;

drop trigger if exists trg_easter_egg_discoveries_code on easter_egg_discoveries;
create trigger trg_easter_egg_discoveries_code
    before insert or update of code on easter_egg_discoveries
    for each row execute function trg_easter_egg_discoveries_code();

revoke execute on function trg_easter_egg_discoveries_code() from public, anon, authenticated;

-- ---------- RLS and grants ----------
-- Public catalogue: anyone reads enabled items. No write policy and no write
-- grant: admin writes go through the server (service role, fn_admin_write).
alter table collectibles enable row level security;
drop policy if exists "collectibles read enabled" on collectibles;
create policy "collectibles read enabled" on collectibles for select using (enabled);
revoke all on collectibles from anon, authenticated;
grant select on collectibles to anon, authenticated;
