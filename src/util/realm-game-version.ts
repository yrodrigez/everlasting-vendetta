// Realms running Classic Era game data. Role rules are a separate concern:
// see isRoleAssignable.
const CLASSIC_ERA_REALMS = ['living-flame', 'forever']

export const isClassicEraRealm = (realmSlug?: string | null): boolean =>
    CLASSIC_ERA_REALMS.includes((realmSlug ?? '').trim().toLowerCase())

export type WowheadDomain = 'classic' | 'classic-plus' | 'tbc' | 'wotlk'

// wowhead keeps Forever's items in its "classic-plus" database (dataEnv 16),
// which also holds every Classic item; other Classic Era realms use "classic".
export const wowheadDomainForRealm = (realmSlug?: string | null): WowheadDomain => {
    const slug = (realmSlug ?? '').trim().toLowerCase()
    if (slug === 'forever') return 'classic-plus'
    return isClassicEraRealm(slug) ? 'classic' : 'tbc'
}
