import { ChoiceMenu } from '@/components/ui/choice-menu';

export const views = [
  { value: 'day', label: 'Day' },
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
] as const;

export type View = (typeof views)[number]['value'];

export const ViewPicker = ({
  view,
  onChange,
}: Readonly<{ view: View; onChange: (view: View) => void }>) => (
  <ChoiceMenu noun="view" value={view} options={views} onChange={onChange} />
);
