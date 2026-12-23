export const dayMinutes = 24 * 60;
/** Shorter blocks are drawn this long, so their title stays readable. */
export const shortestShown = 25;

export type Timed = { startMinute: number; durationMin: number };

export type Placed<Item> = {
  item: Item;
  /** Where the block ends on screen. Anything past midnight is cut off. */
  endMinute: number;
  column: number;
  /** Columns shared by the group of blocks that overlap one another. */
  columns: number;
  /** Columns this block covers, having spread into free space on its right. */
  span: number;
};

const shownEnd = ({ startMinute, durationMin }: Timed) =>
  Math.min(dayMinutes, startMinute + Math.max(durationMin, shortestShown));

/** Puts one day's overlapping blocks side by side. */
export function layoutDay<Item extends Timed>(items: readonly Item[]): Placed<Item>[] {
  const sorted = [...items].sort(
    (a, b) => a.startMinute - b.startMinute || b.durationMin - a.durationMin,
  );
  const result: Placed<Item>[] = [];
  let group: Placed<Item>[] = [];
  let columnEnds: number[] = [];

  function closeGroup() {
    for (const placed of group) {
      placed.columns = columnEnds.length;
      let next = placed.column + 1;
      while (
        next < placed.columns &&
        !group.some(
          (other) =>
            other.column === next &&
            other.item.startMinute < placed.endMinute &&
            other.endMinute > placed.item.startMinute,
        )
      ) {
        next += 1;
      }
      placed.span = next - placed.column;
    }
    result.push(...group);
    group = [];
    columnEnds = [];
  }

  for (const item of sorted) {
    if (columnEnds.length > 0 && columnEnds.every((end) => end <= item.startMinute)) closeGroup();
    const free = columnEnds.findIndex((end) => end <= item.startMinute);
    const column = free === -1 ? columnEnds.length : free;
    const endMinute = shownEnd(item);
    columnEnds[column] = endMinute;
    group.push({ item, endMinute, column, columns: 1, span: 1 });
  }
  closeGroup();
  return result;
}
