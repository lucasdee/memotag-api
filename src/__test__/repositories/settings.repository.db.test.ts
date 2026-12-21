import { describe, it, expect } from 'vitest';
import { DEFAULT_SETTINGS, settingsRepository } from '../../repositories/settings.repository';
import { prisma } from '../helpers/test-db';

describe('SettingsRepository', () => {
  it('returns the defaults while there is no settings row', async () => {
    await expect(settingsRepository.getSettings()).resolves.toEqual(DEFAULT_SETTINGS);
    expect(DEFAULT_SETTINGS).toEqual({
      registrationEnabled: true,
      emailVerificationRequired: false,
    });
  });

  it('creates the row on the first change and updates it after that', async () => {
    await expect(
      settingsRepository.updateSettings({ registrationEnabled: false }),
    ).resolves.toEqual({ registrationEnabled: false, emailVerificationRequired: false });
    await expect(settingsRepository.getSettings()).resolves.toEqual({
      registrationEnabled: false,
      emailVerificationRequired: false,
    });

    await settingsRepository.updateSettings({ registrationEnabled: true });

    await expect(settingsRepository.getSettings()).resolves.toEqual({
      registrationEnabled: true,
      emailVerificationRequired: false,
    });
    expect(await prisma.systemSettings.count()).toBe(1);
  });

  it('keeps the settings that a change leaves out', async () => {
    await settingsRepository.updateSettings({ registrationEnabled: false });
    await settingsRepository.updateSettings({ emailVerificationRequired: true });

    await expect(settingsRepository.updateSettings({})).resolves.toEqual({
      registrationEnabled: false,
      emailVerificationRequired: true,
    });
  });

  it('creates the row only once when first changes arrive at the same time', async () => {
    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        settingsRepository.updateSettings({ registrationEnabled: false }),
      ),
    );

    expect(results).toEqual(
      Array(5).fill({ registrationEnabled: false, emailVerificationRequired: false }),
    );
    expect(await prisma.systemSettings.count()).toBe(1);
  });

  it('matches the column defaults of a row created without values', async () => {
    await prisma.systemSettings.create({ data: { id: 1 } });

    await expect(settingsRepository.getSettings()).resolves.toEqual(DEFAULT_SETTINGS);
  });
});
