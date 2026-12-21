import { describe, it, expect, vi, beforeEach } from 'vitest';
import { settingsService } from '../../services/settings.service';
import { settingsRepository } from '../../repositories/settings.repository';
import { userRepository } from '../../repositories/user.repository';
import { ForbiddenError } from '../../errors';

vi.mock('../../repositories/settings.repository', () => ({
  settingsRepository: { getSettings: vi.fn(), updateSettings: vi.fn() },
}));

vi.mock('../../repositories/user.repository', () => ({
  userRepository: { findById: vi.fn(), confirmPendingEmails: vi.fn() },
}));

const settings = vi.mocked(settingsRepository);
const users = vi.mocked(userRepository);

const STORED = { registrationEnabled: false, emailVerificationRequired: false };

beforeEach(() => {
  vi.resetAllMocks();
});

describe('SettingsService.getSettings', () => {
  it('returns the stored settings', async () => {
    settings.getSettings.mockResolvedValue(STORED);

    await expect(settingsService.getSettings()).resolves.toEqual(STORED);
  });
});

describe('SettingsService.updateSettings', () => {
  it('changes the settings for an admin', async () => {
    users.findById.mockResolvedValue({ role: 'ADMIN' } as never);
    settings.updateSettings.mockResolvedValue(STORED);

    const result = await settingsService.updateSettings(1, { registrationEnabled: false });

    expect(result).toEqual(STORED);
    expect(users.findById).toHaveBeenCalledWith(1);
    expect(settings.updateSettings).toHaveBeenCalledWith({ registrationEnabled: false });
    expect(users.confirmPendingEmails).not.toHaveBeenCalled();
  });

  it('confirms the accounts waiting for their code when email confirmation is turned off', async () => {
    users.findById.mockResolvedValue({ role: 'ADMIN' } as never);
    settings.updateSettings.mockResolvedValue(STORED);

    await settingsService.updateSettings(1, { emailVerificationRequired: false });

    expect(settings.updateSettings).toHaveBeenCalledWith({ emailVerificationRequired: false });
    expect(users.confirmPendingEmails).toHaveBeenCalledOnce();
  });

  it('confirms nobody when email confirmation is turned on', async () => {
    users.findById.mockResolvedValue({ role: 'ADMIN' } as never);
    settings.updateSettings.mockResolvedValue({ ...STORED, emailVerificationRequired: true });

    await settingsService.updateSettings(1, { emailVerificationRequired: true });

    expect(users.confirmPendingEmails).not.toHaveBeenCalled();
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
    expect(users.confirmPendingEmails).not.toHaveBeenCalled();
  });
});
