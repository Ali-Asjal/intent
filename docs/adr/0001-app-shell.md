# 1. Workspace shell with a context-aware sidebar

Status: accepted, 22 December 2026. Home added 26 December 2026.

## Context

The schedule needs room, but upcoming items must stay in view so they can be dragged onto it.
Goals and past sessions need more space than a panel or popover gives. Earlier drafts used three
fixed columns, then slide-out drawers, then popover cards over a single canvas.

## Decision

Use a workspace layout, in the style of Google Calendar and Latent:

- A left sidebar whose contents follow the active workspace. It can be hidden with a header button
  or `Ctrl+B`. In windows under 1024px it is a drawer over the canvas, and starts closed.
- A header with the logo and the page's title or date on the left. On the right is how the page is
  viewed, such as Day or Week in Calendar and Gallery or Stats in Sessions, then the switcher for
  Home, Calendar, Goals and Sessions, the same on every page.
- Settings and sign-out at the foot of the sidebar, beside the account's name.
- A dock that rises from the bottom edge of the main area, with the session controls and today's
  focused time. Only its top shows until it is pointed at, clicked or reached by keyboard. On phones
  it stays up as a bottom bar that also holds the links to the workspaces.
- One route per workspace: `/home`, `/today`, `/goals` and `/sessions`.
- Home is where signing in leads. It shows what to do now or next and a few current goals, and
  leaves the rest to the other workspaces. It has no sidebar, so its header links to Settings.

## Consequences

- Goals gets a full view instead of a popover, so planning and goal editing are no longer on screen
  together. Scheduling is covered from the calendar, where a task is a goal's milestone.
- The canvas is narrower than in a full-width layout.
- Settings takes one more step while the sidebar is hidden. On phones it does so everywhere but on
  Home, because five links do not fit around the Start button.
- Starting a session takes a hover or a tap first. In return the canvas is clear while planning.
- The raised dock covers part of the canvas, so every scrolling surface needs room below its content.
- The sidebar shortcut uses a modifier key. A single-key shortcut would also need a way to turn it
  off (WCAG 2.1.4).
- The `G` and `H` shortcuts are removed with the panels they toggled.
- Views can be linked to and reloaded, since each has its own address.
