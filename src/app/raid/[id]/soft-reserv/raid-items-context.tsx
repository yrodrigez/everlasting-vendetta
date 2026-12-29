'use client'
import type { RaidItem, Reservation } from "@/app/raid/[id]/soft-reserv/types"
import { useCharacterStore } from '@/components/characterStore'
import { useSupabase } from '@/context/SupabaseContext'
import { useAudio } from '@/hooks/use-audio'
import { sendActionEvent } from '@/hooks/usePageEvent'
import { RaidCharacterPicker } from '@/app/raid/components/RaidCharacterPicker'
import { Modal, ModalBody, ModalContent, ModalHeader } from '@heroui/react'
import { useMessageBox } from '@/util/msgBox'
import { useQuery } from '@tanstack/react-query'
import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { ReservationsRepository } from './reservations-repository'
import { useReservationsRealtime } from './use-reservations-realtime'
import { useAuth } from "@/context/AuthContext"
import { toast } from "@/components/toast"


interface RaidItemsContextType {
    items: RaidItem[]
    isReservationsOpen: boolean
    setIsReservationsOpen: (open: boolean) => void
    reserves: Reservation[]
    setReserves: (items: Reservation[]) => void
    maxReservations: number
    reservationCharacter: ReservationCharacter
    yourReserves: Reservation[]
    reservesByItem: { item: RaidItem, reservations: any[] }[]
    wishlistItemIds: number[]
    wishlistItems: RaidItem[]
    isWishlistLoading: boolean
    selectedItemId: number
    setSelectedItemId: (itemId: number) => void
    isLoading: boolean
    isPending: boolean
    characterChanged: boolean
    reserve: (itemId: number, characterId?: number) => Promise<void>
    remove: (reserveId: string) => Promise<void>
    addToWishlist: (itemId: number) => Promise<void>
    removeFromWishlist: (itemId: number) => Promise<void>
    toggleWishlist: (itemId: number) => Promise<void>
    hardReserve: (itemId: number) => Promise<void>
    removeHardReserve: (itemId: number) => Promise<void>
    toggleReservationsOpen: () => Promise<void>
    repository: ReservationsRepository
}

const RaidItemsContext = createContext<RaidItemsContextType | null>(null)

type ReservationCharacter = { id: number, name: string }

