-- A chat the shopper (or store owner) deleted is "closed": only admins / super admins keep seeing it
-- until the retention clean-up removes it. The next message reopens it.
ALTER TABLE `store_chats` ADD COLUMN `closed` BOOLEAN NOT NULL DEFAULT false;

-- Chats deleted before this change and not written to since are closed too.
UPDATE `store_chats` SET `closed` = true
WHERE `customer_deleted_at` IS NOT NULL AND `last_message_at` <= `customer_deleted_at`;

-- CreateIndex
CREATE INDEX `store_chats_closed_customer_deleted_at_idx` ON `store_chats`(`closed`, `customer_deleted_at`);
