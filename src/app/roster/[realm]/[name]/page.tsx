import CharacterAvatar from "@/components/CharacterAvatar";
import { Tooltip } from "@/components/tooltip";
import { CharacterGear } from "@/app/roster/[realm]/[name]/components/CharacterGear";
import { CharacterTalents } from "@/app/roster/[realm]/[name]/components/CharacterTalents";
import { CharacterViewOptions } from "@/app/roster/[realm]/[name]/components/CharacterViewOptions";
import GearScore from "@/app/roster/[realm]/[name]/components/GearScore";
import { LootHistory } from "@/app/roster/[realm]/[name]/components/LootHistory";
import { StatisticsView } from "@/app/roster/[realm]/[name]/components/StatisticsView";
import { characterNameFromSlug, isForeverRealm } from "@/util/character-name";
import { wowheadDomainForRealm } from "@/util/realm-game-version";
import { GUILD_ID, GUILD_NAME } from '@/util/constants';
import moment from "moment";
import Link from "next/link";

import { Button } from "@/components/Button";
import { createAPIService, createServerApiClient } from "@/lib/api";
import { AttendanceHeatmap } from "@/app/roster/[realm]/[name]/components/AttendanceHeatmap";
import CharacterAchievements from "@/app/roster/[realm]/[name]/components/CharacterAchievements";
import CharacterProfessions from "@/app/roster/[realm]/[name]/components/CharacterProfessions";
import { CharacterLogs } from "@/app/roster/[realm]/[name]/components/CharacterLogs";
import { fetchCharacterProfessionsSpells } from "@/app/roster/[realm]/[name]/components/professions-api";
import { Achievement, MemberAchievement } from "@/types/Achievements";
import { faBan, faUserXmark } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { SupabaseClient } from "@supabase/supabase-js";
import { PageEvent } from '@/hooks/usePageEvent';
import createServerSession from '@/util/supabase/createServerSession';
import { Metadata } from "next";
import { revalidatePath } from "next/cache";
import { notFound } from "next/navigation";
import { CharacterRepository } from "@/infrastructure/roster/character.repository";
import { WarcraftLogsGateway } from "@/lib/warcraft-logs/warcraft-logs.gateway";
import { AltersView } from "./components/alters-view";

export const dynamic = 'force-dynamic'

const getPlayerClassById = (classId: number | string) => {
    const classes = {
        0: { name: 'Warrior', icon: 'https://render.worldofwarcraft.com/classic1x-eu/icons/56/classicon_warrior.jpg' },
        1: { name: 'Warrior', icon: 'https://render.worldofwarcraft.com/classic1x-eu/icons/56/classicon_warrior.jpg' },
        2: { name: 'Paladin', icon: 'https://render.worldofwarcraft.com/classic1x-eu/icons/56/classicon_paladin.jpg' },
        3: { name: 'Hunter', icon: 'https://render.worldofwarcraft.com/classic1x-eu/icons/56/classicon_hunter.jpg' },
        4: { name: 'Rogue', icon: 'https://render.worldofwarcraft.com/classic1x-eu/icons/56/classicon_rogue.jpg' },
        5: { name: 'Priest', icon: 'https://render.worldofwarcraft.com/classic1x-eu/icons/56/classicon_priest.jpg' },
        7: { name: 'Shaman', icon: 'https://render.worldofwarcraft.com/classic1x-eu/icons/56/classicon_shaman.jpg' },
        8: { name: 'Mage', icon: 'https://render.worldofwarcraft.com/classic1x-eu/icons/56/classicon_mage.jpg' },
        9: { name: 'Warlock', icon: 'https://render.worldofwarcraft.com/classic1x-eu/icons/56/classicon_warlock.jpg' },
        11: { name: 'Druid', icon: 'https://render.worldofwarcraft.com/classic1x-eu/icons/56/classicon_druid.jpg' },
    } as any

    if (typeof classId === 'string') {
        return Object.values(classes).find((c: any) => c.name.toLowerCase() === classId.toLowerCase()) || {
            name: 'Unknown',
            icon: 'https://wow.zamimg.com/images/wow/icons/large/inv_misc_questionmark.jpg'
        }
    }

    return classes[classId] || {
        name: 'Unknown',
        icon: 'https://wow.zamimg.com/images/wow/icons/large/inv_misc_questionmark.jpg'
    }
}

