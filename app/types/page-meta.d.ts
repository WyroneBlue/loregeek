// Layout options read by app/layouts/default.vue.
declare module '#app' {
    interface PageMeta {
        /** 'full' opts out of the 1124px content column (legacy full-bleed pages). */
        layoutWidth?: 'content' | 'full'
        /** Desktop nav floats transparently over a full-bleed hero (home). */
        navOverlay?: boolean
        /** Auth layout: where the back arrow goes without history; false hides it. */
        authBack?: string | false
    }
}

declare module 'vue-router' {
    interface RouteMeta {
        layoutWidth?: 'content' | 'full'
        navOverlay?: boolean
        authBack?: string | false
    }
}

export {}
