# 1. Workspace shell with a context-aware sidebar

Status: accepted, 22 December 2026

## Context

The schedule needs room, but upcoming items must stay in view so they can be dragged onto it.
Goals and past sessions need more space than a panel or popover gives. Earlier drafts used three
fixed columns, then slide-out drawers, then popover cards over a single canvas.

## Decision

Use a workspace layout, in the style of Google Calendar and Latent:

- A left sidebar whose contents follow the active workspace. It can be hidden with a header button
  or `Ctrl+B`, and starts closed on narrow windows.
- A header with date controls on the left in Calendar, and the Calendar and Goals switcher on the
  far right.
- A dock floating over a full-height canvas, with the session controls, today's focused time and
  the way into Sessions.
- One route per workspace: `/today`, `/goals` and `/sessions`.

## Consequences

- Goals gets a full view instead of a popover, so planning and goal editing are no longer on screen
  together. Scheduling is covered from the calendar, where a task is a goal's milestone.
- The canvas is narrower than in a full-width layout.
- Sessions is reached from the dock, not the header switcher.
- The dock covers part of the canvas, so every scrolling surface needs room below its content.
- The sidebar shortcut uses a modifier key. A single-key shortcut would also need a way to turn it
  off (WCAG 2.1.4).
- The `G` and `H` shortcuts are removed with the panels they toggled.
- Views can be linked to and reloaded, since each has its own address.
