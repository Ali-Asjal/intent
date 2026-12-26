import { afterEach, describe, expect, it, vi } from 'vitest';
import { alreadyJoined, choosePassword, confirmAddress } from './messages';
import { MailError, resend } from './resend';
import { sendLater } from './send-later';

const later: (() => Promise<void>)[] = [];
vi.mock('next/server', () => ({ after: (work: () => Promise<void>) => later.push(work) }));

const site = 'https://intent.example';
const message = { to: 'ada@example.com', subject: 'Hello', text: 'Words', html: '<p>Words</p>' };

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  later.length = 0;
});

describe('messages', () => {
  it.each([
    [confirmAddress(site, 'a.b+c'), `${site}/confirm-email#token=a.b%2Bc`],
    [choosePassword(site, 'abc'), `${site}/reset-password#token=abc`],
    [alreadyJoined(site), `${site}/forgot-password`],
  ])('carry one link, whose token servers never see', ({ text, html }, link) => {
    expect(text.split('\n')).toContain(link);
    expect(html).toContain(`href="${link}"`);
    expect(text.match(/https?:/g)).toHaveLength(1);
    expect(new URL(link).search).toBe('');
  });
});

describe('sending through Resend', () => {
  it('posts the message with the key', async () => {
    const ask = vi.fn<typeof fetch>(() => Promise.resolve(Response.json({ id: '1' })));
    vi.stubGlobal('fetch', ask);
    await resend({ key: 'a-key', from: 'Intent <hello@intent.example>' }).send(message);

    const [url, init] = ask.mock.calls[0] ?? [];
    expect(url).toBe('https://api.resend.com/emails');
    expect(init?.method).toBe('POST');
    expect(new Headers(init?.headers).get('authorization')).toBe('Bearer a-key');
    expect(JSON.parse(init?.body as string)).toEqual({
      from: 'Intent <hello@intent.example>',
      ...message,
    });
  });

  it('fails with the status only, because the answer can quote the address', async () => {
    const answer = Response.json({ message: `${message.to} is not allowed` }, { status: 403 });
    vi.stubGlobal('fetch', () => Promise.resolve(answer));
    const error = await resend({ key: 'k', from: 'f' })
      .send(message)
      .catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(MailError);
    expect(String(error)).toBe('MailError: The mail service answered 403.');
  });
});

describe('sending once the answer has gone out', () => {
  it('waits, and logs only the kind of failure', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const failures = [new MailError(403), new Error(`no such address ${message.to}`), message.to];
    const send = vi.fn(() => Promise.reject(failures.shift() as Error));
    for (let count = 0; count < 3; count += 1) sendLater({ send }, message);
    expect(send).not.toHaveBeenCalled();

    for (const work of later) await work();
    expect(send).toHaveBeenCalledTimes(3);
    const lines = logged.mock.calls.map(([line]) => String(line));
    expect(lines.join()).not.toContain(message.to);
    expect(lines.map((line) => JSON.parse(line) as unknown)).toMatchObject([
      { event: 'mail', error: 'MailError', status: 403 },
      { event: 'mail', error: 'Error' },
      { event: 'mail', error: 'string' },
    ]);
  });
});
