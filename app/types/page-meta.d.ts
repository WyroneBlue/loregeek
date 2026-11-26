// Layout options read by app/layouts/default.vue.
declare module '#app' {
    interface PageMeta {
        /** 'full' opts out of the 1124px content column (legacy full-bleed pages). */
        layoutWidth?: 'content' | 'full'
    }
}

declare module 'vue-router' {
    interface RouteMeta {
        layoutWidth?: 'content' | 'full'
    }
}

export {}
