'use client';

import { ChevronDown, ChevronUp, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/components/ui/cn';
import { Tooltip } from '@/components/ui/tooltip';
import { actionClasses } from '@/components/ui/action-menu';

type MoveButtonsProps = {
  name: string;
  isFirst: boolean;
  isLast: boolean;
  onMove: (step: -1 | 1) => void;
  /** For a menu, where the words show too. */
  inMenu?: boolean;
};

export function MoveButtons({ name, isFirst, isLast, onMove, inMenu = false }: MoveButtonsProps) {
  const buttons = [
    { step: -1, label: 'up', Icon: ChevronUp, unavailable: isFirst },
    { step: 1, label: 'down', Icon: ChevronDown, unavailable: isLast },
  ] as const;

  return buttons.map(({ step, label, Icon, unavailable }) => (
    <Button
      key={label}
      variant="ghost"
      size={inMenu ? 'sm' : 'icon'}
      aria-label={inMenu ? `Move ${label}: ${name}` : `Move ${name} ${label}`}
      // Not `disabled`, which would drop focus when an item reaches the end of the list.
      aria-disabled={unavailable}
      className={cn(
        inMenu ? actionClasses : 'size-8 text-muted-foreground hover:text-foreground',
        unavailable && 'cursor-default opacity-40 hover:bg-transparent',
      )}
      onClick={() => {
        if (!unavailable) onMove(step);
      }}
    >
      <Icon aria-hidden />
      {inMenu && `Move ${label}`}
    </Button>
  ));
}

type DeleteButtonProps = {
  name: string;
  question: string;
  /** For rows with little room. */
  iconOnly?: boolean;
  /** What the button says, where "Delete" alone would not say what. */
  label?: string;
  onDelete: () => void;
  /** For a menu, where it has an icon and words. */
  inMenu?: boolean;
};

export function DeleteButton({
  name,
  question,
  iconOnly = false,
  label = 'Delete',
  onDelete,
  inMenu = false,
}: DeleteButtonProps) {
  const [asking, setAsking] = useState(false);
  // Sends focus back to the trigger after cancelling, but not on first render.
  const [cancelled, setCancelled] = useState(false);

  if (!asking) {
    const button = (
      <Button
        variant="remove"
        size={iconOnly ? 'icon' : 'sm'}
        className={cn(iconOnly && 'size-8', inMenu && [actionClasses, 'text-alert'])}
        aria-label={label === 'Delete goal' ? `Delete goal: ${name}` : `Delete ${name}`}
        autoFocus={cancelled}
        onClick={() => {
          setAsking(true);
        }}
      >
        {(iconOnly || inMenu) && <Trash2 aria-hidden />}
        {!iconOnly && label}
      </Button>
    );
    return iconOnly ? <Tooltip label="Delete">{button}</Tooltip> : button;
  }

  return (
    <div
      role="group"
      aria-label={question}
      className={cn('flex flex-wrap items-center gap-2', inMenu && 'px-2.5 py-2')}
    >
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
      <Button variant="danger" size="sm" onClick={onDelete}>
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
