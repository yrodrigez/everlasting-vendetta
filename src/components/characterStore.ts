import { create as createStore } from 'zustand'
import { createAPIService } from '@/lib/api';

export type SelectedCharacterCookieDTO = {
    id: number
    name: string
    level: number
    realmSlug: string
    role?: string
    guild?: {
        name?: string
        id?: number
    }
    class?: string
    avatar: string
}


export type Role =
    'tank'
    | 'healer'
    | 'dps'
    | 'tank-healer'
    | 'tank-dps'
    | 'healer-dps'
    | 'rdps'
    | 'tank-rdps'
    | 'healer-rdps'

export interface Character {
    id: number
    name: string
    level: number
    avatar: string,
    realm: {
        slug: string
    },
    selectedRole?: Role
    playable_class?: {
        name?: string
    },
    isTemporal?: boolean
    isAdmin?: boolean
    guild?: {
        name?: string
        id?: number
    }
}

interface CharacterStore {
    characters: Character[]
    selectedCharacter: Character | null
    selectionReady: boolean
    saving: boolean
    syncSelection: () => Promise<void>
    setSelectedCharacter: (character: Character) => Promise<void>
    setCharacters: (characters: Character[]) => void
    lastUpdated: number
    setLastUpdated: (lastUpdated: number) => void,
    clear: () => void
    setRole: (role: Role) => Promise<void>
}

const initialState = {
    characters: [],
    selectedCharacter: null,
    selectionReady: false,
    saving: false,
    lastUpdated: 0,
    isTemporal: false,
    isAdmin: false
}

export const useCharacterStore = createStore<CharacterStore>()((set, get) => {
    const api = createAPIService().characters
    // Order reads and writes within a session. Logout invalidates queued and in-flight work.
    let session = 0
    let queue = Promise.resolve()
    let writes = 0
    function enqueue(action: () => Promise<Character | null>, write = false) {
        const owner = session
        if (write) {
            writes++
            set({ saving: true })
        }
        const request = queue.then(async () => {
            if (owner !== session) return
            try {
                const selectedCharacter = await action()
                if (owner === session) set({ selectedCharacter, selectionReady: true })
            } finally {
                if (owner === session && write && --writes === 0) set({ saving: false })
            }
        })
        queue = request.catch(() => {})
        return request
    }

    return {
        ...initialState,
        setLastUpdated: (lastUpdated) => set({ lastUpdated }),
        syncSelection: () => enqueue(api.getSelected),
        setSelectedCharacter: ({ id }) => enqueue(async () => {
            const confirmed = await api.setSelected(id)
            if (confirmed?.id !== id || !confirmed.realm?.slug?.trim()) {
                throw new Error('Character selection was not confirmed')
            }
            return confirmed
        }, true),
        setRole: (role) => {
            const id = get().selectedCharacter?.id
            return enqueue(async () => {
                if (!id || id !== get().selectedCharacter?.id) throw new Error('Character changed')
                const confirmed = await api.setRole(id, role)
                if (confirmed?.id !== id || confirmed.selectedRole !== role) throw new Error('Role was not confirmed')
                return api.getSelected()
            }, true)
        },
        setCharacters: (characters) => set({ characters }),
        clear: () => {
            session++
            writes = 0
            queue = Promise.resolve()
            set(initialState)
        },
    }
})
