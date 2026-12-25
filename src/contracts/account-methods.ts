import { signInMethods } from '@/domain/account/sign-in-methods';
import { z } from './zod';

export const signInMethodSchema = z.enum(signInMethods);

/** How an account can be got into, for its owner. */
export const signInMethodsSchema = z.object({
  /** Where a link to choose a password goes. A guest has no address. */
  email: z.string().nullable(),
  methods: z.array(
    z.object({
      method: signInMethodSchema,
      linked: z.boolean(),
      available: z.boolean(),
      removable: z.boolean(),
    }),
  ),
});

export type SignInMethods = z.infer<typeof signInMethodsSchema>;
