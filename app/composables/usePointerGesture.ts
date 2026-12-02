import { ref, toValue, watch, onUnmounted, type MaybeRef } from 'vue'
import { flickDirection, type FlickDirection } from '~/utils/flick'
import { HOLD_TO_ROTATE_MS, touchIntent, type TouchIntent } from '~/utils/touchIntent'

/** CSS pixels per wheel line (deltaMode 1, Firefox with a mouse wheel). */
const WHEEL_LINE_PX = 16

/**
 * Wheel delta in CSS pixels whatever the device reports: lines (deltaMode 1)
 * and pages (2) become pixels, so thresholds mean the same everywhere. The
 * direction is never changed here; only the timeline applies "scroll
 * direction", so the globe zoom never flips.
 */
export function wheelPixels(deltaY: number, deltaMode: number, pageHeight: number): number {
  if (deltaMode === 1) return deltaY * WHEEL_LINE_PX
  if (deltaMode === 2) return deltaY * pageHeight
  return deltaY
}

export interface GestureState {
  isDragging: boolean
  pointerType: 'mouse' | 'touch' | 'pen'
  pointer: { x: number; y: number }
  pointerDirty: boolean
}

export interface PointerGestureOptions {
  /**
   * Touch only (3D timeline "Per titel"): one finger scrolls through the
   * titles (`consumeScroll`), holding still first and then dragging rotates
   * (`consumeDrag`). Two fingers only pinch. Read on every pointer down.
   */
  holdToRotate?: () => boolean
}

