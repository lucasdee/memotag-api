-- Lets new accounts confirm their email address with a code before they can log in, behind a
-- system setting that is off by default. emailVerifiedAt defaults to the current time, so every
-- existing user counts as confirmed, and so do users the release before this one creates while
-- migrations run: it writes rows without naming the new columns.

-- AlterTable
ALTER TABLE `system_settings` ADD COLUMN `emailVerificationRequired` BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE `users` ADD COLUMN `emailCodeAttempts` TINYINT UNSIGNED NOT NULL DEFAULT 0,
    ADD COLUMN `emailCodeExpiresAt` DATETIME(3) NULL,
    ADD COLUMN `emailCodeHash` CHAR(128) NULL,
    ADD COLUMN `emailVerifiedAt` DATETIME(3) NULL DEFAULT CURRENT_TIMESTAMP(3);
