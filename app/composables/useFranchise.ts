import { DEFAULT_FRANCHISE, getFranchise, type FranchiseKey } from '~/theme/franchises'

/** Active franchise environment, set from the subdomain by plugins/franchise.client.ts. */
export function useFranchise() {
    const key = useState<FranchiseKey>('franchise', () => DEFAULT_FRANCHISE)
    const theme = computed(() => getFranchise(key.value))
    return { key, theme }
}
