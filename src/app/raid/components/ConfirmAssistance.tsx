import { assistRaid } from "@/app/raid/components/utils";
import { Popover, PopoverContent, PopoverTrigger, useDisclosure } from "@heroui/react";
import React, { useCallback, useEffect, useMemo, useState } from "react";

import { getRoleIcon } from "@/app/apply/components/utils";
import { ShouldReserveModal } from "@/app/raid/components/ShouldReserveModal";
import { Button } from "@/components/Button";
import { isRoleAssignable } from "@/components/ProfileManager";
import { useCharacterStore } from "@/components/characterStore";
import { sendActionEvent } from '@/hooks/usePageEvent';
import { PLAYABLE_ROLES } from '@/util/constants';
import { useRouter } from "next/navigation";
import { toast } from "@/components/toast";
import { useShallow } from "zustand/react/shallow";


export function ConfirmAssistance({ raidId, hasLootReservations = false }: {
    raidId: string,
    hasLootReservations?: boolean
}) {
    const selectedCharacter = useCharacterStore(useShallow(state => state.selectedCharacter));
    const selectedRole = useMemo(() => selectedCharacter?.selectedRole, [selectedCharacter])
    const [loading, setLoading] = useState(false)
    const { isOpen, onOpen, onClose, onOpenChange } = useDisclosure()
    const className = useMemo(() => selectedCharacter?.playable_class?.name, [selectedCharacter])
    const setRole = useCharacterStore(state => state.setRole)
    const realm = useMemo(() => selectedCharacter?.realm?.slug, [selectedCharacter])
    const assignableRoles = useMemo(() => {
        return Object.values(PLAYABLE_ROLES).filter(role => role.value.split('-').every((x: string) => isRoleAssignable(x.toLowerCase(), className?.toLowerCase(), realm ?? 'living-flame')));
    }, [className, selectedRole, selectedCharacter, realm])

    const { isOpen: isOpenRoles, onOpenChange: onOpenChangeRoles, onOpen: onOpenRoles } = useDisclosure()
    const [isHovering, setIsHovering] = useState(false)
    const [showHint, setShowHint] = useState(false)
    const timeoutRef = React.useRef<NodeJS.Timeout | null>(null)

    useEffect(() => {
        if (timeoutRef.current) clearTimeout(timeoutRef.current)

        if (isHovering && !isOpenRoles) {
            timeoutRef.current = setTimeout(() => setShowHint(true), 800)
        } else {
            setShowHint(false)
        }
        return () => {
            if (timeoutRef.current) clearTimeout(timeoutRef.current)
        }
    }, [isHovering, isOpenRoles])

    const confirmRaid = useCallback(((role = selectedRole) => {
        setLoading(true)
        sendActionEvent('raid_confirm', { raidId, role, characterName: selectedCharacter?.name });
        assistRaid(raidId, selectedCharacter, role, 'confirmed', hasLootReservations, onOpen).finally(() => {
            setLoading(false)
            router.refresh()
            onOpenChangeRoles()
        })

    }), [raidId, selectedCharacter, selectedRole, hasLootReservations, onOpen])
    const router = useRouter()

    return (
        <>
            <Button
                disabled={loading || isOpenRoles}
                isDisabled={loading}
                onMouseEnter={() => setIsHovering(true)}
                onMouseLeave={() => setIsHovering(false)}
                isLoading={loading}
                spinnerPlacement="end"
                className={'bg-moss text-gold rounded border border-gold/50'}
                onPress={() => {
                    if (showHint) {
                        onOpenRoles()
                        return
                    }
                    confirmRaid()
                }}
                endContent={selectedRole && (
                    <Popover
                        isOpen={isOpenRoles}
                        onOpenChange={onOpenChangeRoles}
                    >
                        <PopoverTrigger>
                            <div className={`relative min-w-6 min-h-6 group`}>
                                {
                                    selectedRole.split('-').map((roleValue, i) => (
                                        <img
                                            key={roleValue}
                                            className={`
                                            absolute top-0 ${i === 0 ? 'left-0' : 'left-3'}
                                            w-6 h-6
                                            rounded-full
                                            transition-all duration-300
                                            ${showHint ? `glow-animation` : ``}
                                        `}
                                            src={getRoleIcon(roleValue)}
                                            alt={roleValue}
                                        />
                                    ))}
                            </div>
                        </PopoverTrigger>
                        <PopoverContent className={`bg-transparent border-none shadow-none`}>
                            <div
                                className="flex gap-2 p-2"
                            >
                                {assignableRoles.map(
                                    (role, i) => {
                                        return (
                                            <Button
                                                key={i}
                                                style={{
                                                    opacity: 1
                                                }}
                                                className={
                                                    `bg-moss text-gold rounded border border-moss-100 relative hover:bg-dark hover:border-dark-100 opacity-100`
                                                    + ` ${selectedRole === role.value ? 'bg-dark text-gold border-gold' : ''}`
                                                }
                                                onPress={async () => {
                                                    setLoading(true)
                                                    try {
                                                        if (selectedRole !== role.value) await setRole(role.value)
                                                        if (useCharacterStore.getState().selectedCharacter?.id !== selectedCharacter?.id) {
                                                            throw new Error('Character changed')
                                                        }
                                                        confirmRaid(role.value)
                                                    } catch {
                                                        setLoading(false)
                                                        toast.error('Could not confirm your character and role.')
                                                    }
                                                }}
                                            ><span className="relative min-w-6 max-w-12 h-6 group">
                                                    {role.value.split('-').map((roleValue, i, arr) => (
                                                        <img
                                                            key={i}
                                                            className={`
                                        absolute top-0 ${(i === 0 && arr.length === 1) ? 'left-0' : (i === 0 && arr.length > 1) ? '-left-1.5' : 'left-2.5'}
                                        w-6 h-6
                                        rounded-full border border-gold
                                        
                                    `}
                                                            src={getRoleIcon(roleValue)}
                                                            alt={roleValue}
                                                        />
                                                    ))}
                                                </span>
                                            </Button>
                                        )
                                    }
                                )}
                            </div>
                        </PopoverContent>
                    </Popover>
                )}
            >Confirm as
            </Button>
            <ShouldReserveModal
                raidId={raidId}
                isOpen={isOpen}
                onClose={onClose}
                onOpenChange={onOpenChange}
            />
        </>
    )
}
