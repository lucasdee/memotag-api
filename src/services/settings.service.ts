import { settingsRepository } from '../repositories/settings.repository';
import { SystemSettings, SystemSettingsUpdateRequest } from '../dtos/settings.dto';
import { bodyValidationError } from '../utils/bodyValidationError';
import { requireGlobalAdmin } from './globalAdmin';

class SettingsService {
  /** The system settings, which anyone may read. */
  async getSettings(): Promise<SystemSettings> {
    return settingsRepository.getSettings();
  }

  /**
   * Changes the system settings. Only users whose global role is ADMIN may. A currency must be
   * one the runtime knows (`Intl`), so that clients can format prices in it.
   */
  async updateSettings(
    userId: number,
    changes: SystemSettingsUpdateRequest,
  ): Promise<SystemSettings> {
    await requireGlobalAdmin(
      userId,
      'SETTINGS_ADMIN_ONLY',
      'Only admins can change the system settings',
    );
    const { currency } = changes;
    if (currency !== undefined && !Intl.supportedValuesOf('currency').includes(currency)) {
      throw bodyValidationError(
        'currency',
        'Please provide a currency as a three-letter ISO 4217 code, such as PLN',
      );
    }
    return settingsRepository.updateSettings(changes);
  }
}

export const settingsService = new SettingsService();
