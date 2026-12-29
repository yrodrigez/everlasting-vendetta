import { useQuery, useQueryClient } from "@tanstack/react-query";
import api from "@/lib/api";
import { useAuth } from '@/context/AuthContext';

export function useUserCharacters() {
    const { user } = useAuth();
    const { data, error, isLoading, refetch } = useQuery({
        queryKey: ['userCharacters', 'linked', user?.id],
        enabled: !!user?.id,
        staleTime: 0,
        queryFn: async () => {
            const { data } = await api.get('/auth/characters/linked');
            return data.linkedCharacters.map((char: any) => char.character);
        },
    });

    return { characters: data, error, isLoading, refetch };
}

export function useInvalidateUserCharacters() {
    const queryClient = useQueryClient();
    return () => {
        queryClient.invalidateQueries({ queryKey: ['userCharacters'] });
    };
}
