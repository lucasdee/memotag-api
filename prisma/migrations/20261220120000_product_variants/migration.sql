-- Gives products variants, such as the sizes of bin bags, with an optional default, and lets an
-- item keep the variant it was picked as. Nullable columns without defaults: the release before
-- this one, still running while migrations do, writes rows without naming them.

-- AlterTable
ALTER TABLE `system_products` ADD COLUMN `defaultVariant` VARCHAR(32) NULL,
    ADD COLUMN `variants` JSON NULL;

-- AlterTable
ALTER TABLE `user_products` ADD COLUMN `defaultVariant` VARCHAR(32) NULL,
    ADD COLUMN `variants` JSON NULL;

-- AlterTable
ALTER TABLE `shopping_list_items` ADD COLUMN `variant` VARCHAR(32) NULL;
