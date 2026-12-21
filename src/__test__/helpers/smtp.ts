import { vi } from 'vitest';

/** SMTP settings for tests that load env.ts as production, which requires them. Nothing connects. */
export const SMTP_ENV = {
  EMAIL_SUPPORT_SMTP_HOST: 'smtp.example.com',
  EMAIL_SUPPORT_SMTP_PORT: '465',
  EMAIL_SUPPORT_USER: 'support@example.com',
  EMAIL_SUPPORT_PASS: 'mail-password',
};

/** Stubs SMTP_ENV; undo with vi.unstubAllEnvs(). */
export const stubSmtpEnv = () =>
  Object.entries(SMTP_ENV).forEach(([name, value]) => vi.stubEnv(name, value));
