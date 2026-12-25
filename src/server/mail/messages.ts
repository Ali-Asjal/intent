import type { Message } from './mailer';

/** How long the links work, in seconds. */
export const linkLasts = { confirm: 24 * 60 * 60, reset: 60 * 60 };

type Written = Omit<Message, 'to'>;

type Parts = { subject: string; before: string; link: string; label: string; after: string };

/**
 * Nothing a person typed goes in a message. Anyone can enter someone else's address, and could
 * otherwise use the name field to send them words of their own.
 */
function write({ subject, before, link, label, after }: Parts): Written {
  return {
    subject,
    text: `${before}\n\n${link}\n\n${after}\n`,
    html: `<p>${before}</p><p><a href="${link}">${label}</a></p><p>${after}</p>`,
  };
}

/**
 * The token goes after the `#`, which browsers don't send, so that opening a link never puts it in
 * a server's log.
 */
const withToken = (site: string, path: string, token: string) =>
  `${site}${path}#${new URLSearchParams({ token }).toString()}`;

export const confirmAddress = (site: string, token: string): Written =>
  write({
    subject: 'Confirm your email address for Intent',
    before: 'Someone made an Intent account with this address. If it was you, confirm it here:',
    link: withToken(site, '/confirm-email', token),
    label: 'Confirm email address',
    after:
      'The link works for a day. If it wasn’t you, ignore this message. The account can’t be used until the address is confirmed.',
  });

/** For a guest who wants to keep their work, which this link does. */
export const confirmUpgrade = (site: string, token: string): Written =>
  write({
    subject: 'Keep your Intent account',
    before:
      'Someone using Intent as a guest asked to keep the account under this address. If it was you, confirm it here:',
    link: withToken(site, '/confirm-upgrade', token),
    label: 'Keep this account',
    after:
      'The link works for a day, and no longer than the guest account lasts. If it wasn’t you, ignore this message. Nothing is made under your address.',
  });

export const choosePassword = (site: string, token: string): Written =>
  write({
    subject: 'Choose a new password for Intent',
    before: 'Someone asked to choose a new password for your Intent account. If it was you:',
    link: withToken(site, '/reset-password', token),
    label: 'Choose a new password',
    after:
      'The link works once, for an hour. If it wasn’t you, ignore this message. Your password stays as it is.',
  });

/** For an address that has an account already, which the page itself doesn't say. */
export const alreadyJoined = (site: string): Written =>
  write({
    subject: 'You already have an Intent account',
    before:
      'Someone tried to make an Intent account with this address, which already has one. If it was you, sign in as you did before. If you can’t, choose a new password here:',
    link: `${site}/forgot-password`,
    label: 'Choose a new password',
    after: 'If it wasn’t you, ignore this message. Nothing has changed.',
  });
