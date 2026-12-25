import { z } from './zod';

/** Says where a new guest is, so that their sample week lands on the right days. */
export const timeZoneHeader = 'x-time-zone';

/** Other sites that can say who someone is, in the order they are offered. */
export const signInProviders = ['google', 'github'] as const;
export type SignInProvider = (typeof signInProviders)[number];

export const passwordLength = { min: 8, max: 128 };

const email = z
  .string()
  .trim()
  .min(1, 'Enter your email address.')
  // The longest address that mail can be sent to.
  .max(254, 'Enter a shorter email address.')
  .pipe(z.email('Enter an email address like name@example.com.'));

const newPassword = z
  .string()
  .min(passwordLength.min, `Use at least ${String(passwordLength.min)} characters.`)
  .max(passwordLength.max, `Use at most ${String(passwordLength.max)} characters.`);

export const signInSchema = z.strictObject({
  email,
  // Says nothing about length, which only matters when choosing one.
  password: z.string().min(1, 'Enter your password.'),
});

export const signUpSchema = z.strictObject({
  name: z.string().trim().min(1, 'Enter your name.').max(80, 'Keep your name under 81 characters.'),
  email,
  password: newPassword,
});

/** Asking for a link to choose a new password. */
export const forgotPasswordSchema = z.strictObject({ email });

export const resetPasswordSchema = z.strictObject({ password: newPassword });

/** The link that turns a guest account into a permanent one. */
export const confirmUpgradeSchema = z.strictObject({ token: z.string().min(1).max(200) });
