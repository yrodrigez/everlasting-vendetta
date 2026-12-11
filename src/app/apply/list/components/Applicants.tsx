'use client'
import { getClassIcon, getRoleIcon } from "@/app/apply/components/utils";
import { toCharacterSlug } from '@/util/character-name';
import { Button } from "@/components/Button";
import { useCharacterStore } from "@/components/characterStore";
import GearScore from "@/components/GearScore";
import api from "@/lib/api";
import { createRosterMemberRoute } from "@/util/create-roster-member-route";
import { useSupabase, safeChannel } from "@/context/SupabaseContext";
import { faCheck, faTrash } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { Chip, Table, TableBody, TableCell, TableColumn, TableHeader, TableRow, Tooltip } from "@heroui/react";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import React, { useCallback, useEffect } from "react";
import { useShallow } from "zustand/react/shallow";

export function Applicants({ applicants }: {
    applicants: {
        created_at: string,
        id: string,
        name: string,
        message: string,
        class: string,
        role: string,
        status: string,
        reviewer: any
        realm: string
    }[]
}) {
    const supabase = useSupabase();

    const selectedCharacter = useCharacterStore(useShallow(state => state.selectedCharacter));
    const columns = [
        { name: 'Name', uid: 'name' },
        { name: 'Role', uid: 'role' },
        { name: 'Gear Score', uid: 'gearScore' },
        { name: 'Status', uid: 'status' },
        { name: 'Message', uid: 'message' },
        { name: 'Reviewer', uid: 'reviewer' },
        { name: 'Review', uid: 'review' },
    ]

    const { data: withAvatar = [] } = useQuery({
        queryKey: ['applications', 'get'],
        queryFn: async () => {
            return await Promise.all(applicants.map(async (x) => {
                try {
                    const { data } = await api.get(`/wow/character/avatar/${x.realm ?? 'living-flame'}/${encodeURIComponent(toCharacterSlug(x.name))}`);

                    return {
                        ...x,
                        avatar: data.avatarUrl || '/avatar-anon.png'
                    }
                } catch {
                    return {
                        ...x,
                        avatar: '/avatar-anon.png'
                    }
                }
            }))
        },
    })
    const router = useRouter()
    useEffect(() => {
        if (!supabase) return;

        const channel = safeChannel(supabase, `applications_page`)
            .on('postgres_changes', {
                event: '*',
                schema: 'public',
                table: 'ev_application',
            }, async () => {
                router.refresh()
            }).subscribe()

        return () => {
            supabase.removeChannel(channel)
        }
    }, [supabase])

    const review = useCallback(async (id: string, status: string) => {
        if (!supabase || !selectedCharacter) return;
        await supabase.from('ev_application')
            .update({
                status,
                reviewed_by: selectedCharacter.id
            })
            .eq('id', id)

        router.refresh()
    }, [supabase, selectedCharacter])


    const renderCell = useCallback((registration: any, columnKey: React.Key) => {
        const { name, message, className, role, status, reviewer, avatar, id, realm } = registration;

        switch (columnKey) {
            case "name":
                return (
                    <Link
                        href={createRosterMemberRoute(name, realm)}
                        target={'_blank'}
                    >
                        <div className="flex flex-row items-center gap-2">
                            <div className="relative overflow-visible">
                                <img
                                    alt="User avatar"
                                    width={24}
                                    height={24}
                                    className={`w-8 h-8 rounded-full border border-gold`}
                                    src={avatar}
                                />

                            </div>
                            <div className="flex items-center">
                                <h5 className="text-gold font-bold mr-2">{name}</h5>
                            </div>
                        </div>
                    </Link>
                )
                    ;
            case "role":

                return (
                    <div className="flex gap-2">
                        <img
                            className="w-6 h-6 rounded-full border border-gold"
                            src={getClassIcon(className)}
                            alt={className}
                        />

                        <img
                            className="w-6 h-6 rounded-full border border-gold"
                            src={getRoleIcon(role)}
                            alt={role}
                        />

                    </div>
                );

            case "status":
                if (status) {
                    const color = ((status: string) => {
                        switch (status) {
                            case 'accepted':
                                return 'success'
                            case 'declined':
                                return 'danger'
                            default:
                                return 'warning'
                        }
                    })(status);
                    return (
                        <Chip className={`capitalize text-${color || 'default'}`} color={color}
                            size="sm"
                            variant="flat">
                            {status}
                        </Chip>
                    );
                }
                return (
                    <Chip color={'warning'} size="sm" variant="flat" className="text-warning">
                        Pending
                    </Chip>
                );

            case "message":
                return (
                    <Tooltip
                        content={message}
                        placement="top"
                        showArrow
                        className="border border-wood-100 max-w-48"
                    >
                        <div className="truncate w-32">
                            {message}
                        </div>
                    </Tooltip>
                );

            case "reviewer":
                if (reviewer) {
                    return (
                        <div className="flex flex-row items-center gap-2">
                            <div className="relative overflow-visible">
                                <img
                                    alt="User avatar"
                                    width={24}
                                    height={24}
                                    className={`w-8 h-8 rounded-full border border-gold`}
                                    src={reviewer.avatar}
                                />
                            </div>
                            <div className="flex items-center">
                                <h5 className="text-gold font-bold mr-2">{reviewer.name}</h5>
                            </div>
                        </div>
                    )
                }
                return <>None</>;

            case "gearScore":
                return (
                    <GearScore characterName={name} realm={realm} />
                );

            case "review":
                if (!supabase || !selectedCharacter) return <>Loading...</>
                return (
                    <div className="flex flex-row items-center gap-2">
                        <Button
                            isIconOnly={true}
                            aria-label={`Accept application from ${name}`}
                            className="text-white"
                            isDisabled={!!reviewer}
                            color={'success'}
                            size={'sm'}
                            onPress={() => {
                                review(id, 'accepted')
                            }}
                        >
                            <FontAwesomeIcon icon={faCheck} />
                        </Button>
                        <Button
                            isIconOnly={true}
                            aria-label={`Decline application from ${name}`}
                            className="text-white"
                            color={'danger'}
                            size={'sm'}
                            isDisabled={!!reviewer}
                            onPress={() => {
                                review(id, 'declined')
                            }}
                        >
                            <FontAwesomeIcon icon={faTrash} />
                        </Button>
                    </div>
                );

            default:
                return <></>;
        }
    }, [selectedCharacter, supabase]);


    return (
        <Table
            classNames={{
                th: 'relative',
                wrapper: "border border-wood-100 scrollbar-pill",
            }}
            className="w-full h-full flex flex-col gap-2 scrollbar-pill overflow-auto"
            isHeaderSticky
            topContentPlacement="outside"
        >
            <TableHeader
                className="shadow-gold shadow"
                columns={columns}>
                {(column) => (
                    <TableColumn key={column.uid} align={"start"}>
                        <div className="border-y border-moss-100 absolute h-full w-full top-0 left-0 inline-block" />
                        {column.name}
                    </TableColumn>
                )}
            </TableHeader>
            <TableBody
                className="scrollbar-pill"
                emptyContent={"No one applied yet."}
                items={withAvatar
                    ?.sort((a: any, b: any) => {
                        const aCreated = new Date(a.created_at)
                        const bCreated = new Date(b.created_at)
                        return bCreated.getTime() - aCreated.getTime()
                    }).map((x: any, index) => {
                        return {
                            ...x,
                            position: index + 1
                        }
                    })}>
                {(item: any) => {
                    return (
                        <TableRow
                            key={item.id}>
                            {(columnKey) => <TableCell>{renderCell(item, columnKey)}</TableCell>}
                        </TableRow>
                    )
                }}
            </TableBody>
        </Table>
    )
}