export const RaidItemsProvider = ({ resetId, children, initialItems = [], isOpen, initialReservations, raidId, realm, minLevel, initialCharacter }: {
    resetId: string, children: ReactNode, initialItems?: RaidItem[], isOpen: boolean, initialReservations: Reservation[],
    raidId: string, realm: string, minLevel: number, initialCharacter: ReservationCharacter
}) => {
    const [isReservationsOpen, setIsReservationsOpen] = useState<boolean>(isOpen)
    const supabase = useSupabase();
    const repository = useMemo(() => new ReservationsRepository(supabase), [supabase]);
    const selectedCharacter = useCharacterStore(state => state.selectedCharacter);
    const [reserves, setReserves] = useState<Reservation[]>(initialReservations);
    const [wishlistItemIds, setWishlistItemIds] = useState<number[]>([]);
    const [confirmed, setConfirmed] = useState(initialCharacter)
    const characterChanged = selectedCharacter?.id !== confirmed.id || selectedCharacter.realm?.slug !== realm || !(selectedCharacter.level >= minLevel)
    const [pendingItem, setPendingItem] = useState<RaidItem | null>(null)
    const submitting = useRef(false)
    const [selectedItemId, setSelectedItemId] = useState<number>(0);

    const yourReserves = useMemo(() => {
        return reserves.filter(item => item.member?.id === confirmed.id)
    }, [reserves, confirmed.id]);

    const reservesByItem = useMemo(() => {
        return repository.groupByItem(reserves)
    }, [reserves, repository]);

    const { isLoading, isPending, data: maxReservations = 0, refetch: refreshReservations } = useQuery({
        queryKey: ['use-reservations-dynamic', resetId, confirmed.id, !!supabase],
        queryFn: async () => {
            const [reservedItems, totalReservations, isOpen] = await Promise.all([
                repository.fetchReservedItems(resetId),
                repository.fetchMaxReservations(resetId, confirmed.id),
                repository.getReserveOpenStatus(resetId),
            ]);
            setIsReservationsOpen(isOpen)
            setReserves(reservedItems)
            return totalReservations
        },
        enabled: !!resetId && !!supabase,
        staleTime: 0,
    });

    const { data: items, refetch } = useQuery({
        queryKey: ['raid-loot', resetId],
        queryFn: async () => {
            // Dummy query to enable refetching on raid loot change
            const items = await repository.getRaidItems(resetId, raidId);
            return items
        },
        staleTime: Infinity,
        enabled: !!resetId && !!supabase,
        initialData: initialItems,
    });

    const wishlistItems = useMemo(() => {
        const ids = new Set(wishlistItemIds);
        return items.filter(item => ids.has(item.id));
    }, [items, wishlistItemIds]);

    const { isLoading: isWishlistLoading } = useQuery({
        queryKey: ['raid-loot-wishlist', raidId, selectedCharacter?.id],
        queryFn: async () => {
            if (!selectedCharacter?.id) return [];
            const itemIds = await repository.fetchWishlistItemIds(raidId, selectedCharacter.id);
            if (selectedCharacter.id === useCharacterStore.getState().selectedCharacter?.id) setWishlistItemIds(itemIds);
            return itemIds;
        },
        staleTime: 0,
        enabled: !!raidId && !!supabase && !!selectedCharacter?.id,
    });

    useEffect(() => {
        setWishlistItemIds([]);
    }, [selectedCharacter?.id]);

    useReservationsRealtime(
        resetId,
        async ({ new: newData, old }) => {
            if (newData.id) {
                // Upsert logic
                const exists = reserves.find(r => r.id === newData.id);
                if (!exists) {
                    const reserves = await repository.fetchReservedItems(resetId);
                    setReserves(reserves);
                    return;
                }
            }

            if (old.id) {
                // Deletion logic
                const filtered = reserves.filter(r => r.id !== old.id);
                if (filtered.length !== reserves.length) { // only update if something was removed
                    setReserves(filtered);
                    return;
                }
            }
        },
        async () => {
            const isOpen = await repository.getReserveOpenStatus(resetId);
            setIsReservationsOpen(isOpen);
        },
        async () => {
            await refreshReservations()
        },
        async () => {
            // On Hard Reserve change
            refetch();
        },
        async () => {
            // On Raid Loot change
            refetch();
        }
    )

    const reserveAudio = useAudio('/sounds/LootCoinSmall.ogg');
    const removeReserveAudio = useAudio('/sounds/PutDownCloth_Leather01.ogg');
    const maxReservationsAudio = useAudio('/sounds/HumanMale_err_itemmaxcount01.ogg');

    const { user } = useAuth();
    const submit = useCallback(async (item: RaidItem, expected: ReservationCharacter, forMemberId?: number) => {
        if (!user || submitting.current) return
        submitting.current = true
        const requestConfirmation = () => {
            if (forMemberId !== undefined) toast.error('Character changed. Check your selection and retry the admin reservation.')
            else setPendingItem(item)
        }
        try {
            const before = useCharacterStore.getState()
            await before.syncSelection()
            const { selectedCharacter: current, saving } = useCharacterStore.getState()
            if (saving || before.selectedCharacter?.id !== expected.id || current?.id !== expected.id ||
                current.realm?.slug !== realm || !(current.level >= minLevel)) {
                return requestConfirmation()
            }
            const response = await fetch('/api/v1/services/reserve', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ resetId, itemId: item.id, characterId: expected.id, forMemberId }),
            })
            if (response.status === 409) {
                requestConfirmation()
                toast.error('Check your character and role before reserving.')
                return
            }
            const result = await response.json()
            if (!response.ok || !result.id) {
                maxReservationsAudio?.play().catch(console.error)
                toast.error(result.error ?? 'Could not reserve item.')
                return
            }
            setPendingItem(null)
            if (forMemberId === undefined) setConfirmed(expected)
            reserveAudio?.play().catch(console.error)
            sendActionEvent('soft_reserve_item', { resetId, itemId: item.id, itemName: item.name, characterName: current.name })
            setReserves(await repository.fetchReservedItems(resetId))
        } catch {
            toast.error('Could not verify the reservation. Check your reservations before retrying.')
        } finally {
            submitting.current = false
        }
    }, [user, realm, minLevel, resetId, repository, reserveAudio, maxReservationsAudio])

    const reserve = useCallback(async (itemId: number, forMemberId?: number) => {
        const item = items.find(entry => entry.id === itemId)
        const actor = forMemberId !== undefined && selectedCharacter ? selectedCharacter : confirmed
        if (item) await submit(item, actor, forMemberId)
    }, [items, confirmed, submit, selectedCharacter])

    const remove = useCallback(async (reservationId: string) => {
        if (characterChanged) {
            toast.error('Switch back to the reservation character before removing items.')
            return
        }
        if (!selectedCharacter?.id || !supabase) return

        sendActionEvent('soft_reserve_remove', { resetId, reservationId, characterName: selectedCharacter?.name });

        // Find the reservation to remove
        const reservationToRemove = reserves.find(
            reservation => reservation.id === reservationId && reservation.member?.id === selectedCharacter.id
        );

        if (!reservationToRemove) {
            console.error('No reservation found to remove for reservationId:', reservationId);
            return;
        }

        // Save previous state for rollback
        const previousReserves = reserves;

        // Optimistic update: Remove only the first matching reservation
        let removed = false;
        const optimisticReserves = reserves.filter(item => {
            if (!removed && item.id === reservationId && item.member?.id === selectedCharacter.id) {
                removed = true;
                return false;
            }
            return true;
        });

        // Update UI immediately
        setReserves(optimisticReserves);

        try {
            // Update DB
            const params = new URLSearchParams({ reservationId, memberId: String(selectedCharacter.id), resetId })
            const response = await fetch(`/api/v1/services/reserve?${params}`, { method: 'DELETE' })
            if (response.ok) {
                removeReserveAudio?.play().then().catch(console.error);
            } else {
                // Rollback on failure
                setReserves(previousReserves);
                toast.error(response.status === 409 ? 'Character changed. Check your selection.' : 'Error removing reservation');
                return;
            }
            // Realtime will handle final synchronization
        } catch (error) {
            // Rollback on error
            console.error('Error removing reservation, rolling back:', error);
            setReserves(previousReserves);
            toast.error('Error removing reservation');
        }
    }, [resetId, supabase, reserves, selectedCharacter, removeReserveAudio, characterChanged]);

    const addToWishlist = useCallback(async (itemId: number) => {
        if (!selectedCharacter?.id || !supabase) return;
        if (wishlistItemIds.includes(itemId)) return;

        const previousWishlist = wishlistItemIds;
        setWishlistItemIds(current => current.includes(itemId) ? current : [...current, itemId]);

        const success = await repository.addWishlistItem(raidId, selectedCharacter.id, itemId);
        if (!success) {
            setWishlistItemIds(previousWishlist);
            toast.error('Error adding item to wishlist');
        }
    }, [raidId, repository, selectedCharacter?.id, supabase, wishlistItemIds]);

    const removeFromWishlist = useCallback(async (itemId: number) => {
        if (!selectedCharacter?.id || !supabase) return;
        if (!wishlistItemIds.includes(itemId)) return;

        const previousWishlist = wishlistItemIds;
        setWishlistItemIds(current => current.filter(id => id !== itemId));

        const success = await repository.removeWishlistItem(raidId, selectedCharacter.id, itemId);
        if (!success) {
            setWishlistItemIds(previousWishlist);
            toast.error('Error removing item from wishlist');
        }
    }, [raidId, repository, selectedCharacter?.id, supabase, wishlistItemIds]);

    const toggleWishlist = useCallback(async (itemId: number) => {
        if (wishlistItemIds.includes(itemId)) {
            await removeFromWishlist(itemId);
            return;
        }

        await addToWishlist(itemId);
    }, [addToWishlist, removeFromWishlist, wishlistItemIds]);

    const toggleReservationsOpen = useCallback(async () => {
        const isOpen = await repository.toggleReservationOpen(resetId, isReservationsOpen)
        setIsReservationsOpen(isOpen)
    }, [resetId, isReservationsOpen, setIsReservationsOpen, repository]);

    const { yesNo } = useMessageBox();
    const hardReserve = useCallback(async (itemId: number) => {
        if (!selectedCharacter?.id || !supabase) return

        const confirm = await yesNo({
            title: 'Confirm Hard Reserve',
            message: 'Are you sure you want to hard reserve this item? This will remove all soft reserves for this item for participants.',
            yesText: 'Yes, hard reserve',
        });
        if (!confirm) return;

        // Find the hard_reserve rule id
        const rules = await repository.fetchReserveRules()
        const hardReserveRule = rules.find(r => r.type === 'hard_reserve')
        if (!hardReserveRule) {
            toast.error('Hard reserve rule not found')
            return
        }

        const successHardReserve = await repository.addItemRule(resetId, itemId, hardReserveRule.id, {}, String(selectedCharacter.id))
        if (!successHardReserve) {
            toast.error('Error hard reserving item')
            return
        }

        const successRemoveReserve = await repository.removeReservationsByItemAndResetId(itemId, resetId)
        if (!successRemoveReserve) {
            toast.error('Error removing soft reserves')
        }
        await refetch();
    }, [resetId, supabase, selectedCharacter, repository])

    const removeHardReserve = useCallback(async (itemId: number) => {
        if (!selectedCharacter?.id || !supabase) return

        // Find the hard_reserve rule entry for this item
        const itemRules = await repository.fetchItemRules(resetId, itemId)
        const hardReserveEntry = itemRules.find(r => r.rule?.type === 'hard_reserve')
        if (!hardReserveEntry) {
            toast.error('Hard reserve rule not found for this item')
            return
        }

        const success = await repository.removeItemRule(hardReserveEntry.id)
        if (!success) {
            toast.error('Error removing hard reserve')
        } else {
            toast.success('Hard reserve removed')
            await refetch();
        }
    }, [resetId, supabase, selectedCharacter, repository])

    return (
        <RaidItemsContext.Provider value={{
            items,
            isReservationsOpen,
            setIsReservationsOpen,
            reserves,
            setReserves,
            maxReservations,
            reservationCharacter: confirmed,
            yourReserves,
            reservesByItem,
            wishlistItemIds,
            wishlistItems,
            isWishlistLoading,
            selectedItemId,
            setSelectedItemId,
            isLoading,
            isPending,
            characterChanged,
            reserve,
            remove,
            addToWishlist,
            removeFromWishlist,
            toggleWishlist,
            hardReserve,
            removeHardReserve,
            toggleReservationsOpen,
            repository,
        }}>
            {children}
            {pendingItem && <Modal isOpen hideCloseButton isDismissable={false} isKeyboardDismissDisabled scrollBehavior="inside">
                <ModalContent>
                    <ModalHeader>Confirm reservation character</ModalHeader>
                    <ModalBody className="pb-5">
                        <p>You started as <b>{confirmed.name}</b>. Current selection: <b>{selectedCharacter?.name ?? 'None'}</b>.</p>
                        <p>Reserve <b className="text-gold">{pendingItem.name}</b> for the character you choose below.
                            Existing reservations stay with their characters.</p>
                        <RaidCharacterPicker realm={realm} minLevel={minLevel} onCancel={() => setPendingItem(null)}
                            onConfirmed={character => submit(pendingItem, character)} />
                    </ModalBody>
                </ModalContent>
            </Modal>}
        </RaidItemsContext.Provider>
    )
}

export const useRaidItems = () => {
    const context = useContext(RaidItemsContext)
    if (!context) throw new Error('useRaidItems must be used within RaidItemsProvider')
    return context
}
