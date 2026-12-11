import { settingsRepository } from '../repositories/settings.repository';
import { userRepository } from '../repositories/user.repository';
import { SystemSettings, SystemSettingsUpdateRequest } from '../dtos/settings.dto';
import { ForbiddenError } from '../errors';
import { Role } from '../generated/prisma/enums';

export class SettingsService {
  /** The system settings, which anyone may read. */
  async getSettings(): Promise<SystemSettings> {
    return settingsRepository.getSettings();
  }

  /** Changes the system settings. Only users whose global role is ADMIN may. */
  async updateSettings(
    userId: number,
    changes: SystemSettingsUpdateRequest,
  ): Promise<SystemSettings> {
    // The role is read from the database rather than the token, so that a user whose role
    // was lowered loses the right at once, and a deleted user is refused.
    const user = await userRepository.findById(userId);
    if (user?.role !== Role.ADMIN) {
      throw new ForbiddenError('SETTINGS_ADMIN_ONLY', 'Only admins can change the system settings');
    }

    return settingsRepository.updateSettings(changes);
  }
}

export const settingsService = new SettingsService();
