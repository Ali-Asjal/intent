import type { LocalDate } from '@/domain/schedule/calendar';
import { dayMinutes } from '@/domain/schedule/layout';

/**
 * The parts of the time grid on screen, so that dragging and the keyboard can measure and scroll
 * them.
 */
export class GridElements {
  /** The scrolling area. */
  scroller: HTMLElement | null = null;
  /** The pinned rows above the hours. */
  header: HTMLElement | null = null;
  /** Each day's column of hours. */
  readonly columns = new Map<LocalDate, HTMLElement>();
  /** Each day's cell in the month view. */
  readonly cells = new Map<LocalDate, HTMLElement>();

  /** Each day's cell in the all-day row. */
  readonly allDay = new Map<LocalDate, HTMLElement>();

  setAllDay(date: LocalDate, element: HTMLElement | null) {
    if (element) this.allDay.set(date, element);
    else this.allDay.delete(date);
  }

  setScroller(element: HTMLElement | null) {
    this.scroller = element;
  }

  setHeader(element: HTMLElement | null) {
    this.header = element;
  }

  setColumn(date: LocalDate, element: HTMLElement | null) {
    if (element) this.columns.set(date, element);
    else this.columns.delete(date);
  }

  setCell(date: LocalDate, element: HTMLElement | null) {
    if (element) this.cells.set(date, element);
    else this.cells.delete(date);
  }

  /** Where a time, or a day's all-day cell, is in the window. */
  rectOf({
    date,
    startMinute,
    durationMin,
  }: {
    date: LocalDate;
    startMinute: number | null;
    durationMin: number | null;
  }): DOMRect {
    const cell = this.cells.get(date)?.getBoundingClientRect();
    if (cell) return cell;
    const column = this.columns.get(date)?.getBoundingClientRect();
    if (!column) return new DOMRect();
    if (startMinute === null) {
      const bottom = this.header?.getBoundingClientRect().bottom ?? column.top;
      return new DOMRect(column.left, bottom - 36, column.width, 36);
    }
    const perMinute = column.height / dayMinutes;
    return new DOMRect(
      column.left,
      column.top + startMinute * perMinute,
      column.width,
      (durationMin ?? 0) * perMinute,
    );
  }

  scrollTo(top: number) {
    if (this.scroller) this.scroller.scrollTop = top;
  }

  /** Scrolls sideways to a day, where there isn't room for all of them. */
  bringDay(date: LocalDate) {
    const [first] = this.columns.values();
    const column = this.columns.get(date);
    if (!this.scroller || !first || !column) return;
    this.scroller.scrollLeft =
      column.getBoundingClientRect().left - first.getBoundingClientRect().left;
  }

  /** Scrolls only if `top` is out of view, leaving room above it. */
  reveal(top: number, room: number) {
    const view = this.scroller;
    if (!view) return;
    if (top < view.scrollTop || top > view.scrollTop + view.clientHeight - 200) {
      view.scrollTop = top - room;
    }
  }

  focusDay(date: LocalDate) {
    this.columns.get(date)?.querySelector<HTMLElement>('[data-surface]')?.focus({
      preventScroll: true,
    });
  }
}
