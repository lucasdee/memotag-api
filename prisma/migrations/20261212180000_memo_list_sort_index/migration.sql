-- The second of two steps (the first is 20261212120000_assignment_memo_sort_key): the copies of
-- each memo's createdAt and uuid on its assignments become required, and are indexed with the
-- user, so GET /memos reads a page from the index instead of sorting all of the user's memos
-- (see docs/memo-list-paging.md).
--
-- The release before this one sets the copies on every new assignment, but the one before it
-- created assignments without them while the first step's migration ran. Those are filled in
-- first, or NOT NULL would fail.

UPDATE `memos_on_users` AS `mou`
    INNER JOIN `memos` AS `m` ON `m`.`id` = `mou`.`memoId`
SET `mou`.`memoCreatedAt` = `m`.`createdAt`, `mou`.`memoUuid` = `m`.`uuid`
WHERE `mou`.`memoCreatedAt` IS NULL OR `mou`.`memoUuid` IS NULL;

-- AlterTable
ALTER TABLE `memos_on_users` MODIFY `memoCreatedAt` DATETIME(3) NOT NULL,
    MODIFY `memoUuid` CHAR(36) NOT NULL;

-- CreateIndex
CREATE INDEX `memos_on_users_userId_memoCreatedAt_memoUuid_idx` ON `memos_on_users`(`userId`, `memoCreatedAt`, `memoUuid`);
