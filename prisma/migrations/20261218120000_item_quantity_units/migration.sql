-- Shopping list items get a numeric quantity (`amount`, as `quantity` still holds the old text)
-- with a unit, and a price per unit; products get the unit their items start with. Only added
-- columns with defaults, so the release running while it is migrated is unaffected. The old
-- `quantity` and `priceMinor` stay until this release is in production, then a later migration
-- drops them.

-- AlterTable
ALTER TABLE `system_products` ADD COLUMN `unit` ENUM('PIECE', 'KG', 'L', 'PACK', 'M') NOT NULL DEFAULT 'PIECE';

-- AlterTable
ALTER TABLE `user_products` ADD COLUMN `unit` ENUM('PIECE', 'KG', 'L', 'PACK', 'M') NOT NULL DEFAULT 'PIECE';

-- AlterTable
ALTER TABLE `shopping_list_items` ADD COLUMN `amount` DECIMAL(6, 2) NOT NULL DEFAULT 1,
    ADD COLUMN `unit` ENUM('PIECE', 'KG', 'L', 'PACK', 'M') NOT NULL DEFAULT 'PIECE',
    ADD COLUMN `unitPriceMinor` INTEGER UNSIGNED NULL;

-- An old price was for the whole item: as the price of its one piece, every total stays the same.
UPDATE `shopping_list_items` SET `unitPriceMinor` = `priceMinor`;

-- A free-text quantity, such as "2 l" or "a few", can't be read as a number reliably, so it is
-- kept in front of the item's note instead.
UPDATE `shopping_list_items`
SET `description` = LEFT(CONCAT_WS(' · ', `quantity`, `description`), 256)
WHERE `quantity` IS NOT NULL;
