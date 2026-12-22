import { Example } from '@tsoa/runtime';
import type { EmailLanguage } from '../utils/verificationEmail';

export class RegisterRequest {
  /**
   * @isString Please provide a valid username
   * @minLength 3 Please provide a username that is at least 3 characters long
   * @maxLength 64 Please provide a username that is at most 64 characters long
   */
  @Example('newuser')
  username!: string;

  /**
   * At most 72 bytes, with a lowercase and an uppercase letter, a digit and a symbol, and
   * neither the username nor the email address's local part in it. A common password with digits
   * and symbols added (422 `PASSWORD_TOO_COMMON`), or one found in a known data breach (422
   * `PASSWORD_BREACHED`), is refused.
   * @isString Please provide a valid password
   * @minLength 12 Please provide a password that is at least 12 characters long
   * @maxLength 72 Please provide a password that is at most 72 characters long
   */
  @Example('Correct-Horse-7')
  password!: string;

  /**
   * @isString Please provide a valid email address
   * @maxLength 128 Please provide an email address that is at most 128 characters long
   * @format email
   * @pattern ^(.+)@(.+)\.(.+)$ Please provide a valid email address
   */
  @Example('user@example.com')
  email!: string;

  /**
   * @isString Please provide a valid display name
   * @maxLength 64 Please provide a display name that is at most 64 characters long
   */
  @Example('John Doe')
  displayName?: string | null;

  /**
   * The language of the email with the code, when an admin requires email addresses to be
   * confirmed; English unless given.
   */
  @Example('pl')
  language?: EmailLanguage;
}

export class LoginRequest {
  /**
   * @isString Please provide a valid username
   * @minLength 1 Please provide a username that is at least 1 character long
   * @maxLength 64 Please provide a username that is at most 64 characters long
   */
  @Example('admin')
  username!: string;

  /**
   * @isString Please provide a valid password
   * @minLength 1 Please provide a password that is at least 1 character long
   * @maxLength 72 Please provide a password that is at most 72 characters long
   */
  @Example('admin')
  password!: string;
}

/** Confirms the email address of a new account with the code emailed to it, and logs in. */
export class VerifyEmailRequest extends LoginRequest {
  /**
   * The code from the email.
   * @isString Please provide the 8-digit code
   * @pattern ^\d{8}$ Please provide the 8-digit code
   */
  @Example('12345678')
  code!: string;
}

/** Emails a new code to an account whose address isn't confirmed yet. */
export class ResendVerificationRequest extends LoginRequest {
  /** The language of the email; English unless given. */
  @Example('pl')
  language?: EmailLanguage;
}

/** Changes your password. */
export class ChangePasswordRequest {
  /**
   * Your current password.
   * @isString Please provide a valid password
   * @minLength 1 Please provide a password that is at least 1 character long
   * @maxLength 72 Please provide a password that is at most 72 characters long
   */
  @Example('Correct-Horse-7')
  currentPassword!: string;

  /**
   * The new password, with the same rules as at registration.
   * @isString Please provide a valid password
   * @minLength 12 Please provide a password that is at least 12 characters long
   * @maxLength 72 Please provide a password that is at most 72 characters long
   */
  @Example('Battery-Staple-9')
  newPassword!: string;

  /**
   * Whether every other device is signed out: true unless given. The login whose refresh token
   * cookie comes with the request stays signed in.
   * @isBoolean Please provide true or false for whether other devices are signed out
   */
  @Example(true)
  signOutOtherDevices?: boolean;

  /** The language of the email that tells the account about the change; English unless given. */
  @Example('pl')
  language?: EmailLanguage;
}

export class AuthResponse {
  @Example('eyJhbGciOiJI...')
  accessToken!: string;

  @Example(1772719299)
  accessTokenExpiresOn!: number;

  @Example(1773324099)
  refreshTokenExpiresOn!: number;
}
