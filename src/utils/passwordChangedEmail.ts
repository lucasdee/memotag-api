import type { EmailLanguage } from './verificationEmail';

/** What the email about a password change says happened. */
export type PasswordChange = {
  username: string;
  /** When the new password was stored. */
  at: Date;
  /** Whether the user's other logins were ended with it. */
  signedOutOthers: boolean;
};

/**
 * The email that tells the account's owner their password was changed, so that someone whose
 * account was taken over hears of it. The time is in UTC, as the API doesn't know the user's time
 * zone. The reply goes to the support mailbox it comes from, as there is no password reset yet.
 * The Polish text follows memotag-pwa's style guide: informal, a capitalized Twój, no gendered past
 * tense.
 */
export const passwordChangedEmail = (
  { username, at, signedOutOthers }: PasswordChange,
  language: EmailLanguage = 'en',
): { subject: string; text: string } => {
  const iso = at.toISOString();
  const date = iso.slice(0, 10);
  const time = `${iso.slice(11, 16)} UTC`;
  return language === 'pl'
    ? {
        subject: 'Hasło do Twojego konta Memotag zostało zmienione',
        text:
          `Hasło do Twojego konta Memotag @${username} zostało zmienione ${date} o ${time}.\n\n` +
          (signedOutOthers
            ? 'Twoje pozostałe urządzenia zostały wylogowane; to, na którym je zmieniono, ' +
              'pozostaje zalogowane.\n\n'
            : 'Twoje pozostałe urządzenia pozostają zalogowane.\n\n') +
          'Jeśli to nie była Twoja zmiana, ktoś inny zna Twoje hasło: odpowiedz na tę ' +
          'wiadomość, a pomożemy Ci odzyskać konto.\n',
      }
    : {
        subject: 'Your Memotag password was changed',
        text:
          `The password of your Memotag account @${username} was changed on ${date} at ${time}.\n\n` +
          (signedOutOthers
            ? 'Your other devices were signed out; the one it was changed on stays signed in.\n\n'
            : 'Your other devices stay signed in.\n\n') +
          "If you didn't change it, someone else knows your password: reply to this email, and " +
          'we will help you get your account back.\n',
      };
};
