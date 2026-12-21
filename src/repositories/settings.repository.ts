import { prisma } from '../config/db';
import { isPrismaError } from '../utils/prismaError';
import { SystemSettingsGetPayload, SystemSettingsSelect } from '../generated/prisma/models';

/**
 * Allowlist of the system settings returned to API clients.
 * New columns stay private until they are explicitly added here.
 */
const publicSettingsSelect = {
  registrationEnabled: true,
  emailVerificationRequired: true,
} satisfies SystemSettingsSelect;

type PublicSettings = SystemSettingsGetPayload<{ select: typeof publicSettingsSelect }>;

/** The settings are a single row with this id. */
const SETTINGS_ID = 1;

/** The settings until an admin changes one; they match the column defaults in schema.prisma. */
export const DEFAULT_SETTINGS: PublicSettings = {
  registrationEnabled: true,
  emailVerificationRequired: false,
};

class SettingsRepository {
  /** The current settings, or the defaults while no admin has changed any. */
  async getSettings(): Promise<PublicSettings> {
    const settings = await prisma.systemSettings.findUnique({
      where: { id: SETTINGS_ID },
      select: publicSettingsSelect,
    });
    return settings ?? DEFAULT_SETTINGS;
  }

  /** Changes the given settings, creating the row on the first change, and returns them all. */
  async updateSettings(changes: Partial<PublicSettings>): Promise<PublicSettings> {
    const upsert = () =>
      prisma.systemSettings.upsert({
        where: { id: SETTINGS_ID },
        create: { id: SETTINGS_ID, ...changes },
        update: changes,
        select: publicSettingsSelect,
      });

    try {
      return await upsert();
    } catch (err) {
      // On MySQL, Prisma's upsert reads and then creates or updates, so two first changes at
      // once can both try to create the row. The primary key rejects one of them; by then the
      // row exists, so trying again updates it.
      if (isPrismaError(err, 'P2002')) {
        return await upsert();
      }
      throw err;
    }
  }
}

export const settingsRepository = new SettingsRepository();
