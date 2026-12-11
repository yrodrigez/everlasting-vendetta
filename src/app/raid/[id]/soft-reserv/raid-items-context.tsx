'use client'
import type { Character, RaidItem, Reservation } from "@/app/raid/[id]/soft-reserv/types"
import { useCharacterStore } from '@/components/characterStore'
import { useSupabase } from '@/context/SupabaseContext'
import { useAudio } from '@/hooks/use-audio'
import { sendActionEvent } from '@/hooks/usePageEvent'
import { registerOnRaid } from '@/lib/database/raid_resets/registerOnRaid'
import { MemberRole } from '@/types/Member'
import { useMessageBox } from '@/util/msgBox'
import { useQuery } from '@tanstack/react-query'
import { useRouter } from 'next/navigation'
import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react'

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
    setMaxReservations: (maxReservations: number) => void
    yourReserves: Reservation[]
    reservesByItem: { item: RaidItem, reservations: any[] }[]
    wishlistItemIds: number[]
    wishlistItems: RaidItem[]
    isWishlistLoading: boolean
    selectedItemId: number
    setSelectedItemId: (itemId: number) => void
    isLoading: boolean
    isPending: boolean
    isPresent: boolean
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

export const RaidItemsProvider = ({ resetId, children, initialItems = [], isOpen, initialReservations, raidId, raidStatus = null }: { resetId: string, children: ReactNode, initialItems?: RaidItem[], isOpen: boolean, initialReservations: Reservation[], raidId: string, raidStatus?: string | null }) => {
    const [isReservationsOpen, setIsReservationsOpen] = useState<boolean>(isOpen)
    const supabase = useSupabase();
    const repository = useMemo(() => new ReservationsRepository(supabase), [supabase]);
    const selectedCharacter = useCharacterStore(state => state.selectedCharacter);
    const [reserves, setReserves] = useState<Reservation[]>(initialReservations);
    const [maxReservations, setMaxReservations] = useState<number>(0);
    const [wishlistItemIds, setWishlistItemIds] = useState<number[]>([]);
    const [selectedItemId, setSelectedItemId] = useState<number>(0);

    const yourReserves = useMemo(() => {
        return reserves?.filter((item: any) => item.member?.id === selectedCharacter?.id) || []
    }, [reserves, selectedCharacter]);

    const reservesByItem = useMemo(() => {
        return repository.groupByItem(reserves)
    }, [reserves, repository]);

    useQuery({
        queryKey: ['use-reservations-dynamic', resetId, selectedCharacter?.id, !!supabase],
        queryFn: async () => {
            const [reservedItems, totalReservations, isOpen] = await Promise.all([
                repository.fetchReservedItems(resetId),
                !selectedCharacter?.id ? Promise.resolve(0) : repository.fetchMaxReservations(resetId, selectedCharacter?.id),
                repository.getReserveOpenStatus(resetId),
            ]);
            setIsReservationsOpen(isOpen)
            setReserves(reservedItems)
            setMaxReservations(totalReservations)
            return reservedItems
        },
        enabled: !!resetId && !!supabase && !!selectedCharacter?.id,
        staleTime: 30000, // every 30 seconds in case realtime fails
    });

    const { data, isLoading, isPending } = useQuery({
        queryKey: ['use-reservations', resetId, selectedCharacter?.id],
        queryFn: async () => {

            const [isPresent] = await Promise.all([
                selectedCharacter?.id ? repository.isUserPresentInReservations(resetId, selectedCharacter?.id) : Promise.resolve(false),
            ])


            return { isPresent }
        },
        staleTime: Infinity,
        enabled: !!resetId && !!supabase && !!selectedCharacter,
    });

    const { isPresent } = useMemo(() => {
        return data ?? { isPresent: false }
    }, [data]);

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
            setWishlistItemIds(itemIds);
            return itemIds;
        },
        staleTime: 30000,
        enabled: !!raidId && !!supabase && !!selectedCharacter?.id,
    });

    useEffect(() => {
        if (!selectedCharacter?.id) {
            setWishlistItemIds([]);
        }
    }, [selectedCharacter?.id]);

    const router = useRouter()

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
            router.refresh();
        },
        async () => {
            if (!selectedCharacter?.id) return setMaxReservations(0);
            const extraItems = await repository.fetchMaxReservations(resetId, selectedCharacter?.id)
            setMaxReservations(extraItems)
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
    const [isReserving, setIsReserving] = useState(false);
    const reserve = useCallback(async (itemId: number, characterId = selectedCharacter?.id) => {
        if (!characterId || !supabase || !user || isReserving) return
        setIsReserving(true);
        if (raidStatus === 'locked' && !isPresent) {
            toast.error('Raid is locked. You must be a participant to reserve items.')
            setIsReserving(false);
            return
        }

        if (!isPresent && selectedCharacter) {
            const className = (selectedCharacter?.playable_class?.name?.toLowerCase() ?? 'mage') as 'warrior' | 'paladin' | 'hunter' | 'rogue' | 'priest' | 'shaman' | 'mage' | 'warlock' | 'druid';

            const { error } = await registerOnRaid(user.id, selectedCharacter.id, resetId, {
                role: selectedCharacter.selectedRole as MemberRole,
                status: 'confirmed',
                className
            }, supabase);

            if (error) {
                console.error('Error registering on raid', error);
                toast.error('Error reserving item: ' + error.message);
                setIsReserving(false);
                return;
            }
        }

        if (yourReserves.length >= maxReservations && characterId === selectedCharacter?.id) {
            toast.error(`You have reached the maximum number of reservations (${maxReservations}) for this reset.`);
            maxReservationsAudio?.play().then().catch(console.error);
            setIsReserving(false);
            return;
        }

        const item = items.find(({ id }) => id === itemId)
        if (!item) {
            console.error(`Item with id ${itemId} not found`)
            setIsReserving(false);
            return
        }

        sendActionEvent('soft_reserve_item', { resetId, itemId, itemName: item?.name, characterName: selectedCharacter?.name });

        // Create optimistic reservation
        const optimisticReservation: Reservation = {
            id: String(Math.random() * 1000000), // temporary id
            item: item,
            item_id: itemId,
            reset: {
                id: resetId,
                raid_date: '',
                name: '',
                min_lvl: 0,
                image_url: '',
                time: '',
                end_date: '',
                reservations_closed: false
            },
            member: {
                id: selectedCharacter?.id || 0,
                character: selectedCharacter! as unknown as Character,
            }
        }

        // Save previous state for rollback
        const previousReserves = reserves;

        // Optimistic update: Add reservation immediately
        if (characterId === selectedCharacter?.id) {
            setReserves([...reserves, optimisticReservation]);
        }
        reserveAudio?.play().then().catch(console.error);

        try {
            const { isError, id } = await repository.reserveItem(resetId, itemId, characterId);

            if (isError) {
                // Rollback on error
                setReserves(previousReserves);
                maxReservationsAudio?.play().then().catch(console.error);
                toast.error(`Max reservations on reset or item reached`);
                return;
            }

            // Success
            if (characterId === selectedCharacter?.id) {
                setReserves(currentReserves => currentReserves.map(reservation => {
                    if (reservation.id === optimisticReservation.id) {
                        return { ...reservation, id: id || reservation.id };
                    }
                    return reservation;
                }));
            }

            // Realtime will handle final synchronization with real data from DB
        } catch (error) {
            // Rollback on error
            console.error('Error reserving item, rolling back:', error);
            setReserves(previousReserves);
            toast.error('Error reserving item');
        } finally {
            setIsReserving(false);
        }
    }, [resetId, supabase, items, isPresent, selectedCharacter, reserves, repository, reserveAudio, maxReservationsAudio, raidStatus, isReserving, user]);

    const remove = useCallback(async (reservationId: string) => {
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
            const success = await repository.removeReservationById(reservationId);
            if (success) {
                removeReserveAudio?.play().then().catch(console.error);
            } else {
                // Rollback on failure
                setReserves(previousReserves);
                toast.error('Error removing reservation');
                return;
            }
            // Realtime will handle final synchronization
        } catch (error) {
            // Rollback on error
            console.error('Error removing reservation, rolling back:', error);
            setReserves(previousReserves);
            toast.error('Error removing reservation');
        }
    }, [resetId, supabase, reserves, selectedCharacter, removeReserveAudio, repository]);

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
            setMaxReservations,
            yourReserves,
            reservesByItem,
            wishlistItemIds,
            wishlistItems,
            isWishlistLoading,
            selectedItemId,
            setSelectedItemId,
            isLoading,
            isPending,
            isPresent,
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
        </RaidItemsContext.Provider>
    )
}

export const useRaidItems = () => {
    const context = useContext(RaidItemsContext)
    if (!context) throw new Error('useRaidItems must be used within RaidItemsProvider')
    return context
}
