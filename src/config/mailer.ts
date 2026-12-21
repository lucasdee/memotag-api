import nodemailer from 'nodemailer';
import { env } from './env';

/** An email to send: plain text, from the support mailbox. */
export type Mail = { to: string; subject: string; text: string };

const settings = env.email;

/**
 * The SMTP connection, when EMAIL_SUPPORT_* are set. Port 465 speaks TLS from the start, any other
 * port upgrades with STARTTLS, which production insists on, so a password never crosses the network
 * in the clear. Emails are sent while a request waits for them, so a mail server that stops
 * answering fails the request within seconds instead of nodemailer's default minutes.
 */
const transport = settings
  ? nodemailer.createTransport({
      host: settings.host,
      port: settings.port,
      secure: settings.port === 465,
      requireTLS: env.nodeEnv === 'production',
      auth: { user: settings.user, pass: settings.pass },
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
    })
  : null;

/**
 * Sends an email to one address, and throws if the mail server refuses it. Without
 * EMAIL_SUPPORT_* (never in production, see env.ts) it is printed to the console, so development
 * needs no mailbox.
 */
export const sendMail = async ({ to, subject, text }: Mail): Promise<void> => {
  if (!transport || !settings) {
    console.info(`Email to ${to}: ${subject}\n${text}`);
    return;
  }
  await transport.sendMail({
    from: { name: 'Memotag', address: settings.user },
    // An address object, never the bare string: nodemailer splits a string at commas, and the
    // registration form's check lets `me@evil.com,victim@example.com` through, which would send
    // a victim's code to someone else too. As an object it stays one (undeliverable) mailbox.
    to: { name: '', address: to },
    subject,
    text,
  });
};
