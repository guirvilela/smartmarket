import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuthSession } from '@/features/auth/auth-session';
import { requireSupabase } from '@/lib/supabase/client';
import type { HouseholdRow, HouseholdSummary, ProfileRow } from '@/lib/supabase/types';
import { fromPostgrestError } from '@/lib/supabase/errors';

export interface HouseholdMembership {
  household: HouseholdRow;
  role: 'owner' | 'member';
  joinedAt: string;
}

export interface HouseholdMember {
  userId: string;
  role: 'owner' | 'member';
  joinedAt: string;
  profile: Pick<ProfileRow, 'id' | 'display_name'> | null;
}

export const householdKeys = {
  all: ['households'] as const,
  memberships: (userId: string) => ['households', 'memberships', userId] as const,
  members: (householdId: string) => ['households', householdId, 'members'] as const,
  summary: (householdId: string) => ['households', householdId, 'summary'] as const,
  profile: (userId: string) => ['profiles', userId] as const,
};

interface MembershipRow {
  role: 'owner' | 'member';
  joined_at: string;
  households: HouseholdRow | null;
}

/** Households the signed-in user belongs to, oldest first. The first one is the active household. */
export function useMemberships() {
  const { user } = useAuthSession();
  const userId = user?.id ?? '';
  return useQuery({
    queryKey: householdKeys.memberships(userId),
    enabled: userId.length > 0,
    queryFn: async (): Promise<HouseholdMembership[]> => {
      const { data, error } = await requireSupabase()
        .from('household_members')
        .select('role, joined_at, households(*)')
        .eq('user_id', userId)
        .order('joined_at', { ascending: true })
        .overrideTypes<MembershipRow[], { merge: false }>();
      if (error) throw fromPostgrestError(error);
      return data
        .filter((row) => row.households !== null)
        .map((row) => ({
          household: row.households as HouseholdRow,
          role: row.role,
          joinedAt: row.joined_at,
        }));
    },
  });
}

export function useCurrentHousehold() {
  const memberships = useMemberships();
  return { ...memberships, household: memberships.data?.[0]?.household ?? null };
}

export function useProfile() {
  const { user } = useAuthSession();
  const userId = user?.id ?? '';
  return useQuery({
    queryKey: householdKeys.profile(userId),
    enabled: userId.length > 0,
    queryFn: async (): Promise<ProfileRow | null> => {
      const { data, error } = await requireSupabase()
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .maybeSingle();
      if (error) throw fromPostgrestError(error);
      return data;
    },
  });
}

export function useHouseholdSummary(householdId: string | null) {
  return useQuery({
    queryKey: householdKeys.summary(householdId ?? ''),
    enabled: householdId !== null,
    queryFn: async (): Promise<HouseholdSummary | null> => {
      const { data, error } = await requireSupabase().rpc('household_summary', {
        p_household_id: householdId!,
      });
      if (error) throw fromPostgrestError(error);
      return (data as HouseholdSummary | null) ?? null;
    },
  });
}

interface MemberRow {
  user_id: string;
  role: 'owner' | 'member';
  joined_at: string;
  profiles: Pick<ProfileRow, 'id' | 'display_name'> | null;
}

export function useHouseholdMembers(householdId: string | null) {
  return useQuery({
    queryKey: householdKeys.members(householdId ?? ''),
    enabled: householdId !== null,
    queryFn: async (): Promise<HouseholdMember[]> => {
      const { data, error } = await requireSupabase()
        .from('household_members')
        .select('user_id, role, joined_at, profiles(id, display_name)')
        .eq('household_id', householdId!)
        .order('joined_at', { ascending: true })
        .overrideTypes<MemberRow[], { merge: false }>();
      if (error) throw fromPostgrestError(error);
      return data.map((row) => ({
        userId: row.user_id,
        role: row.role,
        joinedAt: row.joined_at,
        profile: row.profiles,
      }));
    },
  });
}

export function useCreateInvite(householdId: string | null) {
  return useMutation({
    mutationFn: async (): Promise<{ code: string; expiresAt: string }> => {
      if (!householdId) throw new Error('Nenhuma família selecionada.');
      const { data, error } = await requireSupabase().rpc('create_household_invite', {
        p_household_id: householdId,
      });
      if (error) throw fromPostgrestError(error);
      const row = (data as { code: string; expires_at: string }[])[0];
      if (!row) throw new Error('O convite não foi gerado.');
      return { code: row.code, expiresAt: row.expires_at };
    },
  });
}

export function useJoinHousehold() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (code: string): Promise<string> => {
      const { data, error } = await requireSupabase().rpc('join_household', {
        p_code: code.trim().toUpperCase(),
      });
      if (error) throw fromPostgrestError(error);
      return data as string;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: householdKeys.all });
      queryClient.invalidateQueries({ queryKey: ['purchases'] });
      queryClient.invalidateQueries({ queryKey: ['lists'] });
    },
  });
}

export function useRenameHousehold() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ householdId, name }: { householdId: string; name: string }) => {
      const { error } = await requireSupabase()
        .from('households')
        .update({ name: name.trim() })
        .eq('id', householdId);
      if (error) throw fromPostgrestError(error);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: householdKeys.all }),
  });
}

export function useUpdateDisplayName() {
  const queryClient = useQueryClient();
  const { user } = useAuthSession();
  return useMutation({
    mutationFn: async (displayName: string) => {
      if (!user) throw new Error('Sessão expirada.');
      const { error } = await requireSupabase()
        .from('profiles')
        .update({ display_name: displayName.trim() })
        .eq('id', user.id);
      if (error) throw fromPostgrestError(error);
    },
    onSuccess: () => {
      if (user) queryClient.invalidateQueries({ queryKey: householdKeys.profile(user.id) });
      queryClient.invalidateQueries({ queryKey: householdKeys.all });
    },
  });
}
