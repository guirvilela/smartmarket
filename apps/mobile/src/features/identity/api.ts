import { useQuery } from '@tanstack/react-query';

import { useApiClient, type ApiClient } from '@/lib/api';

/** Mirrors MeResponse from the API (GET /api/v1/me). */
export interface Me {
  uid: string;
  email?: string;
  emailVerified: boolean;
  signInProvider?: string;
}

export interface ApiHealth {
  status: 'UP' | 'DOWN' | 'OUT_OF_SERVICE' | 'UNKNOWN';
}

export function getMe(client: ApiClient): Promise<Me> {
  return client.get<Me>('/api/v1/me');
}

export function getApiHealth(client: ApiClient): Promise<ApiHealth> {
  return client.get<ApiHealth>('/actuator/health', { anonymous: true });
}

export const identityKeys = {
  me: ['identity', 'me'] as const,
  health: ['identity', 'health'] as const,
};

export function useMe(options: { enabled?: boolean } = {}) {
  const client = useApiClient();
  return useQuery({
    queryKey: identityKeys.me,
    queryFn: () => getMe(client),
    enabled: options.enabled ?? true,
  });
}

export function useApiHealth() {
  const client = useApiClient();
  return useQuery({
    queryKey: identityKeys.health,
    queryFn: () => getApiHealth(client),
    staleTime: 10_000,
  });
}
