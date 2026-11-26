// @tresjs/core 4.3.6 (the latest 4.x) registers the pointer-event manager's
// onUnmounted hook from its "ready" callback, which runs inside the render loop
// and not in setup(). Vue then warns in dev. It is harmless (the canvas and its
// listeners are removed together) and no fixed 4.x release exists. Vue calls
// app.config.warnHandler only when a component instance exists, so the one
// message is filtered at console.warn instead, and only when the call stack runs
// through Tres: the same warning from our own composables still shows.
export default defineNuxtPlugin(() => {
    if (!import.meta.dev) return
    const warn = console.warn.bind(console)
    console.warn = (...args: unknown[]) => {
        if (typeof args[0] === 'string' && args[0].includes('onUnmounted is called when there is no active component instance') && /tresjs/i.test(new Error().stack ?? '')) return
        warn(...args)
    }
})
