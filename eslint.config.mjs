// @ts-check
import vueI18n from '@intlify/eslint-plugin-vue-i18n'
import withNuxt from './.nuxt/eslint.config.mjs'

// No raw user-facing text in templates: copy goes through i18n (all of app/
// since phase 15).
const I18N_STRICT_FILES = ['app/**/*.vue']

export default withNuxt(
    {
        files: I18N_STRICT_FILES,
        plugins: { '@intlify/vue-i18n': vueI18n },
        settings: {
            'vue-i18n': { messageSyntaxVersion: '^11.0.0' },
        },
        rules: {
            '@intlify/vue-i18n/no-raw-text': ['error', {
                // Punctuation, digits and separators are not copy.
                ignorePattern: '^[\\s\\d·.,:;!?%×+\\-–—/()#±]+$',
            }],
        },
    },
)
