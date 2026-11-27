import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'
import { catalogLocalizedPlugin } from './scripts/lib/catalogLocalizedPlugin'

export default defineConfig({
    // Unit tests keep the full catalogue (with `localized`); the plugin only
    // resolves the store's lazy per-language imports.
    plugins: [catalogLocalizedPlugin({ stripBundled: false })],
    resolve: {
        alias: {
            '#shared': fileURLToPath(new URL('./shared', import.meta.url)),
            '~': fileURLToPath(new URL('./app', import.meta.url)),
        },
    },
    test: {
        include: ['tests/unit/**/*.test.ts'],
        environment: 'node',
    },
})
