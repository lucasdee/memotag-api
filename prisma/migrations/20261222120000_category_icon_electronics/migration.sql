-- Adds the ELECTRONICS icon. It goes last, so MySQL only changes the column's metadata instead of
-- copying the table, and the previous release, which never sends it, keeps working meanwhile.

-- AlterTable
ALTER TABLE `shopping_categories` MODIFY `icon` ENUM('FRUIT', 'VEGETABLES', 'BREAD', 'DAIRY', 'MEAT', 'COLD_CUTS', 'FISH_SEAFOOD', 'FROZEN', 'PASTA_RICE_GRAINS', 'BAKING', 'CANNED_PRESERVES', 'SPICES', 'SAUCES_CONDIMENTS', 'OILS_VINEGARS', 'SWEETS', 'SALTY_SNACKS', 'COFFEE_TEA', 'DRINKS', 'ALCOHOL', 'READY_MEALS', 'HOUSEHOLD_CHEMICALS', 'COSMETICS_HYGIENE', 'PAPER_PRODUCTS', 'BABY', 'PETS', 'ELECTRONICS') NULL;
