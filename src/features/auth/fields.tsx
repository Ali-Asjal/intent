import { Eye, EyeOff } from 'lucide-react';
import { useId, useState, type ComponentProps } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/components/ui/cn';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { Field } from './problems';

type TextFieldProps = ComponentProps<typeof Input> & {
  name: Field;
  label: string;
  hint?: string;
  problem: string | undefined;
};

export function TextField({ label, hint, problem, children, className, ...input }: TextFieldProps) {
  const id = useId();
  const note = problem ?? hint;
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <Input
          id={id}
          required
          aria-invalid={problem !== undefined}
          aria-describedby={note ? `${id}-note` : undefined}
          className={cn(problem && 'border-alert hover:border-alert', className)}
          {...input}
        />
        {children}
      </div>
      {note && (
        <p
          id={`${id}-note`}
          className={cn('text-xs', problem ? 'text-alert' : 'text-muted-foreground')}
        >
          {note}
        </p>
      )}
    </div>
  );
}

export function PasswordField(props: TextFieldProps) {
  const [shown, setShown] = useState(false);
  const Icon = shown ? EyeOff : Eye;
  return (
    <TextField
      {...props}
      type={shown ? 'text' : 'password'}
      autoCapitalize="none"
      spellCheck={false}
      // Edge adds a button of its own that does the same.
      className="pr-11 pointer-coarse:pr-12 [&::-ms-reveal]:hidden"
    >
      <Button
        variant="ghost"
        size="icon"
        aria-label="Show password"
        aria-pressed={shown}
        className="absolute inset-y-0 right-0 my-auto size-9 text-muted-foreground hover:bg-transparent hover:text-foreground pointer-coarse:size-11"
        onClick={() => {
          setShown(!shown);
        }}
      >
        <Icon aria-hidden />
      </Button>
    </TextField>
  );
}
