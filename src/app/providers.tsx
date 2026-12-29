'use client'
import AchievementsProvider from "@/context/AchievementsContext";
import ApplicantsContext from "@/context/ApplicantsContext";
import { ModalProvider } from "@/context/ModalProvider";
import ReactQueryProvider from "@/context/ReactQueryProvider";
import { HeroUIProvider } from "@heroui/react";
import { ThemeProvider as NextThemesProvider } from "next-themes";
import { useEffect, type ReactNode } from "react";
import { ApiHealthBanner } from "../components/api-health-banner";
import { AuthProvider } from "@/context/AuthContext";
import { SupabaseProvider } from "@/context/SupabaseContext";
import { useCharacterStore } from "../components/characterStore";
import { useRouter } from "next/navigation";
import { ToastProvider } from '@heroui/react';



function Providers({ children, hasRefreshCookie }: { children: ReactNode, hasRefreshCookie: boolean }) {
    const router = useRouter();

    useEffect(() => useCharacterStore.subscribe((state, previous) => {
        // Reservations own their refresh so switching characters preserves the draft.
        if (window.location.pathname.endsWith('/soft-reserv')) return;
        const current = state.selectedCharacter;
        const prior = previous.selectedCharacter;
        if (current?.id !== prior?.id || current?.realm.slug !== prior?.realm.slug ||
            current?.selectedRole !== prior?.selectedRole) {
            router.refresh();
        }
    }), [router]);

    return (
        <AuthProvider hasRefreshCookie={hasRefreshCookie}>
            <SupabaseProvider>
                <ReactQueryProvider>
                    <ApplicantsContext>
                        <ModalProvider>
                            <AchievementsProvider>
                                <NextThemesProvider attribute="class" defaultTheme="light">
                                    <HeroUIProvider style={{ height: "100%" }}>
                                        <ApiHealthBanner />
                                        {children}
                                        <ToastProvider placement="bottom-center" />
                                    </HeroUIProvider>
                                </NextThemesProvider>
                            </AchievementsProvider>
                        </ModalProvider>
                    </ApplicantsContext>
                </ReactQueryProvider>
            </SupabaseProvider>
        </AuthProvider>
    );
}

export default Providers;
