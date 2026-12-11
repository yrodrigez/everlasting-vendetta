// Realms running Classic Era game data. Role rules are a separate concern:
// see isRoleAssignable.
const CLASSIC_ERA_REALMS = ['living-flame', 'forever']

export const isClassicEraRealm = (realmSlug?: string | null): boolean =>
    CLASSIC_ERA_REALMS.includes((realmSlug ?? '').trim().toLowerCase())

// Lowest level shown in the guild roster. Forever is still levelling, so its
// roster starts at 40; other realms keep the near-max-level cut.
export const rosterMinLevel = (realmSlug?: string | null): number =>
    (realmSlug ?? '').trim().toLowerCase() === 'forever' ? 40 : 58

// In-game rank names of the Forever guild, by Blizzard rank number.
const FOREVER_GUILD_RANK_NAMES = ['Guild master', 'Raid Lead', 'Officer', 'Veteran', 'Member', 'Alter', 'Iniciado']

export const foreverGuildRankName = (rank: number): string =>
    FOREVER_GUILD_RANK_NAMES[rank] ?? `Rank ${rank + 1}`

export type WowheadDomain = 'classic' | 'classic-plus' | 'tbc' | 'wotlk'

// wowhead keeps Forever's items in its "classic-plus" database (dataEnv 16),
// which also holds every Classic item; other Classic Era realms use "classic".
export const wowheadDomainForRealm = (realmSlug?: string | null): WowheadDomain => {
    const slug = (realmSlug ?? '').trim().toLowerCase()
    if (slug === 'forever') return 'classic-plus'
    return isClassicEraRealm(slug) ? 'classic' : 'tbc'
}
