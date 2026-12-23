'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAccount } from '@/components/layout/account';
import { blockListSchema, type Block } from '@/contracts/blocks';
import { horizonSchema } from '@/contracts/horizon';
import { toLocalDate, type LocalDate } from '@/domain/schedule/calendar';
import { isAfterDone } from '@/domain/schedule/recurrence';
import { refresh, send } from '../api-client';
import type { BlockRequest } from './requests';

// Decided here because only the browser knows which local day the task was finished on.
const withoutDoneRepeats = (blocks: Block[]) =>
  blocks.filter(
    (block) => !isAfterDone(block, block.completedAt && toLocalDate(new Date(block.completedAt))),
  );

export function useBlocks(from: LocalDate | null, to: LocalDate | null) {
  const { id } = useAccount();
  return useQuery({
    queryKey: ['blocks', id, from, to],
    enabled: from !== null && to !== null,
    queryFn: async () => {
      const response = await send(`/blocks?from=${String(from)}&to=${String(to)}`);
      return blockListSchema.parse(await response.json()).blocks;
    },
    select: withoutDoneRepeats,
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
    onSettled: () => refresh(queryClient, ['blocks', 'goals', 'horizon']),
  });
}
