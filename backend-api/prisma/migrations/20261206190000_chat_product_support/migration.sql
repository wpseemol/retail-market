-- Platform (moderator) chats have no store; chats can point at the product being discussed.
ALTER TABLE `store_chats` MODIFY `vendor_id` BIGINT UNSIGNED NULL,
    ADD COLUMN `product_id` BIGINT UNSIGNED NULL;

-- CreateIndex
CREATE INDEX `store_chats_product_id_idx` ON `store_chats`(`product_id`);

-- AddForeignKey
ALTER TABLE `store_chats` ADD CONSTRAINT `store_chats_product_id_fkey` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
