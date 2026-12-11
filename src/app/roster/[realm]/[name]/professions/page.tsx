import { fetchCharacterProfessionsSpells } from "@/app/roster/[realm]/[name]/components/professions-api";
import createServerSession from '@/util/supabase/createServerSession';
import CharacterProfessions from "@/app/roster/[realm]/[name]/components/CharacterProfessions";
import CharacterAvatar from "@/components/CharacterAvatar";
import { createAPIService, createServerApiClient } from "@/lib/api";
import { notFound } from "next/navigation";

export const dynamic = 'force-dynamic'

export default async function Page({ params }: { params: Promise<{ name: string, realm: string }> }) {
    const { name, realm: realmSlug } = await params
    const characterName = decodeURIComponent(name.toLowerCase())
    const { accessToken, getSupabase } = await createServerSession();
    const apiService = createAPIService(createServerApiClient(accessToken || null));
    const characterInfo = await apiService.anon.getCharacter(realmSlug, characterName).catch((error) => {
        console.error('Error fetching character info:', error)
        return null
    })
    if (!characterInfo) {
        return notFound();
    }
    const supabase = await getSupabase();
    const professions = await fetchCharacterProfessionsSpells(supabase, characterInfo.id)


    return (
        <div className="flex w-full h-full flex-col gap-2 overflow-auto scrollbar-pill p-2">
            <div className="w-full h-28 block">
                <div className="flex items-center gap-4 mb-4 justify-center w-full">
                    <div className="w-20 h-20 rounded-full overflow-hidden min-w-20">
                        <CharacterAvatar realm={realmSlug} characterName={characterInfo.name}
                            className={`rounded-full border-3  border-${characterInfo?.character_class?.name?.toLowerCase()}`} />
                    </div>
                    <div className="grid gap-1.5 w-full">
                        <h1 className="font-semibold text-lg w-full flex items-center justify-between">{characterInfo?.name}'s professions</h1>
                        <p className="text-sm text-muted">
                            Level {characterInfo?.level} <span
                                className={`text-${characterInfo?.character_class?.name?.toLowerCase()} font-bold`}>{characterInfo?.character_class?.name}</span>
                        </p>

                    </div>
                </div>
            </div>
            <CharacterProfessions
                characterId={characterInfo.id}
                professions={professions}
                className="w-full h-full bg-wood border border-wood-100 flex gap-2 p-1 rounded-md grow min-h-0"
            />
        </div>
    )

}
