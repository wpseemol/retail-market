-- Shoppers can delete (hide) a chat; the super admin picks how long chats are kept.
ALTER TABLE `store_chats` ADD COLUMN `customer_deleted_at` DATETIME(3) NULL;

-- CreateTable
CREATE TABLE `chat_settings` (
    `id` INTEGER NOT NULL DEFAULT 1,
    `retention_months` INTEGER NULL,
    `last_purge_at` DATETIME(3) NULL,
    `last_purge_count` INTEGER NOT NULL DEFAULT 0,
    `updated_by` BIGINT UNSIGNED NULL,
    `updated_at` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