const findItemBySlotType = (equipment: any = [], slotType: string) => {
    const found = equipment.find((item: any) => item.slot.type === slotType) || {
        slot: { type: slotType },
        item: { id: 999999 },
        quality: { type: 'POOR', name: 'poor' },
        level: 0,
        name: 'Unknown'
    }
    return found
}

const findEquipmentBySlotTypes = (equipment: any, slots: string[]) => {
    const result = [] as any
    slots.forEach((slot) => {
        result.push(findItemBySlotType(equipment, slot))
    })

    return result
}


interface LootItem {
    characterName: string
    itemId: number
    date: string
    resetId: string
    id: string
}

interface LootGroup {
    resetId: string
    date: string
    items: LootItem[]
    reset?: RaidResetData | null
}

interface RaidResetData {
    name: string
    raid: {
        name: string
    }
}

async function fetchLootHistory(supabase: SupabaseClient, characterName: string, realmslug = 'spineshatter'): Promise<Record<string, LootGroup>> {

    const { data, error } = await supabase
        .from('ev_loot_history')
        .select('*, raid_resets!inner(realm)')
        .eq('raid_resets.realm', realmslug)
        .ilike('character', characterName)

    if (error) {
        console.error('Error fetching loot history:', error)
        return {}
    }

    const lootItems: LootItem[] = (data ?? []).map((item: any) => ({
        characterName: item.character ?? '',
        date: item.dateTime ?? '',
        resetId: item.raid_id ?? '',
        itemId: parseInt(item.itemID, 10),
        id: item.id.toString(),
    }))

    lootItems.sort((a, b) => moment(b.date).diff(moment(a.date)))

    const lootGroups = new Map<string, LootGroup>()
    lootItems.forEach(item => {
        if (!lootGroups.has(item.resetId)) {
            lootGroups.set(item.resetId, {
                resetId: item.resetId,
                date: item.date,
                items: [],
            })
        }
        lootGroups.get(item.resetId)!.items.push(item)
    })

    await Promise.all(
        [...lootGroups.values()].map(async (group) => {
            const { data: resetData, error: resetError } = await supabase
                .from('raid_resets')
                .select('name, raid:ev_raid(name)')
                .eq('id', group.resetId)
                .single()

            if (resetError) {
                console.error(`Error fetching raid reset for resetId ${group.resetId}:`, resetError)
                group.reset = null
            } else {
                // @ts-ignore
                group.reset = resetData
            }
        })
    )

    return Object.fromEntries(lootGroups.entries())
}

export async function generateMetadata({ params }: { params: Promise<{ name: string, realm: string }> }): Promise<Metadata> {
    // Fetch or compute character information here
    const { name: characterNameParam, realm: realmSlugParam } = await params

    const realmSlug = decodeURIComponent(realmSlugParam.toLowerCase());
    const characterName = decodeURIComponent(characterNameParam.toLowerCase());

    try {
        const characterInfo = await createAPIService().anon.getCharacter(realmSlug, characterName);

        return {
            title: `${characterInfo.name} - ${characterInfo.guild?.name ?? 'No Guild'} | Everlasting Vendetta`,
            description: `${characterInfo.name} is a level ${characterInfo.level} ${characterInfo.character_class?.name}. ${characterInfo.guild?.name ? `A proud member of ${characterInfo.guild.name}` : 'Not part of any guild.'
                } View gear, talents, and loot history.`,
            keywords: 'wow, world of warcraft, guild recruitment, raiding, pve, pvp, classic, tbc, burning crusade, shadowlands, lone wolf, everlasting vendetta, guild events, guild forum, season of discovery, sod',
        };
    } catch (e) {
        return {
            title: `Character Not Found | Everlasting Vendetta`,
            description: `The character ${characterName} on realm ${realmSlug} was not found. Explore other characters and guilds on Everlasting Vendetta.`,
        };
    }
}


