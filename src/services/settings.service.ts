import { settingsRepository } from '../repositories/settings.repository';
import { userRepository } from '../repositories/user.repository';
import { SystemSettings, SystemSettingsUpdateRequest } from '../dtos/settings.dto';
import { requireGlobalAdmin } from './globalAdmin';

class SettingsService {
  /** The system settings, which anyone may read. */
  async getSettings(): Promise<SystemSettings> {
    return settingsRepository.getSettings();
  }

  /**
   * Changes the system settings. Only users whose global role is ADMIN may. Turning email
   * confirmation off confirms the accounts still waiting for their code: off means nobody is asked
   * for one, and so an unconfirmed account is always one that never logged in.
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
    const settings = await settingsRepository.updateSettings(changes);
    if (changes.emailVerificationRequired === false) await userRepository.confirmPendingEmails();
    return settings;
  }
}

export const settingsService = new SettingsService();
