import { Example } from '@tsoa/runtime';

/** The settings of the whole system. Anyone may read them; only admins change them. */
export class SystemSettings {
  /** Whether `POST /auth/register` creates accounts. When it doesn't, it answers 403. */
  @Example(true)
  registrationEnabled!: boolean;

  /** The ISO 4217 code of the currency prices are in. */
  @Example('PLN')
  currency!: string;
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
   * The ISO 4217 code of the currency prices are in, in capitals.
   * @pattern ^[A-Z]{3}$ Please provide a currency as a three-letter ISO 4217 code, such as PLN
   */
  @Example('EUR')
  currency?: string;
}
