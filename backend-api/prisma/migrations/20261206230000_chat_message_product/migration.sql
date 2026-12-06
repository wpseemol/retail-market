-- A chat message can show a product card (details, photo, price, link).
ALTER TABLE `store_chat_messages` ADD COLUMN `product_id` BIGINT UNSIGNED NULL;

-- CreateIndex
CREATE INDEX `store_chat_messages_product_id_idx` ON `store_chat_messages`(`product_id`);

-- AddForeignKey
ALTER TABLE `store_chat_messages` ADD CONSTRAINT `store_chat_messages_product_id_fkey` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- The old "About this product: <name>\n<url>/shop/<slug>" text messages become product cards.
UPDATE `store_chat_messages` m
JOIN `products` p ON m.`body` LIKE CONCAT('About this product: %', CHAR(10), '%/shop/', p.`slug`)
SET m.`product_id` = p.`id`, m.`body` = ''
WHERE m.`body` LIKE 'About this product: %' AND m.`product_id` IS NULL;
