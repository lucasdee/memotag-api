-- System settings that admins change at runtime, starting with whether registration is open.
-- They are one row, id 1, which the first change creates; without it every setting has its
-- default, so registration stays open until an admin turns it off. Only a new table, so the
-- release running while it is migrated is unaffected.

-- CreateTable
CREATE TABLE `system_settings` (
    `id` TINYINT UNSIGNED NOT NULL,
    `registrationEnabled` BOOLEAN NOT NULL DEFAULT true,
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

