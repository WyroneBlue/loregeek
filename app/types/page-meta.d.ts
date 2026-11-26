// Layout options read by app/layouts/default.vue.
declare module '#app' {
    interface PageMeta {
        /** 'full' opts out of the 1124px content column (legacy full-bleed pages). */
        layoutWidth?: 'content' | 'full'
        /** Desktop nav floats transparently over a full-bleed hero (home). */
        navOverlay?: boolean
    }
}

declare module 'vue-router' {
    interface RouteMeta {
        layoutWidth?: 'content' | 'full'
        navOverlay?: boolean
    }
}

export {}
