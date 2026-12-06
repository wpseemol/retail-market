-- CreateTable
CREATE TABLE `support_tickets` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `ticket_number` VARCHAR(24) NOT NULL,
    `channel` ENUM('live_chat', 'ticket') NOT NULL DEFAULT 'ticket',
    `category` ENUM('order_issue', 'dispute', 'refund', 'payment', 'shipping', 'product', 'account', 'technical', 'payout', 'store', 'other') NOT NULL DEFAULT 'other',
    `priority` ENUM('low', 'normal', 'high', 'urgent') NOT NULL DEFAULT 'normal',
    `status` ENUM('open', 'in_progress', 'waiting_requester', 'resolved', 'closed') NOT NULL DEFAULT 'open',
    `tier` TINYINT UNSIGNED NOT NULL DEFAULT 1,
    `subject` VARCHAR(200) NOT NULL,
    `requester_id` BIGINT UNSIGNED NOT NULL,
    `requester_role` ENUM('super_admin', 'admin', 'moderator', 'vendor', 'customer') NOT NULL,
    `vendor_id` BIGINT UNSIGNED NULL,
    `order_id` BIGINT UNSIGNED NULL,
    `assigned_to_id` BIGINT UNSIGNED NULL,
    `requester_unread` BOOLEAN NOT NULL DEFAULT false,
    `staff_unread` BOOLEAN NOT NULL DEFAULT true,
    `last_message_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `resolved_at` DATETIME(3) NULL,
    `closed_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `support_tickets_ticket_number_key`(`ticket_number`),
    INDEX `support_tickets_requester_id_status_idx`(`requester_id`, `status`),
    INDEX `support_tickets_vendor_id_idx`(`vendor_id`),
    INDEX `support_tickets_status_tier_last_message_at_idx`(`status`, `tier`, `last_message_at`),
    INDEX `support_tickets_channel_status_idx`(`channel`, `status`),
    INDEX `support_tickets_assigned_to_id_idx`(`assigned_to_id`),
    INDEX `support_tickets_order_id_idx`(`order_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `support_messages` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `ticket_id` BIGINT UNSIGNED NOT NULL,
    `author_id` BIGINT UNSIGNED NULL,
    `author_role` ENUM('super_admin', 'admin', 'moderator', 'vendor', 'customer') NOT NULL,
    `kind` VARCHAR(16) NOT NULL DEFAULT 'message',
    `is_internal` BOOLEAN NOT NULL DEFAULT false,
    `body` TEXT NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `support_messages_ticket_id_id_idx`(`ticket_id`, `id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `support_settings` (
    `id` INTEGER NOT NULL DEFAULT 1,
    `live_chat_enabled` BOOLEAN NOT NULL DEFAULT true,
    `ticket_enabled` BOOLEAN NOT NULL DEFAULT true,
    `email_enabled` BOOLEAN NOT NULL DEFAULT true,
    `support_email` VARCHAR(255) NULL,
    `phone_enabled` BOOLEAN NOT NULL DEFAULT false,
    `support_phone` VARCHAR(30) NULL,
    `whatsapp_enabled` BOOLEAN NOT NULL DEFAULT false,
    `whatsapp_number` VARCHAR(30) NULL,
    `hours_text` VARCHAR(200) NULL,
    `response_time_text` VARCHAR(200) NULL,
    `updated_by` BIGINT UNSIGNED NULL,
    `updated_at` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `support_tickets` ADD CONSTRAINT `support_tickets_requester_id_fkey` FOREIGN KEY (`requester_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `support_tickets` ADD CONSTRAINT `support_tickets_assigned_to_id_fkey` FOREIGN KEY (`assigned_to_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `support_tickets` ADD CONSTRAINT `support_tickets_vendor_id_fkey` FOREIGN KEY (`vendor_id`) REFERENCES `vendors`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `support_tickets` ADD CONSTRAINT `support_tickets_order_id_fkey` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `support_messages` ADD CONSTRAINT `support_messages_ticket_id_fkey` FOREIGN KEY (`ticket_id`) REFERENCES `support_tickets`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `support_messages` ADD CONSTRAINT `support_messages_author_id_fkey` FOREIGN KEY (`author_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
