/** The languages memotag-pwa is in, and so the emails the API sends. */
export type EmailLanguage = 'en' | 'pl';

/** How long a code that confirms an email address stays valid. */
export const EMAIL_CODE_TTL_MINUTES = 15;

/**
 * The email with the code that confirms the address, in the user's language. The code is in the
 * subject as well, so a phone's notification shows it. The Polish text follows memotag-pwa's style
 * guide: informal, a capitalized Twój, no gendered past tense; "minut" is the form for 15.
 */
export const verificationEmail = (
  code: string,
  language: EmailLanguage = 'en',
): { subject: string; text: string } =>
  language === 'pl'
    ? {
        subject: `Twój kod do Memotag: ${code}`,
        text:
          `Twój kod potwierdzający adres e-mail w Memotag:\n\n${code}\n\n` +
          `Jest ważny przez ${EMAIL_CODE_TTL_MINUTES} minut. Jeśli nie zakładasz konta w Memotag, ` +
          'zignoruj tę wiadomość.\n',
      }
    : {
        subject: `Your Memotag code: ${code}`,
        text:
          `Your code to confirm your email address in Memotag:\n\n${code}\n\n` +
          `It is valid for ${EMAIL_CODE_TTL_MINUTES} minutes. If you didn't register in Memotag, ` +
          'ignore this email.\n',
      };
