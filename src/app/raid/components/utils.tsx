import { toast } from "@/components/toast";

export const RAID_STATUS = {
    CONFIRMED: 'confirmed',
    DECLINED: 'declined',
    TENTATIVE: 'tentative',
    LATE: 'late',
    BENCH: 'bench'
}

export type RaidStatusType = typeof RAID_STATUS[keyof typeof RAID_STATUS]
export async function assistRaid(raidId: string, selectedCharacter: any, selectedRole: any, status: RaidStatusType, hasLootReservations: boolean = false, onOpen: any) {
    const response = await fetch('/api/v1/services/calendar/raid/assist', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            id: raidId,
            currentCharacter: selectedCharacter,
            details: {
                role: selectedRole,
                className: selectedCharacter?.playable_class?.name?.toLowerCase(),
                status: status
            }
        })
    })

    if (!response.ok) {
        const error = await response.json()
        toast.error({
            title: 'Failed to confirm raid',
            description: error?.error || 'An error occurred while confirming the raid',
            duration: 5000,
            position: 'top-center'
        })

        console.error('Error confirming raid', response)
        return
    }

    if (!hasLootReservations) {
        onOpen()
        const noLootAudio = new Audio('/sounds/levelup2.ogg')
        noLootAudio.play().then(() => {
        }).catch((reason) => {
            console.error(reason)
        })
    }
}
