/** The cookie holding a chosen theme. Without it the system decides. */
export const themeCookie = 'intent-theme';

export const themes = ['system', 'light', 'dark', 'grey'] as const;
export type Theme = (typeof themes)[number];

/** Each theme's `--background` in `themes.css`, for the browser's own bars. */
export const barColors = { light: '#f8f4ea', dark: '#000000', grey: '#1b1b1c' };

export const toTheme = (value: string | undefined): Theme =>
  themes.find((theme) => theme === value) ?? 'system';
