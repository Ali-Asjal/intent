'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAccount } from '@/components/layout/account';
import { blockListSchema } from '@/contracts/blocks';
import type { LocalDate } from '@/domain/schedule/calendar';
import { send } from '../api-client';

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

type BlockChange = { method: 'POST' | 'DELETE'; path: string; body?: unknown };

export function useBlockChange() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ method, path, body }: BlockChange) => send(path, method, body),
    // Goals too, because they say which milestones are on the calendar.
    onSettled: () =>
      Promise.all(
        ['blocks', 'goals'].map((key) => queryClient.invalidateQueries({ queryKey: [key] })),
      ),
  });
}
