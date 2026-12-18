-- The items on shopping lists. Each keeps its own copy of its name and category, and a link to
-- the catalog product it was picked from; deleting the category, the product or a user who
-- added, changed or checked it only clears that link (SET NULL), and deleting the list deletes
-- its items. Only a new table, so the release running while it is migrated is unaffected.

-- CreateTable
CREATE TABLE `shopping_list_items` (
    `id` INTEGER UNSIGNED NOT NULL AUTO_INCREMENT,
    `uuid` CHAR(36) NOT NULL,
    `listId` INTEGER UNSIGNED NOT NULL,
    `name` VARCHAR(64) NOT NULL,
    `description` VARCHAR(256) NULL,
    `quantity` VARCHAR(32) NULL,
    `priceMinor` INTEGER UNSIGNED NULL,
    `categoryId` INTEGER UNSIGNED NULL,
    `systemProductId` INTEGER UNSIGNED NULL,
    `userProductId` INTEGER UNSIGNED NULL,
    `checked` BOOLEAN NOT NULL DEFAULT false,
    `checkedAt` DATETIME(3) NULL,
    `checkedById` INTEGER UNSIGNED NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `createdById` INTEGER UNSIGNED NULL,
    `updatedAt` DATETIME(3) NOT NULL,
    `updatedById` INTEGER UNSIGNED NULL,

    UNIQUE INDEX `shopping_list_items_uuid_key`(`uuid`),
    INDEX `shopping_list_items_listId_idx`(`listId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `shopping_list_items` ADD CONSTRAINT `shopping_list_items_listId_fkey` FOREIGN KEY (`listId`) REFERENCES `shopping_lists`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `shopping_list_items` ADD CONSTRAINT `shopping_list_items_categoryId_fkey` FOREIGN KEY (`categoryId`) REFERENCES `shopping_categories`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `shopping_list_items` ADD CONSTRAINT `shopping_list_items_systemProductId_fkey` FOREIGN KEY (`systemProductId`) REFERENCES `system_products`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `shopping_list_items` ADD CONSTRAINT `shopping_list_items_userProductId_fkey` FOREIGN KEY (`userProductId`) REFERENCES `user_products`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `shopping_list_items` ADD CONSTRAINT `shopping_list_items_checkedById_fkey` FOREIGN KEY (`checkedById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `shopping_list_items` ADD CONSTRAINT `shopping_list_items_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `shopping_list_items` ADD CONSTRAINT `shopping_list_items_updatedById_fkey` FOREIGN KEY (`updatedById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
