'use client';

import { useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  use,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import { useAccount } from '@/components/layout/account';
import { useToast } from '@/components/ui/toast';
import type { Block, UpdateBlock } from '@/contracts/blocks';
import { ApiError, refresh, send } from '../api-client';
import { useGoals } from '../goals/api';
import { useTimeFormat } from '../settings/use-clock';
import { newBlock, type BlockValues } from './block-form';
import { daySpan } from './format';
import { keepOutbox, readOutbox } from './outbox';
import {
  changed,
  predictEdit,
  predictNew,
  predictRemoval,
  predictToggle,
  type Prediction,
} from './predict';
import {
  editRequest,
  removeRequest,
  toggleRequest,
  type BlockRequest,
  type Scope,
} from './requests';

/** A change that is showing, but not yet in the blocks fetched from the server. */
type Pending = { id: number; predict: Prediction; removes?: string };

/** What to send for a change, and what it does to the calendar. */
type Sendable = { request: BlockRequest; predict: Prediction; removes?: string };

/** A removal that is showing, but is only sent once it can no longer be undone. */
type Held = Sendable & { id: number };

export type CalendarChanges = {
  pending: readonly Pending[];
  add: (values: BlockValues, options?: { undo?: boolean }) => void;
  edit: (block: Block, changes: UpdateBlock, scope: Scope) => void;
  /** An edit to when a block is, which says so and can be undone. */
  move: (block: Block, changes: UpdateBlock, scope: Scope) => void;
  toggle: (block: Block) => void;
  remove: (block: Block, scope: Scope) => void;
};

const ChangesContext = createContext<CalendarChanges | null>(null);

export function useCalendarChanges() {
  const changes = use(ChangesContext);
  if (!changes) throw new Error('useCalendarChanges needs a ChangesProvider.');
  return changes;
}

type ChangesProviderProps = {
  children: ReactNode;
  /** Filled in with a way to send everything that is still waiting. */
  flushRef: RefObject<(() => Promise<void>) | null>;
};

/**
 * Shows every calendar change at once and sends them in the background, one after another. Each
 * is laid over the fetched blocks until it is saved, so a slow or failed one can never undo
 * another, and a fetch that finishes in between can't bring old blocks back.
 */
export function ChangesProvider({ children, flushRef }: Readonly<ChangesProviderProps>) {
  const queryClient = useQueryClient();
  const { id: userId } = useAccount();
  const { data: goals } = useGoals();
  const toast = useToast();
  const { timeRange } = useTimeFormat();
  const [pending, setPending] = useState<readonly Pending[]>([]);
  const count = useRef(0);
  const waiting = useRef(0);
  const queue = useRef(Promise.resolve());
  /** Every change the server has not confirmed, including a removal that can still be undone. */
  const unsent = useRef(new Map<number, BlockRequest>());
  /** Set while the page may be closing. It resolves if the page is still here after that. */
  const closing = useRef<Promise<void> | null>(null);
  /** What "Try again" sends again, oldest first. */
  const failed = useRef<readonly Sendable[]>([]);
  const held = useRef<Held | null>(null);

  const goalColorOf = (goalId: string | null) =>
    goals?.find((goal) => goal.id === goalId)?.color ?? null;

  function show({ request, predict, removes }: Sendable) {
    count.current += 1;
    const id = count.current;
    unsent.current.set(id, request);
    keepOutbox(userId, [...unsent.current.values()]);
    setPending((all) => [...all, { id, predict, removes }]);
    return id;
  }
  const hide = (id: number) => {
    unsent.current.delete(id);
    keepOutbox(userId, [...unsent.current.values()]);
    setPending((all) => all.filter((one) => one.id !== id));
  };

  /** Writes a saved change into what has been fetched, so it can stop being laid over it. */
  async function keep(predict: Prediction) {
    const queryKey = ['blocks', userId];
    // A fetch that began before the change was saved would bring the old blocks back.
    await queryClient.cancelQueries({ queryKey });
    for (const [key, blocks] of queryClient.getQueriesData<Block[]>({ queryKey })) {
      const [, , from, to] = key;
      if (blocks && typeof from === 'string' && typeof to === 'string') {
        queryClient.setQueryData(key, predict(blocks, { from, to }));
      }
    }
  }

  function enqueue(id: number, change: Sendable) {
    waiting.current += 1;
    queue.current = queue.current.then(async () => {
      await deliver(change);
      hide(id);
      waiting.current -= 1;
      // Once, after the last one. Goals too, because they say which milestones are planned.
      if (waiting.current === 0) void refresh(queryClient, ['blocks', 'goals', 'horizon']);
    });
    return queue.current;
  }

  async function deliver({ request, predict }: Sendable) {
    for (;;) {
      // If the page really closes, the next one sends this.
      await closing.current;
      try {
        await send(request.path, request.method, request.body, { keepalive: true });
        await keep(predict);
      } catch (error) {
        const refused = error instanceof ApiError;
        // How a request looks to a page that is closing, even if it was sent.
        if (closing.current && !refused) continue;
        // Already deleted is as good as deleted.
        if (refused && error.status === 404 && request.method === 'DELETE') await keep(predict);
        else report(error, { request, predict });
      }
      return;
    }
  }

  function report(error: unknown, change: Sendable) {
    const earlier = failed.current;
    const refused = error instanceof ApiError && error.status < 500;
    // Not found may only mean that adding it failed too, so the two are tried again together.
    if (refused && !(error.status === 404 && earlier.length > 0)) {
      toast.show({ message: error.message, urgent: true });
      return;
    }
    const all = [...earlier, change];
    toast.show({
      message:
        all.length === 1
          ? 'That change could not be saved.'
          : `${String(all.length)} changes could not be saved.`,
      urgent: true,
      action: {
        label: 'Try again',
        onSelect: () => {
          failed.current = [];
          for (const one of all) run(one);
        },
      },
      onClose: () => {
        if (failed.current === all) failed.current = [];
      },
    });
    failed.current = all;
  }

  function run(change: Sendable) {
    void enqueue(show(change), change);
  }

  /** Sends the removal that could still be undone. */
  function release() {
    const removal = held.current;
    held.current = null;
    return removal ? enqueue(removal.id, removal) : queue.current;
  }

  const flush = useEffectEvent(() => release());
  /** Sends what the last page in this tab didn't get to. */
  const resume = useEffectEvent(() => {
    for (const request of readOutbox(userId)) run({ request, predict: (blocks) => blocks });
  });

  useEffect(() => {
    flushRef.current = () => flush();
    resume();

    // The page may never be shown again, so nothing can be undone past this.
    const onHide = () => {
      if (document.visibilityState !== 'hidden' || !held.current) return;
      void flush();
      toast.dismiss();
    };
    // Also fired by a download, after which the page is still here.
    const onLeave = () => {
      closing.current = new Promise((resolve) => {
        setTimeout(() => {
          closing.current = null;
          resolve();
        }, 3000);
      });
    };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('beforeunload', onLeave);
    return () => {
      flushRef.current = null;
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('beforeunload', onLeave);
    };
  }, [flushRef, toast]);

  function edit(block: Block, changes: UpdateBlock, scope: Scope) {
    const nextId = crypto.randomUUID();
    run({
      request: editRequest(block, changes, scope, nextId),
      predict: predictEdit(block, changes, scope, { nextId, goalColorOf }),
    });
  }

  const value: CalendarChanges = {
    pending,
    edit,
    add: (values, { undo = false } = {}) => {
      const id = crypto.randomUUID();
      const newMilestoneId =
        values.kind === 'TASK' && values.milestoneId === null ? crypto.randomUUID() : undefined;
      const body = { ...newBlock(values), id, newMilestoneId };
      const milestoneId = newMilestoneId ?? values.milestoneId;
      const predict = predictNew(values, { id, milestoneId }, goalColorOf(values.goalId));
      run({ request: { method: 'POST', path: '/blocks', body }, predict });
      if (!undo) return;
      toast.show({
        message: `Saved “${body.title}”`,
        action: {
          label: 'Undo',
          onSelect: () => {
            // Removing the milestone it added takes the block with it.
            const path = newMilestoneId ? `/milestones/${newMilestoneId}` : `/blocks/${id}`;
            run({
              request: { method: 'DELETE', path },
              predict: (blocks) => blocks.filter((one) => one.id !== id),
            });
          },
        },
      });
    },
    move: (block, changes, scope) => {
      edit(block, changes, scope);
      const moved = changed(block, changes, goalColorOf);
      const when = `${daySpan(moved.date, moved.endDate)}, ${timeRange(moved.startMinute, moved.durationMin)}`;
      toast.show({
        message: `“${block.title}” is now ${when}`,
        action:
          // Several days of a repeat can't be put back exactly.
          scope === 'day'
            ? {
                label: 'Undo',
                onSelect: () => {
                  edit(
                    block,
                    {
                      date: block.date,
                      startMinute: block.startMinute,
                      durationMin: block.durationMin,
                      ...(block.endDate === null ? {} : { endDate: block.endDate }),
                    },
                    'day',
                  );
                },
              }
            : undefined,
      });
    },
    toggle: (block) => {
      run({
        request: toggleRequest(block),
        predict: predictToggle(block, new Date().toISOString()),
      });
    },
    remove: (block, scope) => {
      void release();
      const removal: Sendable = {
        request: removeRequest(block, scope),
        predict: predictRemoval(block, scope),
        removes: scope === 'day' ? block.id : undefined,
      };
      const id = show(removal);
      held.current = { ...removal, id };
      const what = { day: '', future: ' and following events', all: ' (all events)' }[scope];
      toast.show({
        message: `Deleted “${block.title}”${what}`,
        action: {
          label: 'Undo',
          onSelect: () => {
            if (held.current?.id !== id) return;
            held.current = null;
            hide(id);
          },
        },
        onClose: () => {
          if (held.current?.id === id) void release();
        },
      });
    },
  };

  return <ChangesContext value={value}>{children}</ChangesContext>;
}
