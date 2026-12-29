import { NextRequest, NextResponse } from "next/server";
import createServerSession from '@/util/supabase/createServerSession';
import { registerOnRaid } from '@/lib/database/raid_resets/registerOnRaid';
import { ReservationsRepository } from '@/app/raid/[id]/soft-reserv/reservations-repository';
import { reservationViolation } from '@/app/raid/[id]/soft-reserv/reservation-rules';
import type { RaidLootItemRule } from '@/app/raid/[id]/soft-reserv/types';

const fail = (error: string, status: number) => NextResponse.json({ error }, { status })
const changed = () => fail('Character selection changed. Confirm your character to continue.', 409)
const validId = (id: unknown): id is number => typeof id === 'number' && Number.isSafeInteger(id) && id > 0

export async function POST(request: NextRequest) {
    const { resetId, itemId, characterId, forMemberId } = await request.json().catch(() => null) ?? {}
    if (typeof resetId !== 'string' || !resetId || !validId(itemId) || !validId(characterId) ||
        (forMemberId !== undefined && !validId(forMemberId))) return fail('Invalid reservation.', 400)

    const { auth, getSupabase, apiService } = await createServerSession()
    const user = await auth.getSession()
    if (!user?.id) return fail('Unauthorized', 401)
    if (forMemberId !== undefined && !user.isAdmin) return fail('Forbidden', 403)
    const character = user.selectedCharacter
    if (!character || character.id !== characterId) return changed()
    const memberId = forMemberId ?? characterId
    const db = await getSupabase()
    const { data: reset, error } = await db.from('raid_resets')
        .select('realm, status, raid_id, reservations_closed, is_reservations_allowed, raid:ev_raid(min_level)')
        .eq('id', resetId)
        .single<{ realm: string, status: string, raid_id: string, reservations_closed: boolean, is_reservations_allowed: boolean, raid: { min_level: number } }>()
    if (error || !reset?.realm || !reset.raid) return fail('Raid unavailable.', 404)
    if (!reset.is_reservations_allowed || reset.reservations_closed || reset.status === 'offline') return fail('Reservations are closed.', 403)
    if (character.realmSlug !== reset.realm || !(character.level >= reset.raid.min_level)) return changed()

    const repository = new ReservationsRepository(db)
    const [loot, participant, existing, limit, rules] = await Promise.all([
        db.from('raid_loot').select('item_id').eq('raid_id', reset.raid_id).eq('item_id', itemId).eq('is_visible', true).limit(1),
        db.from('ev_raid_participant').select('member_id').eq('raid_id', resetId).eq('member_id', memberId).limit(1),
        db.from('raid_loot_reservation').select('item_id').eq('reset_id', resetId).eq('member_id', memberId),
        repository.fetchMaxReservations(resetId, memberId),
        db.from('raid_loot_item_rules').select('*, rule:reserve_rules(*)').eq('reset_id', resetId).eq('item_id', itemId).overrideTypes<RaidLootItemRule[]>(),
    ])
    if (loot.error || participant.error || existing.error || rules.error) return fail('Could not verify reservation.', 503)
    if (!loot.data.length) return fail('Item unavailable.', 404)
    if (!participant.data.length && reset.status === 'locked') return fail('Raid is locked. Only participants can reserve.', 403)
    if (existing.data.length >= limit) return fail('Maximum reservations reached.', 422)
    if (memberId === characterId) {
        const violation = reservationViolation(rules.data, character, user.roles ?? [], existing.data.filter(row => row.item_id === itemId).length)
        if (violation) return fail(violation, 422)
    } else {
        const { data } = await db.from('ev_member').select('character').eq('id', memberId).single()
        if (data?.character?.realm?.slug !== reset.realm || !(data.character.level >= reset.raid.min_level))
            return fail('Target character is not eligible.', 422)
    }

    // The global selection may have changed in another tab during the raid checks.
    const stillSelected = async () => {
        const current = await apiService.characters.getSelected().catch(() => null)
        return current?.id === characterId && current.realm?.slug === reset.realm &&
            current.level >= reset.raid.min_level && current.selectedRole === character.selectedRole
    }
    if (!await stillSelected()) return changed()
    if (!participant.data.length && memberId === characterId) {
        if (!character.selectedRole || !character.class) return changed()
        type Details = Parameters<typeof registerOnRaid>[3]
        const result = await registerOnRaid(user.id, characterId, resetId, {
            status: 'confirmed',
            role: character.selectedRole as Details['role'],
            className: character.class.toLowerCase() as Details['className'],
        }, db)
        if (result.error) return fail(result.error.message, 422)
        if (!await stillSelected()) return changed()
    }
    const result = await repository.reserveItem(resetId, itemId, memberId)
    if (result.isError || !result.id) return fail('Unable to reserve this item. Check reservation limits.', 422)
    return NextResponse.json({ id: result.id }, { status: 201 })
}

export async function DELETE(request: NextRequest) {
    const { getSupabase, auth } = await createServerSession();
    const user = await auth.getSession()
    if (!user?.id) return fail('Unauthorized', 401)
    const supabase = await getSupabase();
    const url = new URL(request.url)
    const memberId = url.searchParams.get('memberId')
    const resetId = url.searchParams.get('resetId')
    const reservationId = url.searchParams.get('reservationId')
    if (!user.selectedCharacter || Number(memberId) !== user.selectedCharacter.id) return changed()

    if (!resetId) return fail('Reset ID is required.', 400)

    if (reservationId) {
        const { data: lootData, error: lootError } = await supabase.from('raid_loot_reservation')
            .delete()
            .eq('id', reservationId)
            .eq('reset_id', resetId)
            .eq('member_id', user.selectedCharacter.id)
            .select('id')
            .maybeSingle()

        if (lootError) {
            console.error(lootError)
            return NextResponse.json({ error: `Error deleting loot reservation ${reservationId} for member ${memberId} in reset ${resetId}` }, {
                status: 500
            })
        }

        if (!lootData) return fail('Reservation not found.', 404)
        return NextResponse.json({
            data: {
                deleted: lootData,
                memberId,
                resetId,
                reservationId
            }
        }, {
            status: 200
        })
    }

    const { data, error } = await supabase.from('raid_loot_reservation')
        .delete()
        .eq('member_id', user.selectedCharacter.id)
        .eq('reset_id', resetId)


    if (error) {
        return fail('Could not delete reservations.', 500)
    }

    return NextResponse.json({ data })
}
