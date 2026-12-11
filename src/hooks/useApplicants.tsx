'use client'
import { Button } from "@/components/Button";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { useAuth } from "@/context/AuthContext";
import { useShallow } from "zustand/react/shallow";
import { useCharacterStore } from '@/components/characterStore';
import { useSupabase, safeChannel } from "@/context/SupabaseContext";
import { useAudio } from '@/hooks/use-audio';
import { toast } from "@/components/toast";


export default function useApplicants() {
    const { user } = useAuth();
    const supabase = useSupabase();

    const selectedCharacter = useCharacterStore(useShallow(state => state.selectedCharacter));
    const router = useRouter();
    const [applyCount, setApplyCount] = useState(0)

    const notificationSound = useAudio('/sounds/notification.ogg')

    useEffect(() => {
        if (!supabase) return;

        const channel = safeChannel(supabase, `applications`)
            .on('postgres_changes', {
                event: 'INSERT',
                schema: 'public',
                table: 'ev_application',
            }, async () => {
                toast.success({
                    title: 'New application received!',
                    description: (
                        <div
                            className="flex gap-2 items-center bg-wood border border-gold p-4 rounded-lg text-default glow-animation">
                            <div>Someone has applied!</div>
                            <Button as="a" href={'/apply/list'} size="sm">Review</Button>
                        </div>
                    ),
                    duration: null,
                })
                notificationSound.play().then(() => {
                    router.refresh()
                }).catch(console.error)
            }).subscribe()

        return () => {
            supabase.removeChannel(channel)
        }
    }, [supabase, selectedCharacter, selectedCharacter?.id]);

    const { data: applicants } = useQuery({
        queryKey: ['applicants'],
        queryFn: async () => {
            if (!supabase) return
            const {
                data,
                error
            } = await supabase.from('ev_application').select('created_at, id')
                .is('reviewed_by', null)
                .returns<{
                    created_at: string,
                    id: string,
                    name: string,
                    message: string,
                    class: string,
                    role: string,
                    status: string,
                    reviewer: { character: { name: string, avatar: string } }
                }[]>()
            if (error) {
                throw error
            }
            setApplyCount(() => data?.length ?? 0)
            return data
        },
        enabled: !!supabase,
    })

    useEffect(() => {
        if (!applicants || !localStorage) return
        const shownApplicants = JSON.parse(localStorage?.getItem('shownApplicants') ?? '[]')
        const newApplicants = applicants.filter((x: any) => !shownApplicants.includes(x.id))

        if (newApplicants.length > 0) {
            toast.success({
                title: 'New application received!',
                description: (
                    <div
                        className="flex gap-2 items-center bg-wood border border-gold rounded-lg text-default glow-animation p-4">
                        <div>
                            {newApplicants.length} new applicant{newApplicants.length > 1 ? 's' : ''}!
                        </div>
                        <Link href={'/apply/list'}>
                            <Button
                                as="a"
                                href={'/apply/list'}
                                size="sm">Review</Button>
                        </Link>
                    </div>
                ),
                duration: null,
            })
            localStorage.setItem('shownApplicants', JSON.stringify([...shownApplicants, ...newApplicants.map((x: any) => x.id)]))
            notificationSound.play().catch(console.error)
        }
    }, [applicants]);

    return {
        applyCount,
        canReadApplications: (user?.permissions?.includes('applications.read')),
        applicants
    }
}
