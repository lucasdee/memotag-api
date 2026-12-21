import { Example } from '@tsoa/runtime';

/** The settings of the whole system. Anyone may read them; only admins change them. */
export class SystemSettings {
  /** Whether `POST /auth/register` creates accounts. When it doesn't, it answers 403. */
  @Example(true)
  registrationEnabled!: boolean;

  /**
   * Whether new accounts must confirm their email address with a code before they can log in
   * (see `POST /auth/verify-email`).
   */
  @Example(false)
  emailVerificationRequired!: boolean;
}

/** Changes system settings. Settings left out stay as they are. */
export class SystemSettingsUpdateRequest {
  /**
   * Whether `POST /auth/register` creates accounts.
   * @isBoolean Please provide true or false for whether registration is enabled
   */
  @Example(false)
  registrationEnabled?: boolean;

  /**
   * Whether new accounts must confirm their email address. Turning it off confirms the accounts
   * still waiting for their code, so they can log in.
   * @isBoolean Please provide true or false for whether email addresses must be confirmed
   */
  @Example(true)
  emailVerificationRequired?: boolean;
}
