-- Who made a memo's last edit. Existing memos get NULL: who edited them before is unknown, and
-- the previous release, which never sets the column, keeps working while this one deploys.
-- Deleting the editor's account sets it back to NULL, so it doesn't block the deletion.

-- AlterTable
ALTER TABLE `memos` ADD COLUMN `updatedById` INTEGER UNSIGNED NULL;

-- AddForeignKey
ALTER TABLE `memos` ADD CONSTRAINT `memos_updatedById_fkey` FOREIGN KEY (`updatedById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
