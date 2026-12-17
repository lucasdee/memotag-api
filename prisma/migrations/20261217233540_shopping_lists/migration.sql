-- Shopping lists, shared like memos: their assignments, with copies of the list's creation time
-- and uuid for the newest-first index, and their links to the tags memos use too. Only new
-- tables, so the release running while it is migrated is unaffected. The user foreign keys
-- restrict, like the memo ones: deleting an account removes the user's lists and assignments
-- first (UserRepository.deleteUserWithContent).

-- CreateTable
CREATE TABLE `shopping_lists` (
    `id` INTEGER UNSIGNED NOT NULL AUTO_INCREMENT,
    `uuid` CHAR(36) NOT NULL,
    `title` VARCHAR(128) NOT NULL,
    `description` TEXT NOT NULL,
    `authorId` INTEGER UNSIGNED NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `version` INTEGER UNSIGNED NOT NULL DEFAULT 1,
    `updatedAt` DATETIME(3) NOT NULL,
    `updatedById` INTEGER UNSIGNED NULL,

    UNIQUE INDEX `shopping_lists_uuid_key`(`uuid`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `shopping_lists_on_users` (
    `listId` INTEGER UNSIGNED NOT NULL,
    `userId` INTEGER UNSIGNED NOT NULL,
    `assignedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `assignedById` INTEGER UNSIGNED NOT NULL,
    `role` ENUM('USER', 'MOD', 'ADMIN') NOT NULL DEFAULT 'USER',
    `listCreatedAt` DATETIME(3) NOT NULL,
    `listUuid` CHAR(36) NOT NULL,

    INDEX `shopping_lists_on_users_userId_listCreatedAt_listUuid_idx`(`userId`, `listCreatedAt`, `listUuid`),
    PRIMARY KEY (`listId`, `userId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `shopping_lists_on_tags` (
    `listId` INTEGER UNSIGNED NOT NULL,
    `tagId` INTEGER UNSIGNED NOT NULL,

    INDEX `shopping_lists_on_tags_tagId_idx`(`tagId`),
    PRIMARY KEY (`listId`, `tagId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `shopping_lists` ADD CONSTRAINT `shopping_lists_authorId_fkey` FOREIGN KEY (`authorId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `shopping_lists` ADD CONSTRAINT `shopping_lists_updatedById_fkey` FOREIGN KEY (`updatedById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `shopping_lists_on_users` ADD CONSTRAINT `shopping_lists_on_users_listId_fkey` FOREIGN KEY (`listId`) REFERENCES `shopping_lists`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `shopping_lists_on_users` ADD CONSTRAINT `shopping_lists_on_users_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `shopping_lists_on_users` ADD CONSTRAINT `shopping_lists_on_users_assignedById_fkey` FOREIGN KEY (`assignedById`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `shopping_lists_on_tags` ADD CONSTRAINT `shopping_lists_on_tags_listId_fkey` FOREIGN KEY (`listId`) REFERENCES `shopping_lists`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `shopping_lists_on_tags` ADD CONSTRAINT `shopping_lists_on_tags_tagId_fkey` FOREIGN KEY (`tagId`) REFERENCES `tags`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
