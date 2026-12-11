import { isForeverRealm, isValidCharacterName } from '@/util/character-name';
export const healingClasses = ['priest', 'paladin', 'shaman', 'druid', 'mage']
export const tankClasses = ['warrior', 'paladin', 'druid', 'rogue', 'warlock']
export const dpsClasses = ['warrior', 'paladin', 'hunter', 'rogue', 'priest', 'shaman', 'mage', 'warlock']
export const rdpsClasses = ['druid', 'priest', 'mage', 'warlock', 'hunter']

export type ApplyFormValues = {
    name: string,
    email?: string,
    characterRole: string,
    characterClass: string,
    message: string
    realm?: string,
}

export function validateCharactersName(name: string, realm?: string) {
    if (isForeverRealm(realm)) {
        return isValidCharacterName(realm!, name)
            ? { valid: true, error: null }
            : { valid: false, error: 'Forever characters need their name and surname, e.g. "Rime Fang".' };
    }

    // Check if the name meets the required length
    if (name.length < 2 || name.length > 12) {
        return { valid: false, error: 'Character name must be between 2 and 12 characters long.' };
    }

    // Check if the name starts with a letter and contains only letters
    if (!/^[A-Za-z]+$/.test(name)) {
        return { valid: false, error: 'Character name must contain only letters.' };
    }

    return { valid: true, error: null };
}

export function validateStore(store: ApplyFormValues) {
    const role = store.characterRole.toLowerCase()
    const characterClass = store.characterClass.toLowerCase()
    if (role === 'healer' && !healingClasses.includes(characterClass)) {
        return { error: 'Invalid class for healer role' }
    }
    if (role === 'tank' && !tankClasses.includes(characterClass)) {
        return { error: 'Invalid class for tank role' }
    }
    if (role === 'rdps' && !rdpsClasses.includes(characterClass)) {
        return { error: 'Invalid class for rdps role' }
    }
    if (role === 'dps' && !dpsClasses.includes(characterClass)) {
        return { error: 'Invalid class for dps role' }
    }

    const validation = validateCharactersName(store.name, store.realm)
    if (!validation.valid) {
        return { error: validation.error }
    }
    // Removed redundant validation as it's already done above
    return { error: null }
}

export async function onForm(state: ApplyFormValues) {
    if (!state) return

    const validation = validateStore(state)
    if (validation.error) {
        return validation
    }

    const response = await fetch('/api/v1/services/form/apply', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify(state)
    })

    if (!response.ok) {
        const data = await response.json()
        console.error('Error submitting application:', data)
        return { error: data.error }
    }

    return { error: null }
}

export function getClassIcon(classname: string) {

    return `/classicon/classicon_${classname.toLowerCase()}.jpg`;
}

export function getRoleIcon(role: string) {
    return {
        'tank': '/role-icons/tank.png',
        'off-tank': '/role-icons/tank.png',
        'healer': '/role-icons/healer.png',
        'dps': '/role-icons/dps.png',
        'rdps': '/role-icons/rdps.webp',
    }[role.split('-')[0].toLowerCase()] || '';
}
