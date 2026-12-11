// Mirrors the API's domain rules (everlasting-vendetta-api/GLOSSARY.md):
// a Character Name is what the game shows ("Rime Fang" on Forever), a
// Character Slug is its URL form ("rime-fang").

export const FOREVER_REALM_SLUG = 'forever'

export const isForeverRealm = (realmSlug?: string | null): boolean =>
    (realmSlug ?? '').trim().toLowerCase() === FOREVER_REALM_SLUG

/** Lowercase, spaces replaced by hyphens: "Rime Fang" -> "rime-fang". */
export const toCharacterSlug = (characterName: string): string =>
    characterName.trim().toLocaleLowerCase().replace(/\s+/g, '-')

/**
 * Character Name for a slug taken from our URLs. Only Forever names contain a
 * space; case is not restored, so use it for case-insensitive lookups.
 */
export const characterNameFromSlug = (realmSlug: string, slug: string): string => {
    const trimmed = decodeURIComponent(slug).trim()
    return isForeverRealm(realmSlug) ? trimmed.replace(/-/g, ' ') : trimmed
}

/** Valid in-game name for the realm: "Name Surname" on Forever, one word elsewhere. */
export const isValidCharacterName = (realmSlug: string, nameOrSlug: string): boolean => {
    const slug = toCharacterSlug(nameOrSlug)
    return isForeverRealm(realmSlug)
        ? /^\p{L}{2,12}-\p{L}{2,12}$/u.test(slug)
        : /^\p{L}{2,12}$/u.test(slug)
}
