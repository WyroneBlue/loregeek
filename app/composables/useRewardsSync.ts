/**
 * Asks plugins/social-sync.client.ts for a rewards sync (badge evaluation,
 * XP refetch, notifications) after something outside progress changed:
 * a recap read or an extra found.
 */
export function useRewardsSyncRequest() {
    return useState('rewards-sync-request', () => 0)
}
