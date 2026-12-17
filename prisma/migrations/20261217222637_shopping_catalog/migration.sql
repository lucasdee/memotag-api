-- The shopping catalog: categories in a global order, products for everyone, and each user's own
-- products, plus the currency prices are in (PLN until an admin changes it). Only new tables and a
-- column with a default, so the release running while it is migrated is unaffected. Deleting a
-- category leaves its products without one, and deleting an account deletes the user's products.

-- AlterTable
ALTER TABLE `system_settings` ADD COLUMN `currency` CHAR(3) NOT NULL DEFAULT 'PLN';

-- CreateTable
CREATE TABLE `shopping_categories` (
    `id` INTEGER UNSIGNED NOT NULL AUTO_INCREMENT,
    `uuid` CHAR(36) NOT NULL,
    `name` VARCHAR(64) NOT NULL,
    `position` INTEGER UNSIGNED NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `shopping_categories_uuid_key`(`uuid`),
    UNIQUE INDEX `shopping_categories_name_key`(`name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `system_products` (
    `id` INTEGER UNSIGNED NOT NULL AUTO_INCREMENT,
    `uuid` CHAR(36) NOT NULL,
    `name` VARCHAR(64) NOT NULL,
    `categoryId` INTEGER UNSIGNED NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `system_products_uuid_key`(`uuid`),
    UNIQUE INDEX `system_products_name_key`(`name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `user_products` (
    `id` INTEGER UNSIGNED NOT NULL AUTO_INCREMENT,
    `uuid` CHAR(36) NOT NULL,
    `userId` INTEGER UNSIGNED NOT NULL,
    `name` VARCHAR(64) NOT NULL,
    `categoryId` INTEGER UNSIGNED NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `user_products_uuid_key`(`uuid`),
    UNIQUE INDEX `user_products_userId_name_key`(`userId`, `name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `system_products` ADD CONSTRAINT `system_products_categoryId_fkey` FOREIGN KEY (`categoryId`) REFERENCES `shopping_categories`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `user_products` ADD CONSTRAINT `user_products_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `user_products` ADD CONSTRAINT `user_products_categoryId_fkey` FOREIGN KEY (`categoryId`) REFERENCES `shopping_categories`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
