-- Orders placed from now on reserve stock; older orders never did, so they default to false.
ALTER TABLE `orders` ADD COLUMN `stock_reserved` BOOLEAN NOT NULL DEFAULT false;
