import { toCharacterSlug } from '@/util/character-name';

export const createRosterMemberRoute = (characterName: string, realmSlug: string) => {
    return `/roster/${encodeURIComponent(realmSlug.toLowerCase().trim())}/${encodeURIComponent(toCharacterSlug(characterName))}`;
}