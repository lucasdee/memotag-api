import { Example } from '@tsoa/runtime';

export class User {
  @Example('123e4567-e89b-12d3-a456-426614174000')
  uuid!: string;

  @Example('admin')
  username!: string;

  @Example('admin@example.com')
  email!: string;

  @Example('John Doe')
  displayName?: string | null;

  @Example('USER')
  role!: 'USER' | 'MOD' | 'ADMIN';

  /** The ISO 4217 code of the currency your new shopping lists are in; USD for a new account. */
  @Example('PLN')
  currency!: string;

  @Example('2024-01-01T00:00:00.000Z')
  createdAt!: Date;
}

/** Changes to your own account. Fields left out stay as they are. */
export class UserUpdateRequest {
  /**
   * Stored trimmed; null or only spaces removes it.
   * @isString Please provide a valid display name
   * @maxLength 64 Please provide a display name that is at most 64 characters long
   */
  @Example('John Doe')
  displayName?: string | null;

  /**
   * The currency your new shopping lists are in. Lists you already have keep theirs.
   * @pattern ^[A-Z]{3}$ Please provide a currency as a three-letter ISO 4217 code, such as PLN
   */
  @Example('EUR')
  currency?: string;
}

/** What other users may see of a user: enough to pick them, nothing private. */
export class UserSummary {
  @Example('123e4567-e89b-12d3-a456-426614174000')
  uuid!: string;

  @Example('jdoe')
  username!: string;

  @Example('John Doe')
  displayName?: string | null;
}

/** A user with their global role, as admins see users to manage roles. No email address. */
export class UserWithRole extends UserSummary {
  @Example('MOD')
  role!: 'USER' | 'MOD' | 'ADMIN';
}

/** Gives a user another global role. */
export class UserRoleUpdateRequest {
  /** The user's new global role. */
  @Example('MOD')
  role!: 'USER' | 'MOD' | 'ADMIN';
}

/** Confirms deleting your own account. */
export class DeleteAccountRequest {
  /**
   * Your current password.
   * @isString Please provide a valid password
   * @minLength 1 Please provide a password that is at least 1 character long
   * @maxLength 72 Please provide a password that is at most 72 characters long
   */
  @Example('secret123')
  password!: string;
}
