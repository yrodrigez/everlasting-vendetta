// Realms running Classic Era game data (item tooltips use wowhead's "classic"
// database). Role rules are a separate concern: see isRoleAssignable.
const CLASSIC_ERA_REALMS = ['living-flame', 'forever']

export const isClassicEraRealm = (realmSlug?: string | null): boolean =>
    CLASSIC_ERA_REALMS.includes((realmSlug ?? '').trim().toLowerCase())

export const wowheadDomainForRealm = (realmSlug?: string | null): 'classic' | 'tbc' =>
    isClassicEraRealm(realmSlug) ? 'classic' : 'tbc'
