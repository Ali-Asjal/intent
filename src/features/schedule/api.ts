'use client';

import { queryOptions, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo } from 'react';
import { useAccount } from '@/components/layout/account';
import { blockListSchema, type Block } from '@/contracts/blocks';
import { horizonSchema } from '@/contracts/horizon';
import { addMonths, monthGrid, toLocalDate, type LocalDate } from '@/domain/schedule/calendar';
import { isAfterDone } from '@/domain/schedule/recurrence';
import { coversDay } from '@/domain/schedule/spans';
import { send } from '../api-client';
import { useCalendarChanges } from './changes';
import { useNow } from './use-now';

/** The whole weeks around a month. They hold every day and week that can be shown for it. */
export function monthRange(date: LocalDate) {
  const days = monthGrid(date);
  return { from: days[0] ?? date, to: days.at(-1) ?? date };
}

function monthOfBlocks(userId: string, date: LocalDate | null) {
  const range = date === null ? null : monthRange(date);
  return queryOptions({
    queryKey: ['blocks', userId, range?.from, range?.to],
    enabled: range !== null,
    // Long enough to move back and forth without asking again. Every change asks anyway.
    staleTime: 30_000,
    queryFn: async () => {
      const response = await send(`/blocks?from=${String(range?.from)}&to=${String(range?.to)}`);
      return blockListSchema.parse(await response.json()).blocks;
    },
  });
}

// Decided here because only the browser knows which local day the task was finished on.
const isLeftOver = (block: Block) =>
  isAfterDone(block, block.completedAt && toLocalDate(new Date(block.completedAt)));

/**
 * The blocks of the month around `date`, with changes that are still being saved. The day, week
 * and month views share them. With `ahead`, the months either side are fetched too.
 */
export function useBlocks(date: LocalDate | null, { ahead = false } = {}) {
  const { id } = useAccount();
  const { pending } = useCalendarChanges();
  const queryClient = useQueryClient();
  const query = useQuery(monthOfBlocks(id, date));
  const month = date?.slice(0, 7);

  useEffect(() => {
    if (!month || !ahead) return;
    for (const by of [1, -1]) {
      // A month that can't be fetched ahead is asked for again when it is shown.
      queryClient.query(monthOfBlocks(id, addMonths(`${month}-01`, by))).catch(() => undefined);
    }
  }, [queryClient, id, month, ahead]);

  const blocks = useMemo(() => {
    if (!month) return [];
    const range = monthRange(`${month}-01`);
    return pending
      .reduce((all, { predict }) => predict(all, range), query.data ?? [])
      .filter((block) => !isLeftOver(block));
  }, [query.data, pending, month]);

  return { blocks, isPending: query.isPending, error: query.error };
}

/** Today's blocks and the time, for what is planned now. `null` until the browser says. */
export function useToday() {
  const now = useNow();
  const date = now && toLocalDate(now);
  const { blocks, isPending, error } = useBlocks(date);
  if (!now || !date) return null;
  return {
    now: { date, minute: now.getHours() * 60 + now.getMinutes() },
    blocks: blocks.filter((block) => coversDay(block, date)),
    isPending,
    error,
  };
}

export function useHorizon(today: LocalDate | null) {
  const { id } = useAccount();
  const { pending } = useCalendarChanges();
  const query = useQuery({
    queryKey: ['horizon', id, today],
    enabled: today !== null,
    queryFn: async () => {
      const response = await send(`/horizon?today=${String(today)}`);
      return horizonSchema.parse(await response.json());
    },
  });
  const removed = new Set(pending.map((change) => change.removes));
  const without = <Item extends { id: string }>(items: Item[]) =>
    items.filter((item) => !removed.has(item.id));
  const data = query.data && {
    tomorrow: without(query.data.tomorrow),
    thisWeek: without(query.data.thisWeek),
    later: without(query.data.later),
  };
  return { data, error: query.error };
}
