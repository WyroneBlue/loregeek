/**
 * Fixed MCU clear colour for the WebGL scenes (the "default" scene theme). It
 * mirrors --lg-bg in assets/css/tokens.css; WebGL cannot read CSS variables.
 * The other scene themes live in utils/view3d.ts (SCENE_THEME_COLORS).
 */
export { DEFAULT_SCENE_BG as SCENE_BG } from './view3d'
