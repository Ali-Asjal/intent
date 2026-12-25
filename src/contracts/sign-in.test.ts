import { describe, expect, it } from 'vitest';
import {
  forgotPasswordSchema,
  passwordLength,
  resetPasswordSchema,
  signInSchema,
  signUpSchema,
} from './sign-in';

const valid = { name: 'Ada', email: 'ada@example.com', password: 'correct horse' };

const problems = (value: unknown, schema: typeof signUpSchema | typeof signInSchema) =>
  schema.safeParse(value).error?.issues.map((issue) => [issue.path[0], issue.message]) ?? [];

describe('creating an account', () => {
  it('takes a name, an email address and a password, without stray spaces around the first two', () => {
    const typed = { ...valid, name: '  Ada ', email: ' ada@example.com ' };
    expect(signUpSchema.parse(typed)).toEqual(valid);
  });

  it('leaves a password exactly as it was typed', () => {
    const password = '  spaces count  ';
    expect(signUpSchema.parse({ ...valid, password }).password).toBe(password);
  });

  it.each([
    ['name', '   ', 'Enter your name.'],
    ['name', 'a'.repeat(81), 'Keep your name under 81 characters.'],
    ['email', '', 'Enter your email address.'],
    ['email', 'ada@', 'Enter an email address like name@example.com.'],
    ['email', `${'a'.repeat(250)}@example.com`, 'Enter a shorter email address.'],
    ['password', 'a'.repeat(passwordLength.min - 1), 'Use at least 8 characters.'],
    ['password', 'a'.repeat(passwordLength.max + 1), 'Use at most 128 characters.'],
  ])('says what is wrong with the %s "%.12s"', (field, value, message) => {
    expect(problems({ ...valid, [field]: value }, signUpSchema)[0]).toEqual([field, message]);
  });

  it('refuses anything that was not asked for', () => {
    expect(signUpSchema.safeParse({ ...valid, isAnonymous: true }).success).toBe(false);
  });
});

describe('signing in', () => {
  it('does not mention the length of a password, only that one is missing', () => {
    const { email } = valid;
    expect(problems({ email, password: 'short' }, signInSchema)).toEqual([]);
    expect(problems({ email, password: '' }, signInSchema)).toEqual([
      ['password', 'Enter your password.'],
    ]);
  });
});

describe('choosing a new password', () => {
  it('has the same rules as signing up', () => {
    expect(forgotPasswordSchema.parse({ email: ' ada@example.com ' })).toEqual({
      email: valid.email,
    });
    expect(forgotPasswordSchema.safeParse({ email: 'ada@' }).success).toBe(false);
    for (const length of [passwordLength.min - 1, passwordLength.max + 1]) {
      expect(resetPasswordSchema.safeParse({ password: 'a'.repeat(length) }).success).toBe(false);
    }
    expect(resetPasswordSchema.safeParse({ password: valid.password }).success).toBe(true);
  });
});
