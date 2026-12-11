import axios, { type AxiosInstance } from 'axios';
import { FetchCharacterOutput } from '@/hooks/api/use-fetch-character';
import { toCharacterSlug } from '@/util/character-name';

// A guild member as /wow/roster serves it: the character plus the rank the
// guild gave it in game.
export type GuildRosterMember = FetchCharacterOutput & {
  guildRank?: { id: number; name: string; isAlt: boolean };
};

export type CharacterProfileResource = 'equipment' | 'specializations' | 'statistics';

/** `realm/character-slug` segment of the API's character routes. */
const characterPath = (realmSlug: string, characterName: string) =>
  `${encodeURIComponent(realmSlug.trim().toLowerCase())}/${encodeURIComponent(toCharacterSlug(characterName))}`;

const api = axios.create({
  baseURL: process.env.NEXT_PUBLIC_EV_API_URL,
  withCredentials: true
});

let accessTokenGetter: (() => string | null) | null = null;
let sessionReady: boolean = false;

export function setAccessTokenGetter(getter: () => string | null) {
  accessTokenGetter = getter;
  sessionReady = true;
}

api.interceptors.request.use((config) => {
  const accessToken = accessTokenGetter?.() ?? process.env.NEXT_PUBLIC_EV_ANON_TOKEN!;

  if (accessToken) {
    config.headers.Authorization = `Bearer ${accessToken}`;
  }

  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;

      try {
        const res = await fetch('/api/v1/auth/refresh', {
          method: 'POST',
          credentials: 'include'
        });

        if (!res.ok) {
          throw new Error('Refresh failed');
        }

        const { accessToken: newAccessToken, redirectTo } = await res.json();

        if (redirectTo) {
          const currentPath = window.location.pathname;
          const url = new URL(redirectTo, window.location.origin);
          url.searchParams.set('redirectedFrom', currentPath);
          window.location.href = url.toString();
          return Promise.reject(new Error('Redirecting to refresh provider token'));
        }

        originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
        return api(originalRequest);
      } catch (refreshError) {
        window.location.href = '/api/v1/oauth/bnet/auth';
        return Promise.reject(refreshError);
      }
    }

    return Promise.reject(error);
  }
);

export default api;
type AvatarOutput = {
  avatarUrl: string;
  source: 'battlenet' | 'database';
  updated: boolean;
}

type ItemOutput = {
  itemIconUrl: string;
  displayId: number;
  itemDetails: {
    itemLevel: number;
    quality: {
      type: string;
      name: string;
    };
    icon: string;
    name?: string;
    type?: string;
    icons?: {
      large: string;
      medium: string;
      small: string;
    };
    level?: number;
    tooltip?: string;
    qualityName?: string;
  };
}

type GearScoreOutput = {
  success: boolean;
  data: [{ characterName: string; score: number; color: string; hash: string; isFullEnchanted: boolean }];
}

type UserCharactersOutput = {
  id: string;
  name: string;
  realm: {
    id: number;
    name: string;
    slug: string;
  };
  level: number;
  character_class: {
    id: number;
    name: string;
  };
  playable_class: {
    id: number;
    name: string;
  };
  avatar: string;
  guild?: {
    id: string;
    name: string;
  };
}[];

export type PredictionMarketStatus = 'DRAFT' | 'OPEN' | 'LOCKED' | 'RESOLVED' | 'CANCELLED';
export type PredictionMarketType = 'YES_NO' | 'MULTIPLE_CHOICE' | 'NUMERIC_RANGE';
export type PredictionPledgeStatus = 'ACTIVE' | 'CANCELLED' | 'WON' | 'LOST' | 'REFUNDED';

export type EvxWallet = {
  id: string;
  userId: string;
  balance: number;
  createdAt: string;
  updatedAt: string;
};

export type EvxLeaderboardEntry = {
  rank: number;
  userId: string;
  walletId: string;
  selectedCharacterName: string | null;
  selectedCharacterAvatar: string | null;
  balance: number;
  totalPledged: number;
  activePledged: number;
  totalWon: number;
  totalLost: number;
  totalRefunded: number;
  netProfit: number;
  marketsWon: number;
  marketsLost: number;
  pledgeCount: number;
};

