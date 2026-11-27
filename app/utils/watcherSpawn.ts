/**
 * When and where The Watcher shows up (pure; useWatcherSpawn wraps it). The
 * rules of the pre-rebuild app (composables/useWatcherSpawn there):
 * - one roll per visit of the 3D timeline or Werelden, never with the hidden
 *   extras off;
 * - not found yet: 15% chance, and a guaranteed visit after 5 misses in a row
 *   (the 6th scene), with the miss counter kept on this device;
 * - found before: 20% chance, so he still watches now and then;
 * - forced (test hook / dev `?watcher=1`, optional `&watcherSpot=0..5`): always;
 * - place: one of six spots high up in the background of that scene, turned
 *   to a random direction around the scene centre (same height and distance),
 *   so he stands somewhere else every visit. The 3D bust also gets a random
 *   depth: near and lower, or far away and high (utils/watcherModel.ts:
 *   watcherBustPlacement). A forced spawn keeps the spot as it is and has no
 *   depth, so tests know where he is.
 */
import type { Vec3 } from './timelineLayout'

export type WatcherScene = 'universe' | 'planet'

export const WATCHER_SPOTS: Readonly<Record<WatcherScene, readonly Vec3[]>> = {
    universe: [
        [-18, 14, -10],
        [35, 16, -20],
        [-10, 12, -30],
        [55, 10, -8],
        [20, 18, -38],
        [-40, 11, 5],
    ],
    planet: [
        [-25, 12, -15],
        [22, 18, -25],
        [-15, 20, -35],
        [30, 14, -12],
        [0, 22, -40],
        [-30, 10, 8],
    ],
}

export const WATCHER_CHANCE_FIRST = 0.15
export const WATCHER_CHANCE_AGAIN = 0.2
/** Misses in a row after which the next scene always has him (pity). */
export const WATCHER_PITY_MISSES = 5

/**
 * Where he stands: a spot, for an unforced spawn followed by the depth of the
 * 3D bust (0 = as near as he comes, 1 = as far and high as he goes).
 */
export type WatcherPlace = Vec3 | [x: number, y: number, z: number, depth: number]

/** A spot turned around the scene's vertical axis: `turn` 0..1 is a full circle. */
export function turnSpot(spot: Vec3, turn: number): Vec3 {
    const angle = turn * Math.PI * 2
    const cos = Math.cos(angle)
    const sin = Math.sin(angle)
    return [spot[0] * cos + spot[2] * sin, spot[1], spot[2] * cos - spot[0] * sin]
}

export interface WatcherRollInput {
    scene: WatcherScene
    /** "Verborgen extra's" setting. */
    enabled: boolean
    /** The Watcher was found before (on this account or device). */
    discovered: boolean
    /** Consecutive scenes without him while not found yet. */
    misses: number
    forced: boolean
    /** Fixed spot (test hook); otherwise a random one of the six. */
    spot?: number
    /** Random source in [0, 1); tests pass a seeded one. */
    random: () => number
}

export interface WatcherRoll {
    position: WatcherPlace | null
    /** New miss counter; null = leave the stored counter alone. */
    misses: number | null
}

export function rollWatcher(input: WatcherRollInput): WatcherRoll {
    if (!input.enabled) return { position: null, misses: null }
    let spawn: boolean
    let misses: number | null = null
    if (input.forced) {
        spawn = true
    }
    else if (input.discovered) {
        spawn = input.random() < WATCHER_CHANCE_AGAIN
    }
    else {
        spawn = input.misses >= WATCHER_PITY_MISSES || input.random() < WATCHER_CHANCE_FIRST
        misses = spawn ? 0 : input.misses + 1
    }
    if (!spawn) return { position: null, misses }
    const spots = WATCHER_SPOTS[input.scene]
    const index = input.spot !== undefined && Number.isInteger(input.spot) && input.spot >= 0 && input.spot < spots.length
        ? input.spot
        : Math.min(spots.length - 1, Math.floor(input.random() * spots.length))
    const spot = spots[index] ?? spots[0]!
    if (input.forced) return { position: [spot[0], spot[1], spot[2]], misses }
    const place = turnSpot(spot, input.random())
    return { position: [place[0], place[1], place[2], input.random()], misses }
}

/** Deterministic random source for tests (Park-Miller, as the old scatter layouts). */
export function seededRandom(seed: number): () => number {
    let state = Math.max(1, Math.floor(seed) % 2147483647)
    return () => {
        state = (state * 16807) % 2147483647
        return (state - 1) / 2147483646
    }
}
