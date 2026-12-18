-- Each shopping list gets its own currency, and each user a default one for their new lists, in
-- place of the one system-wide currency: changing that relabelled every stored price (prices are
-- kept in the currency's minor unit). Only added columns with defaults, so the release running
-- while it is migrated is unaffected. system_settings.currency stays until this release is in
-- production, then a later migration drops it.

-- AlterTable
ALTER TABLE `users` ADD COLUMN `currency` CHAR(3) NOT NULL DEFAULT 'USD';

-- AlterTable
ALTER TABLE `shopping_lists` ADD COLUMN `currency` CHAR(3) NOT NULL DEFAULT 'USD';

-- Everyone keeps the currency they saw: the system one, PLN while no admin had set one. New
-- accounts get USD from the column's default.
UPDATE `users`
SET `currency` = COALESCE((SELECT `currency` FROM `system_settings` WHERE `id` = 1), 'PLN');

UPDATE `shopping_lists`
SET `currency` = COALESCE((SELECT `currency` FROM `system_settings` WHERE `id` = 1), 'PLN');
