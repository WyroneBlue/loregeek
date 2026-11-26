import type { PluralizationRule } from 'vue-i18n'

// Arabic has six plural categories (zero, one, two, few, many, other). Messages
// with six forms use them; messages with 2 or 3 forms keep the default rule.
const arabicPlural: PluralizationRule = (choice, choicesLength, orgRule) => {
    if (choicesLength !== 6) return orgRule ? orgRule(choice, choicesLength) : 0
    const n = Math.abs(choice)
    if (n === 0) return 0
    if (n === 1) return 1
    if (n === 2) return 2
    const mod = n % 100
    if (mod >= 3 && mod <= 10) return 3
    if (mod >= 11) return 4
    return 5
}

export default defineI18nConfig(() => ({
    legacy: false,
    locale: 'en',
    fallbackLocale: 'en',
    pluralRules: { ar: arabicPlural },
}))