const onSubmit = async ({
    characterId,
    isCharacterBanned,
    canBan,
    canUnban,
    characterName,
}: {
    characterId: number,
    isCharacterBanned: boolean,
    canBan: boolean,
    canUnban: boolean,
    characterName: string,

}) => {
    'use server';
    const { getSupabase } = await createServerSession();
    const supabase = await getSupabase();
    if (canBan && !isCharacterBanned) {
        const { error } = await supabase
            .from('banned_member')
            .insert({ member_id: characterId })
        if (error) {
            console.error(error)
        } else {
            console.log('Character banned', characterName, characterId)
        }
    } else if (canUnban && isCharacterBanned) {
        const { error } = await supabase
            .from('banned_member')
            .delete({
                count: 'exact'
            })
            .eq('member_id', characterId)
        if (error) {
            console.error(error)
        } else {
            console.log('Character unbanned', characterName, characterId)
        }
    }
    revalidatePath(`/roster/${characterName}`)
}

const fetchAchievements = async (supabase: SupabaseClient, characterId: number) => {

    const [{ data: achievements }, { data: achievedAchievements }] = await Promise.all([
        supabase.from('achievements').select('*').overrideTypes<Achievement[]>(),
        supabase.from('member_achievements').select('*').eq('member_id', characterId).overrideTypes<MemberAchievement[]>()
    ])

    const achieved = achievements?.filter((ach) => achievedAchievements?.find((a) => a.achievement_id === ach.id)).map((ach) => ({
        ...ach,
        earned_at: achievedAchievements?.find((a) => a.achievement_id === ach.id)?.earned_at ?? null
    }))
    const notAchieved = achievements?.filter((ach) => !achievedAchievements?.find((a) => a.achievement_id === ach.id))

    return {
        achieved,
        notAchieved,
        achievedPoints: achieved?.reduce((acc, ach) => acc + ach.points, 0) ?? 0,
    } as { achieved: Achievement[] & { earned_at?: string }, notAchieved: Achievement[], achievedPoints: number }
}