export type PredictionOutcomeStats = {
  id: string;
  marketId: string;
  label: string;
  sortOrder: number;
  createdAt: string;
  totalPledged: number;
  pledgeCount: number;
  impliedProbability: number;
};

export type PredictionPledgeDetails = {
  id: string;
  marketId: string;
  outcomeId: string;
  walletId: string;
  userId: string;
  amount: number;
  status: PredictionPledgeStatus;
  createdAt: string;
  updatedAt: string;
  marketTitle: string;
  marketStatus: PredictionMarketStatus;
  outcomeLabel: string;
};

export type PredictionMarketDetails = {
  id: string;
  resetId: string | null;
  title: string;
  description: string | null;
  status: PredictionMarketStatus;
  closesAt: string;
  resolvedOutcomeId: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  type: PredictionMarketType;
  totalPool: number;
  pledgeCount: number;
  outcomes: PredictionOutcomeStats[];
  pledges: PredictionPledgeDetails[];
};

export type CreatePredictionMarketInput = {
  resetId?: string | null;
  title: string;
  description?: string | null;
  closesAt: string;
  type: PredictionMarketType;
  outcomes?: string[];
};

export type CreatePredictionPledgeInput = {
  outcomeId: string;
  amount: number;
};

export type EvxPledgeResponse = {
  id: string;
  marketId: string;
  outcomeId: string;
  walletId: string;
  amount: number;
  status: PredictionPledgeStatus;
  createdAt: string;
  updatedAt: string;
  walletBalanceAfter: number;
};

export type RaidParticipantRrsScore = {
  characterName: string;
  realmSlug: string;
  isPriorityRole: boolean;
  isAlter: boolean;
  isFullEnchanted: boolean;
  coverageScore: number;
  weightedWeeklyScore: number;
  finalRecentReliability: number;
  opportunitiesConsidered: number;
  weeksConsidered: number;
  weeksSinceAccountCreation: number;
  rrs: number;
  multipliers: {
    fullEnchant: number;
    priorityRole: number;
    alter: number;
    signupTiming: number;
  };
  reliabilityAdjustment: {
    observedReliability: number;
    neutralReliability: number;
    confidence: number;
    neutralWeight: number;
    effectiveReliability: number;
    weeksConsidered: number;
    fullConfidenceAfterWeeks: number;
  };
}

export type StoredSelectedCharacter = {
  id: number,
  name: string,
  realm: { slug: string, name: string },
  level: number,
  playable_class: { name: string },
  character_class: { name: string },
  guild: { id: number, name: string },
  avatar: string,
  last_login_timestamp: number,
  faction: string,
  selectedRole?: string
}

export type RaidResetRrsOutput = {
  resetId: string;
  participantScores: RaidParticipantRrsScore[];
  request_id: string;
}

export function createServerApiClient(accessToken: string | null) {
  const serverApi = axios.create({
    baseURL: process.env.NEXT_PUBLIC_EV_API_URL,
    withCredentials: true,
    headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : { Authorization: `Bearer ${process.env.NEXT_PUBLIC_EV_ANON_TOKEN!}` },
  });

  return serverApi;
}

function cleanObject<T extends object>(obj: T): Partial<T> {
  const cleaned: Partial<T> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value !== undefined && value !== null) {
      cleaned[key as keyof T] = value;
    }
  }
  return cleaned;
}

