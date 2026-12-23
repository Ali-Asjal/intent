/** The cookie holding a chosen theme. Without it the system decides. */
export const themeCookie = 'intent-theme';

export const themes = ['system', 'light', 'dark'] as const;
export type Theme = (typeof themes)[number];

export const toTheme = (value: string | undefined): Theme =>
  themes.find((theme) => theme === value) ?? 'system';
