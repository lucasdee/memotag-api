import { describe, it, expect, vi, beforeEach } from 'vitest';
import { settingsService } from '../../services/settings.service';
import { settingsRepository } from '../../repositories/settings.repository';
import { userRepository } from '../../repositories/user.repository';
import { ForbiddenError } from '../../errors';

vi.mock('../../repositories/settings.repository', () => ({
  settingsRepository: { getSettings: vi.fn(), updateSettings: vi.fn() },
}));

vi.mock('../../repositories/user.repository', () => ({
  userRepository: { findById: vi.fn() },
}));

const settings = vi.mocked(settingsRepository);
const users = vi.mocked(userRepository);

beforeEach(() => {
  vi.resetAllMocks();
});

describe('SettingsService.getSettings', () => {
  it('returns the stored settings', async () => {
    settings.getSettings.mockResolvedValue({ registrationEnabled: false, currency: 'PLN' });

    await expect(settingsService.getSettings()).resolves.toEqual({
      registrationEnabled: false,
      currency: 'PLN',
    });
  });
});

describe('SettingsService.updateSettings', () => {
  it('changes the settings for an admin', async () => {
    users.findById.mockResolvedValue({ role: 'ADMIN' } as never);
    settings.updateSettings.mockResolvedValue({ registrationEnabled: false, currency: 'PLN' });

    const result = await settingsService.updateSettings(1, { registrationEnabled: false });

    expect(result).toEqual({ registrationEnabled: false, currency: 'PLN' });
    expect(users.findById).toHaveBeenCalledWith(1);
    expect(settings.updateSettings).toHaveBeenCalledWith({ registrationEnabled: false });
  });

  it.each([
    ['a USER', { role: 'USER' }],
    ['a MOD', { role: 'MOD' }],
    ['a deleted user', null],
  ])('forbids %s', async (_label, user) => {
    users.findById.mockResolvedValue(user as never);

    await expect(settingsService.updateSettings(1, { registrationEnabled: false })).rejects.toThrow(
      new ForbiddenError('SETTINGS_ADMIN_ONLY', 'Only admins can change the system settings'),
    );
    expect(settings.updateSettings).not.toHaveBeenCalled();
  });
});
