import { bodyValidationError } from './bodyValidationError';

/**
 * Refuses a currency the runtime's `Intl` doesn't know, so clients can format prices in it. The
 * DTOs' pattern has checked the form already; this checks that the code exists.
 */
export const requireKnownCurrency = (currency: string | undefined) => {
  if (currency !== undefined && !Intl.supportedValuesOf('currency').includes(currency)) {
    throw bodyValidationError(
      'currency',
      'Please provide a currency as a three-letter ISO 4217 code, such as PLN',
    );
  }
};
