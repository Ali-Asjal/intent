'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAccount } from '@/components/layout/account';
import { blockListSchema } from '@/contracts/blocks';
import { horizonSchema } from '@/contracts/horizon';
import type { LocalDate } from '@/domain/schedule/calendar';
import { send } from '../api-client';
import type { BlockRequest } from './requests';

export function useBlocks(from: LocalDate | null, to: LocalDate | null) {
  const { id } = useAccount();
  return useQuery({
    queryKey: ['blocks', id, from, to],
    enabled: from !== null && to !== null,
    queryFn: async () => {
      const response = await send(`/blocks?from=${String(from)}&to=${String(to)}`);
      return blockListSchema.parse(await response.json()).blocks;
    },
  });
}

export function useHorizon(today: LocalDate | null) {
  const { id } = useAccount();
  return useQuery({
    queryKey: ['horizon', id, today],
    enabled: today !== null,
    queryFn: async () => {
      const response = await send(`/horizon?today=${String(today)}`);
      return horizonSchema.parse(await response.json());
    },
  });
}

export function useBlockChange() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ method, path, body }: BlockRequest) => send(path, method, body),
    // Goals too, because they say which milestones are on the calendar.
    onSettled: () =>
      Promise.all(
        ['blocks', 'goals', 'horizon'].map(async (key) => {
          // A first load that began before the change would otherwise be kept as the answer.
          await queryClient.cancelQueries({ queryKey: [key] });
          await queryClient.invalidateQueries({ queryKey: [key] });
        }),
      ),
  });
}
