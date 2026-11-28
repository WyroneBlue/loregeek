-- Locations phase 7 (docs/plan-locations.md): the Werelden screen is gone, so
-- its hunt area `scene_worlds` became `scene_location` (the location screens,
-- shared/catalog/collectibles.ts). Items an admin fixed in the old area move to
-- the new one; their slot stays (`scene` is the one slot of both areas, and a
-- null slot still means "any slot").
--
-- Idempotent: once no row says `scene_worlds` any more, a rerun changes nothing.

update collectibles
set placement_area = 'scene_location'
where placement_area = 'scene_worlds';
