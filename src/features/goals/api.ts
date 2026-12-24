'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAccount } from '@/components/layout/account';
import { goalListSchema, type Goal } from '@/contracts/goals';
import { toLocalDate } from '@/domain/schedule/calendar';
import { refresh, send } from '../api-client';

const goalsKey = (userId: string) => ['goals', userId] as const;

export function useGoals() {
  const { id } = useAccount();
  return useQuery({
    queryKey: goalsKey(id),
    queryFn: async () => {
      const response = await send(`/goals?today=${toLocalDate(new Date())}`);
      return goalListSchema.parse(await response.json()).goals;
    },
  });
}

export type GoalChange = {
  method: 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  path: string;
  body?: unknown;
  /** Shows the result before the server confirms it. */
  optimistic?: (goals: Goal[]) => Goal[];
};

export function useGoalChange() {
  const queryClient = useQueryClient();
  const queryKey = goalsKey(useAccount().id);

  return useMutation({
    mutationFn: ({ method, path, body }: GoalChange) => send(path, method, body),
    onMutate: async ({ optimistic }) => {
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<Goal[]>(queryKey);
      if (previous && optimistic) queryClient.setQueryData(queryKey, optimistic(previous));
      return { previous };
    },
    onError: (_error, _change, context) => {
      queryClient.setQueryData(queryKey, context?.previous);
    },
    // The calendar and horizon show goal colours, titles and dates.
    onSettled: () => refresh(queryClient, ['goals', 'blocks', 'horizon']),
  });
}