export interface APIServicePort {
  anon: {
    getCharacterAvatar: (realmSlug: string, characterName: string) => Promise<AvatarOutput>;
    getItem: (itemId: number, options?: { force?: boolean }) => Promise<ItemOutput>;
    gearScore: (characters: { name: string; realm: string }[], force?: boolean) => Promise<GearScoreOutput>;
    getCharacter: (realmSlug: string, characterName: string) => Promise<FetchCharacterOutput>;
    getGuildRoster: () => Promise<GuildRosterMember[]>;
    getCharacterProfileResource: (realmSlug: string, characterName: string, resource: CharacterProfileResource) => Promise<any>;
    getCharacterEquipment: (realmSlug: string, characterName: string) => Promise<{
      characterName: string;
      equippedItems: {
        id: number;
        inventoryType: string;
        isEnchanted: boolean;
        qualityType: string;
        fetchUrl: string;
        icon: string;
        name: string;
        level: number;
        quality: {
          type: string;
          name: string;
        };
        tooltip: string;
        displayId: number;
        itemLevel: number;
        gems: {
          id: number;
          itemId: number;
          displayString: string;
          fetchUrl: string;
        }[];
      }[];
    }>;
  };
  auth: {
    getMyProfile: () => Promise<{ members: any, accounts: any }>;
    getUserCharacters: (realmSlug: string) => Promise<UserCharactersOutput>;
  };
  realms: {
    getAllowed: () => Promise<{ id: number, name: string, slug: string }[]>;
  };
  characters: {
    link: (characterName: string, realmSlug: string) => Promise<any>;
    setSelected: (characterId: number, character: Record<string, any>) => Promise<void>;
    getSelected: () => Promise<StoredSelectedCharacter | null>;
  };
  raids: {
    getResetRrs: (resetId: string) => Promise<RaidResetRrsOutput>;
    addItem: ({ raidId, itemId, bossName }: { raidId: string, itemId: number, bossName: string | undefined }) => Promise<{
      item: {
        id: number;
        name: string;
      }
      raidId: string;
      request_id: string;
    }>;
  };
  analytics: {
    sendEvent: (params: {
      event_name: string;
      event_type?: string;
      page_url?: string;
      page_path?: string;
      referrer?: string;
      metadata?: Record<string, any>;
    }) => Promise<void>;
  };
  discord: {
    getSelectedCharacter: (discordId: string) => Promise<{ character: { name: string, id: string, avatar: string, character_class: { name: string } } } | null>;
  };
  evx: {
    getMyWallet: () => Promise<EvxWallet>;
    getWallets: () => Promise<EvxWallet[]>;
    getLeaderboard: () => Promise<EvxLeaderboardEntry[]>;
    getMarkets: () => Promise<PredictionMarketDetails[]>;
    getMarket: (marketId: string) => Promise<PredictionMarketDetails>;
    createMarket: (input: CreatePredictionMarketInput) => Promise<PredictionMarketDetails>;
    openMarket: (marketId: string) => Promise<PredictionMarketDetails>;
    createPledge: (marketId: string, input: CreatePredictionPledgeInput) => Promise<EvxPledgeResponse>;
    getMyPledges: () => Promise<PredictionPledgeDetails[]>;
    finalizeMarket: (marketId: string, resolvedOutcomeId: string) => Promise<PredictionMarketDetails>;
    cancelMarket: (marketId: string) => Promise<PredictionMarketDetails>;
  };
}

