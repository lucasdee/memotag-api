-- Assignments get copies of their memo's createdAt and uuid, which never change, so that a later
-- index on (userId, memoCreatedAt, memoUuid) can read a user's memo list newest first without
-- sorting all of their memos (see docs/memo-list-paging.md).
--
-- This is the first of two steps. Migrations run while the previous release still serves
-- requests, and it creates assignments without the copies. So the columns start nullable, the
-- existing rows are filled in here, and the release that comes with this migration fills them in
-- for every new assignment. The next step fills in what was created in between, makes them
-- NOT NULL, adds the index and sorts the list by them.

-- AlterTable
ALTER TABLE `memos_on_users` ADD COLUMN `memoCreatedAt` DATETIME(3) NULL,
    ADD COLUMN `memoUuid` CHAR(36) NULL;

UPDATE `memos_on_users` AS `mou`
    INNER JOIN `memos` AS `m` ON `m`.`id` = `mou`.`memoId`
SET `mou`.`memoCreatedAt` = `m`.`createdAt`, `mou`.`memoUuid` = `m`.`uuid`;
