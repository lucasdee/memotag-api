import { settingsRepository } from '../repositories/settings.repository';
import { SystemSettings, SystemSettingsUpdateRequest } from '../dtos/settings.dto';
import { requireGlobalAdmin } from './globalAdmin';

class SettingsService {
  /** The system settings, which anyone may read. */
  async getSettings(): Promise<SystemSettings> {
    return settingsRepository.getSettings();
  }

  /** Changes the system settings. Only users whose global role is ADMIN may. */
  async updateSettings(
    userId: number,
    changes: SystemSettingsUpdateRequest,
  ): Promise<SystemSettings> {
    await requireGlobalAdmin(
      userId,
      'SETTINGS_ADMIN_ONLY',
      'Only admins can change the system settings',
    );
    return settingsRepository.updateSettings(changes);
  }
}

export const settingsService = new SettingsService();