export default async function Page({ params }: { params: Promise<{ name: string, realm: string }> }) {

    const { name, realm: realmSlug } = await params

    const { accessToken, auth, getSupabase } = await createServerSession();
    const api = createServerApiClient(accessToken || null);
    const apiService = createAPIService(api);

    const allowedRealms = await apiService.realms.getAllowed()
    if (!allowedRealms.find(r => r.slug === realmSlug)) {
        return <div>Realm not allowed</div>
    }

    // Slug from the URL ("rime-fang") and the in-game name it stands for
    // ("rime fang"), used for lookups by name, which are case-insensitive.
    const characterName = decodeURIComponent(name.toLowerCase()).trim()
    const lookupName = characterNameFromSlug(realmSlug, characterName)
    // Warcraft Logs coverage of Forever is unverified, so rankings stay hidden there.
    const showRankings = !isForeverRealm(realmSlug)
    const profileResource = (resource: 'equipment' | 'specializations' | 'statistics', label: string) =>
        apiService.anon.getCharacterProfileResource(realmSlug, characterName, resource).catch((error) => {
            console.error(`Error fetching character ${resource}:`, error)
            return { error: `Error fetching character ${label}` }
        })
    const characterInfo = await (async () => {
        try {
            return await apiService.anon.getCharacter(realmSlug, characterName)
        } catch (e) {
            console.error('Error fetching character info:', e)
            return null
        }
    })();

    if (!characterInfo) {
        return notFound();
    }

    const supabase = await getSupabase();
    const characterRepository = new CharacterRepository(supabase);
    const warcraftLogsGateway = new WarcraftLogsGateway(fetch);

    const [equipment, talents, characterStatistics, lootHistory, { data: isCharacterBanned }, { data: isMemberPresent }, achievementData, attendance, alters, characterLogs] = await Promise.all([
        profileResource('equipment', 'equipment'),
        profileResource('specializations', 'talents'),
        profileResource('statistics', 'statistics'),
        fetchLootHistory(supabase, lookupName, realmSlug),
        supabase
            .from('banned_member')
            .select('id')
            .eq('member_id', characterInfo.id)
            .limit(1)
            .maybeSingle(),
        supabase.from('ev_member').select('id').eq('id', characterInfo.id).maybeSingle(),
        fetchAchievements(supabase, characterInfo.id),
        supabase.rpc('raid_attendance', { character_name: lookupName, realm_slug: realmSlug }).overrideTypes<{
            id: string,
            raid_name: string,
            raid_date: string,
            participated: boolean,
        }[]>(),
        characterRepository.findAlters(lookupName, realmSlug),
        !showRankings ? Promise.resolve(null) : warcraftLogsGateway.getCharacterLogs(realmSlug, characterName).catch((error) => {
            console.error('Error fetching Warcraft Logs rankings:', error)
            return null
        })
    ])

    const equipmentData = equipment?.equipped_items ?? []
    const group1 = findEquipmentBySlotTypes(equipmentData, ['HEAD', 'NECK', 'SHOULDER', 'BACK', 'CHEST', 'SHIRT', 'TABARD', 'WRIST'])
    const group2 = findEquipmentBySlotTypes(equipmentData, ['HANDS', 'WAIST', 'LEGS', 'FEET', 'FINGER_1', 'FINGER_2', 'TRINKET_1', 'TRINKET_2'])
    const group3 = findEquipmentBySlotTypes(equipmentData, ['MAIN_HAND', 'OFF_HAND', 'RANGED'])

    if (!characterInfo) {
        return <div>Character not found</div>
    }

    const session = await auth.getSession()
    const isGuildMember = session?.isGuildMember || false
    const canBan = !!(session?.permissions.includes('member.ban') && characterInfo.guild?.id !== GUILD_ID && isMemberPresent && !isCharacterBanned) // can ban only if not in the same guild
    const canUnban = !!(session?.permissions.includes('member.unban') && characterInfo.guild?.id !== GUILD_ID && isCharacterBanned) // can unban only if not in the same guild
    const canSeeAlters = !!(session?.roles?.includes('GUILD_MASTER') && isGuildMember)
    return (
        <>
            <PageEvent name="character_profile" metadata={{ characterName, realmSlug, className: characterInfo?.character_class?.name }} />
            <div className="relative w-full h-full flex flex-col">
                <div className="mx-auto max-w-6xl px-4 flex justify-evenly items-center h-36">
                    <div className="flex items-center gap-4 mb-4 ">
                        <div className="w-20 h-20 rounded-full overflow-hidden min-w-20">
                            <CharacterAvatar realm={realmSlug} characterName={characterInfo.name}
                                className={`rounded-full border-3  border-${characterInfo?.character_class?.name?.toLowerCase()}`} />
                        </div>
                        <div className="grid gap-1.5 w-full">
                            <h2 className="font-semibold text-lg w-full flex items-center justify-between">{characterInfo?.name}
                                <span
                                    className="text-lg text-gold font-normal hidden lg:block ml-10"> ({achievementData.achievedPoints} Points)</span>
                            </h2>
                            {characterInfo?.guild?.name ? (
                                <Link
                                    href={characterInfo?.guild?.name === GUILD_NAME ? '/roster' : `/guild/${characterInfo?.realm?.id}-${characterInfo?.guild?.id}`}
                                    className="text-sm text-gold">{`<${characterInfo?.guild?.name}>`}</Link>
                            ) : null}
                            <p className="text-sm text-muted">
                                Level {characterInfo?.level} <span
                                    className={`text-${characterInfo?.character_class?.name?.toLowerCase()} font-bold`}>{characterInfo?.character_class?.name}</span>
                            </p>
                            <p className="text-sm text-muted">Last online: <span className={`font-bold relative`}>
                                {isGuildMember ? moment(characterInfo?.last_login_timestamp).format('MMMM D HH:MM') : 'no seas porco'}
                                {!isGuildMember ? <Tooltip
                                    placement="right"
                                    showArrow
                                    content="You need to be a guild member to see this information"
                                >
                                    <span className={
                                        `absolute left-0 right-0 -top-1 -bottom-1 rounded backdrop-filter backdrop-blur backdrop-saturate-150 backdrop-contrast-50 bg-gold blur-sm`} />
                                </Tooltip> : null}
                            </span>
                            </p>
                            <GearScore realm={characterInfo.realm?.slug} character={characterName} isGuildMember={isGuildMember} />
                        </div>
                    </div>
                    <img
                        width={56}
                        height={56}
                        className={'rounded-full'}
                        alt={characterInfo.character_class?.name}
                        src={getPlayerClassById(characterInfo.character_class?.name).icon} />
                </div>
                <div className="lg:h-36 hidden lg:flex lg:flex-col">
                    <StatisticsView statistics={characterStatistics} />
                </div>
                <CharacterViewOptions
                    containerClassName={'w-full mt-4 flex-1 min-h-0 flex flex-col'}
                    innerContainerClassName={'w-full flex-1 min-h-0'}
                    items={[
                        {
                            label: 'Gear', name: 'gear', children: (
                                equipmentData.error ? <div className="p-4 text-center text-muted">Equipment service unavailable</div> :
                                    <CharacterGear
                                        domain={wowheadDomainForRealm(realmSlug)}
                                        characterName={characterName}
                                        gear={{
                                            group1,
                                            group2,
                                            group3
                                        }} />)
                        },
                        {
                            label: 'Talents', name: 'talents', children: (
                                talents.error ? <div className="p-4 text-center text-muted">Talents service unavailable</div> :
                                    <CharacterTalents
                                        characterInfo={characterInfo}
                                        talents={talents}
                                    />
                            )
                        },
                        {
                            label: 'Achievements',
                            name: 'achievements',
                            children: <CharacterAchievements {...achievementData} />
                        },
                        {
                            label: 'Loot History',
                            name: 'loot-history',
                            children: <LootHistory lootHistory={lootHistory} />
                        },
                        {
                            label: 'Raid attendance',
                            name: 'raid-attendance',
                            children: <AttendanceHeatmap attendance={Array.isArray(attendance.data) ? attendance.data : []} />
                        },
                        (showRankings ? {
                            label: 'Rankings',
                            name: 'rankings',
                            children: <CharacterLogs logs={characterLogs} />
                        } : null),
                        (canSeeAlters ?
                            {
                                label: 'Characters',
                                name: 'alters',
                                children: <AltersView
                                    name={characterName}
                                    realm={realmSlug}
                                    alters={alters}
                                />
                            } : null)
                    ].filter((item) => !!item)}
                />
                <form
                    className="absolute top-0 right-0"
                    action={async () => {
                        'use server';
                        await onSubmit({
                            characterId: characterInfo.id,
                            isCharacterBanned: !!isCharacterBanned,
                            canBan,
                            canUnban,
                            characterName
                        })
                    }}
                >
                    {(canBan && !isCharacterBanned ? (
                        <Button className="bg-red-500 text-white px-4 py-2 rounded-md boder border-red-600"
                            type="submit"
                            startContent={<FontAwesomeIcon icon={faBan} />}
                        >Ban</Button>
                    ) : (canUnban && isCharacterBanned) ? (
                        <Button className="bg-green-500 text-white px-4 py-2 rounded-md boder border-green-600"
                            type="submit"
                            startContent={<FontAwesomeIcon icon={faUserXmark} />}
                        >Unban</Button>
                    ) : null)}
                </form>
            </div>
        </>
    )
}
