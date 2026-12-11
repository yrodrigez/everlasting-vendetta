'use client'

import { Button } from "@/components/Button";
import { useCallback, useEffect, useState } from "react";

import { useRouter } from "next/navigation";
import { useShallow } from "zustand/react/shallow";
import { useCharacterStore } from "@/components/characterStore";
import { useSupabase, safeChannel } from "@/context/SupabaseContext";
import { toast } from "@/components/toast";

export default function ParticipateButton({ sound, children, eventId }: {
    sound: string,
    children: string,
    eventId?: number
}) {
    const supabase = useSupabase();

    const selectedCharacter = useCharacterStore(useShallow(state => state.selectedCharacter));
    const router = useRouter();
    const [isLoading, setIsLoading] = useState(false);

    const participate = useCallback(() => {
        if (!selectedCharacter || !eventId || !supabase) return;
        setIsLoading(true);
        supabase.from('guild_events_participants').insert({
            event_id: eventId,
            member_id: selectedCharacter.id,
            position: selectedCharacter.name === 'Felsargon' ? 1 : 999,
        }).then(({ error }: { error?: any }) => {
            if (error) {
                console.error(error);
                toast.error({
                    title: 'Error',
                    description: 'Failed to participate in event'
                });
            } else {
                const audio = new Audio(sound);
                audio.load();
                audio.play();
            }
            setTimeout(() => {
                setIsLoading(false);
            }, 2000)
        })
    }, [supabase, selectedCharacter]);

    useEffect(() => {
        if (!supabase) return;

        const channel = safeChannel(supabase, `guild_events_participants_channel`)
            .on('postgres_changes', {
                event: '*',
                schema: 'public',
                table: 'guild_events_participants',
            }, async () => {
                router.refresh()
            }).subscribe()
        return () => {
            supabase?.removeChannel(channel)
        }
    }, [supabase, router]);

    return (
        <Button
            isLoading={!selectedCharacter || !eventId || !supabase || isLoading}
            isDisabled={!selectedCharacter || !eventId || !supabase}
            onPress={() => participate()} className="text-gold">
            {children}
        </Button>
    )
}
