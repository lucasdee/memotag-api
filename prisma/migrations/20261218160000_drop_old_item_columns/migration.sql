-- Drops the items' free-text quantity and whole-item price, which 20261218120000_item_quantity_units
-- moved to description and unitPriceMinor. The release before this one, in production since, no
-- longer reads or writes them: every query on items selects its columns by name.

-- AlterTable
ALTER TABLE `shopping_list_items` DROP COLUMN `priceMinor`,
    DROP COLUMN `quantity`;
