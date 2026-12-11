import type { WowheadDomain } from '@/util/realm-game-version'
import CharacterItem from "@/components/CharacterItem";

export function CharacterGear({ gear, domain }: {
    gear: { group1: any[], group2: any[], group3: any[] },
    characterName: string,
    domain: WowheadDomain
}) {
    const { group1, group2, group3 } = gear
    return (
        <div className="w-full flex flex-col items-center h-full p-8 overflow-auto scrollbar-pill">
            <div className="w-full flex justify-between items-center">
                <div className="flex flex-1 gap-4 flex-col">
                    {group1.map((item: any, index: number) => {
                        return <CharacterItem key={'item-' + index} item={item} domain={domain}
                        />
                    })}
                </div>

                <div className="flex flex-1 flex-col gap-4 self-baseline">
                    {group2.map((item: any, index: number) => {
                        return <CharacterItem key={'item-' + index} reverse item={item} domain={domain}
                        />
                    })}
                </div>
            </div>
            <div className="flex flex-1 gap-4">
                {group3.map((item: any, index: number) => {
                    return <CharacterItem key={'item-' + index} reverse={index === 0}
                        bottom item={item} domain={domain}
                    />
                })}
            </div>
        </div>
    )
}
