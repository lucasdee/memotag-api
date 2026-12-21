import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import nodemailer from 'nodemailer';
import { stubSmtpEnv } from '../helpers/smtp';

vi.mock('nodemailer', () => ({ default: { createTransport: vi.fn() } }));

const createTransport = vi.mocked(nodemailer.createTransport);
const transportSendMail = vi.fn();

// mailer.ts creates its transport when imported, from env.ts, so each test imports fresh copies.
const loadMailer = async () => import('../../config/mailer');

const MAIL = { to: 'alice@example.com', subject: 'Your Memotag code: 12345678', text: 'Hi' };

beforeEach(() => {
  vi.resetModules();
  createTransport.mockReset().mockReturnValue({ sendMail: transportSendMail } as never);
  transportSendMail.mockReset();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('sendMail', () => {
  it('prints the email without EMAIL_SUPPORT_*, outside production', async () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => {});
    const { sendMail } = await loadMailer();

    await sendMail(MAIL);

    expect(createTransport).not.toHaveBeenCalled();
    expect(info).toHaveBeenCalledWith(
      'Email to alice@example.com: Your Memotag code: 12345678\nHi',
    );
  });

  it('sends it from the support mailbox over TLS on port 465', async () => {
    stubSmtpEnv();
    const { sendMail } = await loadMailer();

    await sendMail(MAIL);

    expect(createTransport).toHaveBeenCalledWith(
      expect.objectContaining({
        host: 'smtp.example.com',
        port: 465,
        secure: true,
        requireTLS: false,
        auth: { user: 'support@example.com', pass: 'mail-password' },
      }),
    );
    expect(transportSendMail).toHaveBeenCalledWith({
      from: { name: 'Memotag', address: 'support@example.com' },
      to: { name: '', address: 'alice@example.com' },
      subject: MAIL.subject,
      text: MAIL.text,
    });
  });

  it('never splits the address into several recipients', async () => {
    // nodemailer's real address handling, with a transport that only reports the envelope.
    const { default: real } = await vi.importActual<typeof import('nodemailer')>('nodemailer');
    const transport = real.createTransport({ jsonTransport: true });
    const send = vi.spyOn(transport, 'sendMail');
    createTransport.mockReturnValue(transport as never);
    stubSmtpEnv();
    const { sendMail } = await loadMailer();

    await sendMail({ ...MAIL, to: 'me@evil.com,victim@example.com' });

    const { envelope } = (await send.mock.results[0].value) as { envelope: { to: string[] } };
    expect(envelope.to).toHaveLength(1);
    expect(envelope.to).not.toContain('me@evil.com');
  });

  it('insists on STARTTLS on other ports in production', async () => {
    stubSmtpEnv();
    vi.stubEnv('EMAIL_SUPPORT_SMTP_PORT', '587');
    vi.stubEnv('NODE_ENV', 'production');
    await loadMailer();

    expect(createTransport).toHaveBeenCalledWith(
      expect.objectContaining({ port: 587, secure: false, requireTLS: true }),
    );
  });

  it('fails when the mail server refuses the email', async () => {
    stubSmtpEnv();
    transportSendMail.mockRejectedValue(new Error('550 Mailbox unavailable'));
    const { sendMail } = await loadMailer();

    await expect(sendMail(MAIL)).rejects.toThrow('550 Mailbox unavailable');
  });
});
