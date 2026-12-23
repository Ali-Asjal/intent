'use client';

import { ChevronDown, ChevronUp } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/components/ui/cn';

type MoveButtonsProps = {
  name: string;
  isFirst: boolean;
  isLast: boolean;
  onMove: (step: -1 | 1) => void;
};

export function MoveButtons({ name, isFirst, isLast, onMove }: MoveButtonsProps) {
  const buttons = [
    { step: -1, label: 'up', Icon: ChevronUp, unavailable: isFirst },
    { step: 1, label: 'down', Icon: ChevronDown, unavailable: isLast },
  ] as const;

  return buttons.map(({ step, label, Icon, unavailable }) => (
    <Button
      key={label}
      variant="ghost"
      size="icon"
      aria-label={`Move ${name} ${label}`}
      // Not `disabled`, which would drop focus when an item reaches the end of the list.
      aria-disabled={unavailable}
      className={cn('size-8', unavailable && 'cursor-default opacity-40 hover:bg-transparent')}
      onClick={() => {
        if (!unavailable) onMove(step);
      }}
    >
      <Icon aria-hidden />
    </Button>
  ));
}

type DeleteButtonProps = { name: string; question: string; onDelete: () => void };

export function DeleteButton({ name, question, onDelete }: DeleteButtonProps) {
  const [asking, setAsking] = useState(false);
  // Sends focus back to the trigger after cancelling, but not on first render.
  const [cancelled, setCancelled] = useState(false);

  if (!asking) {
    return (
      <Button
        variant="ghost"
        size="sm"
        aria-label={`Delete ${name}`}
        autoFocus={cancelled}
        onClick={() => {
          setAsking(true);
        }}
      >
        Delete
      </Button>
    );
  }

  return (
    <div role="group" aria-label={question} className="flex flex-wrap items-center gap-2">
      <span className="text-sm">{question}</span>
      <Button
        variant="outline"
        size="sm"
        autoFocus
        onClick={() => {
          setCancelled(true);
          setAsking(false);
        }}
      >
        Cancel
      </Button>
      <Button size="sm" onClick={onDelete}>
        Delete
      </Button>
    </div>
  );
}

export function ErrorMessage({ error }: Readonly<{ error: Error | null }>) {
  if (!error) return null;
  return (
    <p role="alert" className="text-sm">
      {error.message}
    </p>
  );
}