export const createAPIService = (_api: AxiosInstance = api): APIServicePort => {
  const shouldWaitForClientSession = _api === api;

  return ({
  anon: {
    getCharacterAvatar: async (realmSlug: string, characterName: string): Promise<AvatarOutput> => {
      try {
        const { data } = await _api.get(`/wow/character/avatar/${characterPath(realmSlug, characterName)}`);
        return data;
      } catch (error) {
        console.error('Error fetching character avatar:', error);
        throw error;
      }
    },
    getItem: async (itemId: number, options: { force?: boolean } = {}): Promise<ItemOutput> => {
      try {
        const queryParams = options.force ? `?force=true` : '';
        const { data } = await _api.get(`/wow/item/${itemId}${queryParams}`);
        return data;
      } catch (error) {
        console.error('Error fetching item:', error);
        throw error;
      }
    },
    gearScore: async (characters: { name: string; realm: string }[], force: boolean | undefined): Promise<GearScoreOutput> => {
      try {
        const { data } = await _api.post(`/gearscore`, { characters, forceRefresh: !!force });
        return data;
      } catch (error) {
        console.error('Error fetching gear score:', error);
        throw error;
      }
    },

    getCharacter: async (realmSlug: string, characterName: string) => {
      try {
        const { data } = await _api.get(`/wow/character/${characterPath(realmSlug, characterName)}`);
        return data?.character as FetchCharacterOutput;
      } catch (error) {
        console.error('Error fetching character:', error, realmSlug, characterName);
        throw error;
      }
    },

    getGuildRoster: async () => {
      try {
        const { data } = await _api.get(`/wow/roster`);
        return data.roster as GuildRosterMember[];
      } catch (error) {
        console.error('Error fetching guild roster:', error);
        throw error;
      }
    },
    // Blizzard character resources (equipment, specializations, statistics) as
    // Blizzard sends them, served by the API so the frontend never calls Blizzard.
    getCharacterProfileResource: async (realmSlug: string, characterName: string, resource: CharacterProfileResource) => {
      const { data } = await _api.get(`/wow/character/${characterPath(realmSlug, characterName)}/profile/${resource}`);
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { request_id, ...body } = data ?? {};
      return body;
    },
    getCharacterEquipment: async (realmSlug: string, characterName: string): Promise<{
      characterName: string;
      equippedItems: {
        id: number;
        inventoryType: string;
        isEnchanted: boolean;
        qualityType: string;
        fetchUrl: string;
        icon: string;
        name: string;
        level: number;
        quality: {
          type: string;
          name: string;
        };
        tooltip: string;
        displayId: number;
        itemLevel: number;
        gems: {
          id: number;
          itemId: number;
          displayString: string;
          fetchUrl: string;
        }[];
      }[];
    }> => {
      try {
        const { data } = await _api.get(`/wow/character/${characterPath(realmSlug, characterName)}/equipment`);
        return data;
      } catch (error) {
        console.error('Error fetching character equipment:', error);
        throw error;
      }
    },
  },
  auth: {
    getMyProfile: (async (): Promise<{ members: any, accounts: any }> => {
      if (shouldWaitForClientSession && !sessionReady) {
        return { members: [], accounts: [] };
      }
      try {
        const { data } = await _api.get(`/auth/my-profile`);
        return data;
      } catch (error) {
        console.error('Error fetching my profile:', error);
        throw error;
      }
    }).bind(this),
    getUserCharacters: async (realmSlug: string): Promise<UserCharactersOutput> => {
      if (shouldWaitForClientSession && !sessionReady) {
        return [];
      }
      try {
        const { data } = await _api.get(`/user/characters?realmSlug=${realmSlug}`);
        return data;
      } catch (error) {
        console.error('Error fetching user characters:', error);
        throw error;
      }
    }
  },
  realms: {
    getAllowed: async (): Promise<{ id: number, name: string, slug: string }[]> => {
      try {
        const { data } = await _api.get(`/realms/allowed`);
        return data.realms;
      } catch (error) {
        console.error('Error fetching allowed realms:', error);
        throw error;
      }
    }
  },
  characters: {
    link: async (characterName: string, realmSlug: string) => {
      if (shouldWaitForClientSession && !sessionReady) {
        throw new Error('Session not ready');
      }
      try {
        const { data } = await _api.post(`/auth/characters/link`, { characterName, realmSlug });
        return data;
      } catch (error) {
        console.error('Error linking character:', error);
        throw error;
      }
    },
    setSelected: async (characterId: number, character: Record<string, any>) => {
      if (shouldWaitForClientSession && !sessionReady) {
        return;
      }
      try {
        const { data } = await _api.post(`/auth/characters/select`, { characterId, character });
        return data;
      } catch (error) {
        console.error('Error setting selected character:', error);
        return null; // Return null if there's an error setting the selected character
      }
    },
    getSelected: async (): Promise<StoredSelectedCharacter | null> => {
      if (shouldWaitForClientSession && !sessionReady) {
        return null;
      }
      try {
        const { data } = await _api.get(`/auth/characters/selected`);
        return data;
      } catch (error: any) {
        console.error('Error fetching selected character:', error.code, error.message);
        return null; // Return null if there's an error fetching the selected character
      }
    },
  },
  raids: {
    getResetRrs: async (resetId: string): Promise<RaidResetRrsOutput> => {
      try {
        const { data } = await _api.post(`/reset/${resetId}/rrs`);
        return data;
      } catch (error) {
        console.error('Error fetching raid reset RRS:', error);
        throw error;
      }
    },
    addItem: async ({ raidId, itemId, bossName }: { raidId: string, itemId: number, bossName: string | undefined }): Promise<{
      item: {
        id: number;
        name: string;
      }
      raidId: string;
      request_id: string;
    }> => {
      if (shouldWaitForClientSession && !sessionReady) {
        throw new Error('Session not ready');
      }
      try {
        const { data } = await _api.post(`/raids/item`, { itemId, bossName, raidId });
        return data;
      } catch (error) {
        console.error('Error adding item to raid:', error);
        throw error;
      }
    }
  },
  analytics: {
    sendEvent: async ({
      event_name,
      event_type,
      page_url,
      page_path,
      referrer,
      metadata,
    }: {
      event_name: string;
      event_type?: string;
      page_url?: string;
      page_path?: string;
      referrer?: string;
      metadata?: Record<string, any>;
    }) => {
      try {
        await _api.post(`/analytics/send`, {
          event_name,
          event_type,
          page_url,
          page_path,
          referrer,
          metadata,
        });
      } catch (error) {
        console.error('Error sending analytics event:', error);
        // Don't throw error to avoid breaking user experience if analytics fails
      }
    }
  },
  discord: {
    getSelectedCharacter: async (discordId: string): Promise<{ character: { name: string, id: string, avatar: string, character_class: { name: string } } } | null> => {
      try {
        const { data } = await _api.get(`/discord/${discordId}/selected-character`);
        return data;
      } catch (error: any) {
        console.error('Error fetching selected character for Discord:', error.code, error.message);
        throw error;
      }
    }
  },
  evx: {
    getMyWallet: async (): Promise<EvxWallet> => {
      const { data } = await _api.post('/evx/wallets/me');
      return data.wallet;
    },
    getWallets: async (): Promise<EvxWallet[]> => {
      const { data } = await _api.get('/evx/wallets');
      return data.wallets;
    },
    getLeaderboard: async (): Promise<EvxLeaderboardEntry[]> => {
      const { data } = await _api.get('/evx/leaderboard');
      return data.leaderboard ?? data.entries ?? [];
    },
    getMarkets: async (): Promise<PredictionMarketDetails[]> => {
      const { data } = await _api.get('/evx/markets');
      return data.markets;
    },
    getMarket: async (marketId: string): Promise<PredictionMarketDetails> => {
      const { data } = await _api.get(`/evx/markets/${marketId}`);
      return data.market;
    },
    createMarket: async (input: CreatePredictionMarketInput): Promise<PredictionMarketDetails> => {

      const { data } = await _api.post('/evx/markets', cleanObject(input));
      return data.market;
    },
    openMarket: async (marketId: string): Promise<PredictionMarketDetails> => {
      const { data } = await _api.patch(`/evx/markets/${marketId}/open`);
      return data.market;
    },
    createPledge: async (marketId: string, input: CreatePredictionPledgeInput): Promise<EvxPledgeResponse> => {
      const { data } = await _api.post(`/evx/markets/${marketId}/pledges`, cleanObject(input));
      return data.pledge;
    },
    getMyPledges: async (): Promise<PredictionPledgeDetails[]> => {
      const { data } = await _api.get('/evx/pledges/me');
      return data.pledges;
    },
    finalizeMarket: async (marketId: string, resolvedOutcomeId: string): Promise<PredictionMarketDetails> => {
      const { data } = await _api.post(`/evx/markets/${marketId}/finalize`, { resolvedOutcomeId });
      return data.market;
    },
    cancelMarket: async (marketId: string): Promise<PredictionMarketDetails> => {
      const { data } = await _api.post(`/evx/markets/${marketId}/cancel`);
      return data.market;
    }
  }
  });
};
