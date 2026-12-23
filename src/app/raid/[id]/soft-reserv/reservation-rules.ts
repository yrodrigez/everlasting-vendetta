import { GUILD_NAME } from '@/util/constants'
import type { RaidLootItemRule } from './types'

export function displayGuildRoleName(role: string) {
    return role.split('_').map(x => x.toLocaleLowerCase()).map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ')
}

const hierarchy = ['GUILD_MASTER', 'RAID_LEADER', 'COMRADE', 'RAIDER']

export function reservationViolation(rules: RaidLootItemRule[], character: {
    class?: string
    selectedRole?: string
    guild?: { name?: string }
}, roles: string[], count: number) {
    for (const { rule, value } of rules) {
        switch (rule?.type) {
            case 'allowed_classes':
                if (value?.allowed_classes?.length && !value.allowed_classes.includes(character.class?.toLowerCase()))
                    return `Restricted to: ${value.allowed_classes.join(', ')}`
                break
            case 'allowed_specs':
                if (value?.allowed_specs?.length && !character.selectedRole?.split('-').some(spec => value.allowed_specs.includes(spec)))
                    return `Restricted to: ${value.allowed_specs.join(', ')}`
                break
            case 'guild_only':
                if (!character.guild?.name?.toLowerCase().includes(GUILD_NAME.toLowerCase())) return 'Guild members only'
                break
            case 'max_reserves':
                if (value?.max_reserves && count >= value.max_reserves) return `Max ${value.max_reserves} reserve(s) reached`
                break
            case 'hard_reserve':
                return 'This item is hard reserved'
            case 'allowed_guild_roles':
                if (value?.allowed_guild_roles?.length && !roles.some(role => hierarchy.includes(role) &&
                    value.allowed_guild_roles.some((required: string) => hierarchy.indexOf(role) <= hierarchy.indexOf(required))))
                    return `Restricted to guild roles: ${value.allowed_guild_roles.map(displayGuildRoleName).join(', ')}`
        }
    }
    return null
}
