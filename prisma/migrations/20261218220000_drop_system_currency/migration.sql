-- Drops the system-wide currency, which 20261218200000_list_and_user_currency copied to every user
-- and list. The release before this one, in production since, no longer reads it: its queries on
-- system_settings select their columns by name.

-- That release still names `currency` when it creates the settings row, as Prisma writes the
-- schema's defaults, so its first settings change would fail while this runs. The row is created
-- here first, where there is none, with the defaults GET /settings already reports; that release
-- then only ever updates it.
INSERT IGNORE INTO `system_settings` (`id`, `registrationEnabled`, `updatedAt`)
VALUES (1, true, CURRENT_TIMESTAMP(3));

-- AlterTable
ALTER TABLE `system_settings` DROP COLUMN `currency`;
