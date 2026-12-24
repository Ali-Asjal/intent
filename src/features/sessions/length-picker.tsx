'use client';

import { useId, type KeyboardEvent, type PointerEvent } from 'react';
import { dialLength, maxLength, stepLength } from '@/domain/sessions/length';
import { formatDuration } from '@/domain/sessions/time';

const centre = 100;
const radius = 70;
const around = 2 * Math.PI * radius;
/** Where the arrow and page keys move to. */
const steps: Record<string, number> = {
  ArrowUp: 1,
  ArrowRight: 1,
  ArrowDown: -1,
  ArrowLeft: -1,
  PageUp: 15,
  PageDown: -15,
};
/** A mark each half hour, longer on the hour. */
const ticks = Array.from({ length: maxLength / 30 }, (_, index) => index * 30);
const hours = [
  { text: 'Open', x: 100, y: 5 },
  { text: '2h', x: 197, y: 100 },
  { text: '4h', x: 100, y: 196 },
  { text: '6h', x: 3, y: 100 },
];

/** A point on the circle `distance` from the centre, `minutes` clockwise from the top. */
function at(minutes: number, distance: number) {
  const angle = (minutes / maxLength) * 2 * Math.PI;
  return { x: centre + distance * Math.sin(angle), y: centre - distance * Math.cos(angle) };
}

type LengthPickerProps = {
  /** Minutes, or `0` for no set length. */
  value: number;
  onChange: (minutes: number) => void;
  label?: string;
};

/** A dial to drag round, or to turn with the arrow keys. */
export function LengthPicker({ value, onChange, label = 'Length' }: Readonly<LengthPickerProps>) {
  const hintId = useId();
  const text = value === 0 ? 'Open-ended' : formatDuration(value * 60_000);
  const knob = at(value, radius);

  function follow(event: PointerEvent<SVGSVGElement>, previous: number | null) {
    const box = event.currentTarget.getBoundingClientRect();
    const x = event.clientX - box.left - box.width / 2;
    const y = event.clientY - box.top - box.height / 2;
    onChange(dialLength(previous, x, y));
  }

  function press(event: KeyboardEvent) {
    const step = steps[event.key];
    let next: number;
    if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = maxLength;
    else if (step !== undefined) next = stepLength(value, step);
    else return;
    event.preventDefault();
    onChange(next);
  }

  return (
    <fieldset className="flex flex-col items-center gap-1">
      <legend className="text-sm font-medium">{label}</legend>
      <svg
        role="slider"
        tabIndex={0}
        aria-label={`${label} dial`}
        aria-describedby={hintId}
        aria-valuemin={0}
        aria-valuemax={maxLength}
        aria-valuenow={value}
        aria-valuetext={text}
        // Wider than the ring, to leave the labels clear of the knob.
        viewBox="-12 -12 224 224"
        // The browser rings a focused drawing even after a click. Keyboard focus keeps its ring.
        className="size-56 cursor-grab focus:not-focus-visible:outline-none touch-none rounded-full select-none active:cursor-grabbing"
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          follow(event, null);
        }}
        onPointerMove={(event) => {
          if (event.currentTarget.hasPointerCapture(event.pointerId)) follow(event, value);
        }}
        onKeyDown={press}
      >
        <circle
          cx={centre}
          cy={centre}
          r={radius}
          fill="none"
          strokeWidth="18"
          className="stroke-muted"
        />
        {ticks.map((minutes) => {
          const from = at(minutes, minutes % 60 === 0 ? 62 : 66);
          const to = at(minutes, minutes % 60 === 0 ? 78 : 74);
          return (
            <line
              key={minutes}
              x1={from.x}
              y1={from.y}
              x2={to.x}
              y2={to.y}
              strokeWidth="1.5"
              className="stroke-muted-foreground/50"
            />
          );
        })}
        {value > 0 && (
          <circle
            cx={centre}
            cy={centre}
            r={radius}
            fill="none"
            strokeWidth="18"
            strokeDasharray={`${String((value / maxLength) * around)} ${String(around)}`}
            transform={`rotate(-90 ${String(centre)} ${String(centre)})`}
            className="stroke-primary"
          />
        )}
        {/* The knob is there even with no length set, as something to take hold of. */}
        <circle
          cx={knob.x}
          cy={knob.y}
          r="10"
          strokeWidth="3"
          className="fill-raised stroke-primary drop-shadow-md"
        />
        <circle cx={knob.x} cy={knob.y} r="3" className="fill-primary" />
        {hours.map((hour) => (
          <text
            key={hour.text}
            x={hour.x}
            y={hour.y}
            textAnchor="middle"
            dominantBaseline="central"
            className="fill-muted-foreground text-[11px]"
          >
            {hour.text}
          </text>
        ))}
        <text
          x={centre}
          y={centre}
          textAnchor="middle"
          dominantBaseline="central"
          className={
            value === 0
              ? 'fill-foreground text-base font-semibold'
              : 'fill-foreground text-2xl font-semibold'
          }
        >
          {text}
        </text>
      </svg>
      <p id={hintId} className="text-xs text-muted-foreground">
        Drag the knob round the dial to set a time
      </p>
    </fieldset>
  );
}
