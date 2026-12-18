-- Gives shopping categories an icon, one of the drawings the PWA has. Nullable without a default:
-- the release before this one, still running while migrations do, creates categories without
-- naming the column.

-- AlterTable
ALTER TABLE `shopping_categories` ADD COLUMN `icon` ENUM('FRUIT', 'VEGETABLES', 'BREAD', 'DAIRY', 'MEAT', 'COLD_CUTS', 'FISH_SEAFOOD', 'FROZEN', 'PASTA_RICE_GRAINS', 'BAKING', 'CANNED_PRESERVES', 'SPICES', 'SAUCES_CONDIMENTS', 'OILS_VINEGARS', 'SWEETS', 'SALTY_SNACKS', 'COFFEE_TEA', 'DRINKS', 'ALCOHOL', 'READY_MEALS', 'HOUSEHOLD_CHEMICALS', 'COSMETICS_HYGIENE', 'PAPER_PRODUCTS', 'BABY', 'PETS') NULL;