export function usePointerGesture(el: MaybeRef<HTMLElement | null>, options: PointerGestureOptions = {}) {
  const isDragging = ref(false)
  const pointerType = ref<'mouse' | 'touch' | 'pen'>('mouse')
  const pointer = { x: 0, y: 0 }
  let pointerDirty = false

  let dragStartPos = { x: 0, y: 0 }
  let prevPos = { x: 0, y: 0 }
  let wasTap = false
  /** performance.now() at pointer down, for the flick test. */
  let downAt = 0
  /** Most fingers down during this gesture; a pinch never counts as a flick. */
  let gesturePointers = 0
  let flick: FlickDirection | null = null

  const frameDelta = { x: 0, y: 0 }
  const velocityEMA = { x: 0, y: 0 }
  const VELOCITY_SMOOTH = 0.35

  const activePointers = new Map<number, { x: number; y: number }>()
  let prevPinchDist = 0
  let framePinchDelta = 0

  let frameWheelDelta = 0
  let frameWheelCtrl = false

  /** Hold-to-rotate: what the current touch means (null = not in that mode). */
  const touchMode = ref<TouchIntent | 'pinch' | null>(null)
  let holdTimer: ReturnType<typeof setTimeout> | null = null
  let frameScroll = 0
  /** The last gesture rotated (so release momentum may spin the camera). */
  let rotated = false

  function clearHold() {
    if (holdTimer !== null) clearTimeout(holdTimer)
    holdTimer = null
  }

  function startRotate() {
    clearHold()
    if (touchMode.value !== 'pending') return
    touchMode.value = 'rotate'
    rotated = true
    frameDelta.x = 0
    frameDelta.y = 0
    try { navigator.vibrate?.(10) } catch { /* not allowed without a user gesture */ }
  }

  function onPointerDown(e: PointerEvent) {
    const target = toValue(el)
    if (!target) return
    try { target.setPointerCapture(e.pointerId) } catch { /* pointer already released */ }

    isDragging.value = true
    wasTap = false
    pointerType.value = e.pointerType as 'mouse' | 'touch' | 'pen'
    dragStartPos = { x: e.clientX, y: e.clientY }
    prevPos = { x: e.clientX, y: e.clientY }
    velocityEMA.x = 0
    velocityEMA.y = 0

    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (activePointers.size === 1) {
      downAt = performance.now()
      gesturePointers = 1
      flick = null
      frameScroll = 0
      const hold = e.pointerType === 'touch' && (options.holdToRotate?.() ?? false)
      rotated = !hold
      touchMode.value = hold ? 'pending' : null
      if (hold) holdTimer = setTimeout(startRotate, HOLD_TO_ROTATE_MS)
    }
    else {
      gesturePointers = Math.max(gesturePointers, activePointers.size)
      if (touchMode.value !== null) {
        clearHold()
        touchMode.value = 'pinch'
      }
    }
    if (activePointers.size === 2) {
      prevPinchDist = getPinchDist()
    }
  }

  function onPointerMove(e: PointerEvent) {
    const target = toValue(el)
    if (!target) return

    const rect = target.getBoundingClientRect()
    pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1
    pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1
    pointerDirty = true
    pointerType.value = e.pointerType as 'mouse' | 'touch' | 'pen'

    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY })

    if (isDragging.value) {
      if (touchMode.value === 'pending') {
        const intent = touchIntent(e.clientX - dragStartPos.x, e.clientY - dragStartPos.y, performance.now() - downAt)
        if (intent === 'scroll') {
          clearHold()
          touchMode.value = 'scroll'
          frameScroll += e.clientX - dragStartPos.x
        }
        else if (intent === 'rotate') {
          startRotate()
        }
      }
      else if (touchMode.value === 'scroll') {
        frameScroll += e.clientX - prevPos.x
      }
      // Hold-to-rotate: only a rotating finger turns the camera.
      if (touchMode.value === null || touchMode.value === 'rotate') {
        frameDelta.x += e.clientX - prevPos.x
        frameDelta.y += e.clientY - prevPos.y
      }

      const dx = e.clientX - prevPos.x
      const dy = e.clientY - prevPos.y
      velocityEMA.x = velocityEMA.x * (1 - VELOCITY_SMOOTH) + dx * VELOCITY_SMOOTH
      velocityEMA.y = velocityEMA.y * (1 - VELOCITY_SMOOTH) + dy * VELOCITY_SMOOTH

      prevPos = { x: e.clientX, y: e.clientY }

      if (activePointers.size === 2) {
        const dist = getPinchDist()
        if (prevPinchDist > 0) {
          framePinchDelta += dist / prevPinchDist - 1
        }
        prevPinchDist = dist
      }
    }
  }

  function onPointerUp(e: PointerEvent) {
    const target = toValue(el)
    if (target) {
      try { target.releasePointerCapture(e.pointerId) } catch { /* pointer already released */ }
    }

    const single = activePointers.size === 1 && gesturePointers === 1
    activePointers.delete(e.pointerId)
    prevPinchDist = 0

    if (isDragging.value) {
      const dx = Math.abs(e.clientX - dragStartPos.x)
      const dy = Math.abs(e.clientY - dragStartPos.y)
      const threshold = pointerType.value === 'touch' ? 15 : 5
      // A hold that turned into rotating is never a tap.
      wasTap = dx < threshold && dy < threshold && touchMode.value !== 'rotate'
      // A cancelled pointer (the browser took the gesture over) never flicks;
      // with hold-to-rotate only a scrolling finger flicks.
      const mayFlick = touchMode.value === null || touchMode.value === 'scroll'
      flick = single && mayFlick && e.type === 'pointerup'
        ? flickDirection(e.clientX - dragStartPos.x, e.clientY - dragStartPos.y, performance.now() - downAt, e.pointerType)
        : null

      isDragging.value = false
      clearHold()
      touchMode.value = null
    }
  }

  function onPointerLeave() {
    pointerDirty = false
    isDragging.value = false
    clearHold()
    touchMode.value = null
    activePointers.clear()
    prevPinchDist = 0
  }

  function onWheel(e: WheelEvent) {
    e.preventDefault()
    frameWheelDelta += wheelPixels(e.deltaY, e.deltaMode, window.innerHeight)
    frameWheelCtrl = e.ctrlKey || e.metaKey
  }

  function getPinchDist() {
    const [a, b] = Array.from(activePointers.values())
    if (!a || !b) return 0
    const dx = b.x - a.x
    const dy = b.y - a.y
    return Math.sqrt(dx * dx + dy * dy)
  }

  function consumeDrag() {
    const d = { x: frameDelta.x, y: frameDelta.y }
    frameDelta.x = 0
    frameDelta.y = 0
    return d
  }

  function consumeWheel() {
    const d = { delta: frameWheelDelta, ctrl: frameWheelCtrl }
    frameWheelDelta = 0
    frameWheelCtrl = false
    return d
  }

  /** Horizontal finger travel of a scrolling touch since the last call (hold-to-rotate only). */
  function consumeScroll() {
    const d = frameScroll
    frameScroll = 0
    return d
  }

  function consumePinch() {
    const d = framePinchDelta
    framePinchDelta = 0
    return d
  }

  function consumeTap() {
    const t = wasTap
    wasTap = false
    return t
  }

  /** The flick of the last single-finger touch gesture, once ('left' / 'right' physically), else null. */
  function consumeFlick(): FlickDirection | null {
    const f = flick
    flick = null
    return f
  }

  function getVelocity() {
    return { x: velocityEMA.x, y: velocityEMA.y }
  }

  let boundTarget: HTMLElement | null = null

  function bind(target: HTMLElement) {
    if (boundTarget === target) return
    unbind()
    boundTarget = target
    target.style.touchAction = 'none'
    target.addEventListener('pointerdown', onPointerDown)
    target.addEventListener('pointermove', onPointerMove)
    target.addEventListener('pointerup', onPointerUp)
    target.addEventListener('pointerleave', onPointerLeave)
    target.addEventListener('pointercancel', onPointerUp)
    target.addEventListener('wheel', onWheel, { passive: false })
  }

  function unbind() {
    if (!boundTarget) return
    boundTarget.removeEventListener('pointerdown', onPointerDown)
    boundTarget.removeEventListener('pointermove', onPointerMove)
    boundTarget.removeEventListener('pointerup', onPointerUp)
    boundTarget.removeEventListener('pointerleave', onPointerLeave)
    boundTarget.removeEventListener('pointercancel', onPointerUp)
    boundTarget.removeEventListener('wheel', onWheel)
    boundTarget = null
  }

  watch(
    () => toValue(el),
    (target) => { if (target) bind(target) },
    { immediate: true, flush: 'post' }
  )

  onUnmounted(() => {
    clearHold()
    unbind()
  })

  return {
    isDragging,
    pointerType,
    pointer,
    isPointerDirty: () => pointerDirty,
    clearPointerDirty: () => { pointerDirty = false },
    consumeDrag,
    consumeWheel,
    consumePinch,
    consumeScroll,
    consumeTap,
    /** Hold-to-rotate: 'pending', 'scroll', 'rotate' or 'pinch' during a touch, else null. */
    touchMode,
    /** The last gesture rotated the camera (always true without hold-to-rotate). */
    didRotate: () => rotated,
    consumeFlick,
    getVelocity,
  }
}
