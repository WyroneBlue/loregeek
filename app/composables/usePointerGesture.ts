import { ref, toValue, watch, onUnmounted, type MaybeRef } from 'vue'
import { flickDirection, type FlickDirection } from '~/utils/flick'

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

export function usePointerGesture(el: MaybeRef<HTMLElement | null>) {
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
    }
    else {
      gesturePointers = Math.max(gesturePointers, activePointers.size)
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
      frameDelta.x += e.clientX - prevPos.x
      frameDelta.y += e.clientY - prevPos.y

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
      wasTap = dx < threshold && dy < threshold
      // A cancelled pointer (the browser took the gesture over) never flicks.
      flick = single && e.type === 'pointerup'
        ? flickDirection(e.clientX - dragStartPos.x, e.clientY - dragStartPos.y, performance.now() - downAt, e.pointerType)
        : null

      isDragging.value = false
    }
  }

  function onPointerLeave() {
    pointerDirty = false
    isDragging.value = false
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

  onUnmounted(unbind)

  return {
    isDragging,
    pointerType,
    pointer,
    isPointerDirty: () => pointerDirty,
    clearPointerDirty: () => { pointerDirty = false },
    consumeDrag,
    consumeWheel,
    consumePinch,
    consumeTap,
    consumeFlick,
    getVelocity,
  }
}
