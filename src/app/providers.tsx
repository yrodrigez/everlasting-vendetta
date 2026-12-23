'use client'
import AchievementsProvider from "@/context/AchievementsContext";
import ApplicantsContext from "@/context/ApplicantsContext";
import { ModalProvider } from "@/context/ModalProvider";
import ReactQueryProvider from "@/context/ReactQueryProvider";
import { HeroUIProvider } from "@heroui/react";
import { ThemeProvider as NextThemesProvider } from "next-themes";
import { useEffect, useRef, type ReactNode } from "react";
import { ApiHealthBanner } from "../components/api-health-banner";
import { AuthProvider } from "@/context/AuthContext";
import { SupabaseProvider } from "@/context/SupabaseContext";
import { useCharacterStore } from "../components/characterStore";
import { useRouter } from "next/navigation";


function Providers({ children }: { children: ReactNode, didSsrRefresh?: boolean, ssrRefreshedAt?: number }) {
    const selectedCharacter = useCharacterStore(state => state.selectedCharacter);
    const router = useRouter();
    const isFirstRender = useRef(true);

    useEffect(() => {
        if (isFirstRender.current) {
            isFirstRender.current = false;
            return;
        }

        // The reservation flow owns its refresh so a realm change cannot unmount the draft.
        if (!window.location.pathname.endsWith('/soft-reserv')) router.refresh();
    }, [selectedCharacter?.id, selectedCharacter?.realm.slug, selectedCharacter?.selectedRole, router]);

    return (
        <AuthProvider>
            <SupabaseProvider>
                <ReactQueryProvider>
                    <ApplicantsContext>
                        <ModalProvider>
                            <AchievementsProvider>
                                <NextThemesProvider attribute="class" defaultTheme="light">
                                    <HeroUIProvider style={{ height: "100%" }}>
                                        <ApiHealthBanner />
                                        {children}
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
