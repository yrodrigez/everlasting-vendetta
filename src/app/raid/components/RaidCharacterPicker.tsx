'use client'

import { Button } from '@/components/Button'
import { isRoleAssignable } from '@/components/ProfileManager'
import { type Character, useCharacterStore } from '@/components/characterStore'
import { useUserCharacters } from '@/hooks/use-user-charcters'
import { useAuthManagerWindowStore } from '@/stores/auth-manager-window-store'
import { PLAYABLE_ROLES } from '@/util/constants'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'

export function RaidCharacterPicker({ realm, minLevel, onConfirmed, onCancel }: {
    realm: string
    minLevel: number
    onConfirmed?: (character: Character) => Promise<void>
    onCancel?: () => void
}) {
    const router = useRouter()
    const { characters, isLoading, error } = useUserCharacters()
    const openManager = useAuthManagerWindowStore(state => state.onOpen)
    const [choice, setChoice] = useState<number>()
    const [role, setRole] = useState('')
    const [saving, setSaving] = useState(false)
    const [failure, setFailure] = useState('')
    const active = useCharacterStore(state => state.selectedCharacter)
    const updating = useCharacterStore(state => state.saving)
    const refreshedId = useRef<number | null>(null)
    useEffect(() => {
        if (onConfirmed || saving || updating) return
        if (!active || active.realm?.slug !== realm || !(active.level >= minLevel)) {
            refreshedId.current = null
            return
        }
        if (refreshedId.current !== active.id) {
            refreshedId.current = active.id
            router.refresh()
        }
    }, [active, realm, minLevel, router, onConfirmed, saving, updating])
    const candidates: Character[] = (characters ?? []).filter((c: Character) => c.realm?.slug === realm)
    const character = candidates.find(c => c.id === choice && c.level >= minLevel)
    const roles = Object.values(PLAYABLE_ROLES).filter(option =>
        option.value.split('-').every(part => isRoleAssignable(part, character?.playable_class?.name?.toLowerCase(), realm)))
    const selectedRole = roles.length === 1 ? roles[0] : roles.find(option => option.value === role)

    async function confirm() {
        if (!character || saving) return
        setSaving(true)
        setFailure('')
        try {
            await useCharacterStore.getState().setSelectedCharacter(character)
            const current = useCharacterStore.getState().selectedCharacter
            if (current?.id !== character.id) throw new Error('Selection changed')
            if (selectedRole && current.selectedRole !== selectedRole.value) {
                await useCharacterStore.getState().setRole(selectedRole.value)
            }
            const selected = useCharacterStore.getState().selectedCharacter
            if (selected?.id !== character.id || selected.realm?.slug !== realm || !(selected.level >= minLevel)
                || (selectedRole && selected.selectedRole !== selectedRole.value)) {
                throw new Error('Selection changed')
            }
            if (onConfirmed) await onConfirmed(selected)
            else {
                refreshedId.current = selected.id
                router.refresh()
            }
        } catch {
            refreshedId.current = useCharacterStore.getState().selectedCharacter?.id ?? null
            setFailure('Could not confirm your character. Please try again.')
        } finally {
            setSaving(false)
        }
    }

    return <fieldset disabled={saving} className="flex flex-col gap-3 text-sm text-ivory">
        <legend className="mb-2">Choose a character on <b className="capitalize text-gold">{realm.replaceAll('-', ' ')}</b> · Level {minLevel}+</legend>
        {isLoading ? <p>Loading characters…</p> : error ? <p role="alert">Could not load characters.</p> :
            <div className="max-h-52 overflow-auto scrollbar-pill grid gap-2">
                {candidates.map(c => <label key={c.id}
                    className="flex items-center gap-2 rounded border border-gold/30 p-2 has-[:disabled]:opacity-50 has-[:checked]:border-gold">
                    <input type="radio" checked={choice === c.id} disabled={!(c.level >= minLevel)}
                        onChange={() => { setChoice(c.id); setRole(c.selectedRole ?? ''); setFailure('') }} />
                    {c.name} · {c.playable_class?.name} · Lv. {c.level}
                    {!(c.level >= minLevel) && ' (level too low)'}
                </label>)}
            </div>}
        {!isLoading && !candidates.some(c => c.level >= minLevel) && <>
            {!error && <p>No eligible characters linked on this realm.</p>}
            <Button onPress={openManager}>Manage characters</Button>
        </>}
        {roles.length > 1 && <select aria-label="Raid role" className="bg-dark p-2 rounded" value={role} onChange={e => setRole(e.target.value)}>
            <option value="">Choose a role</option>
            {roles.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>}
        {failure && <p role="alert" className="text-red-400">{failure}</p>}
        {character && <Button isDisabled={saving || (!!roles.length && !selectedRole)} isLoading={saving} onPress={confirm}>
            Switch to {character.name} and {onConfirmed ? 'reserve' : 'continue'}
        </Button>}
        {onCancel && <Button isDisabled={saving} onPress={onCancel}>Cancel</Button>}
    </fieldset>
}
