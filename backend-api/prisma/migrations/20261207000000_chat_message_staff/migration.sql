-- Messages written by website support (not by the store) are flagged so every screen can show them differently.
ALTER TABLE `store_chat_messages` ADD COLUMN `staff` BOOLEAN NOT NULL DEFAULT false;

-- Existing replies in platform (support) chats were all written by website support.
UPDATE `store_chat_messages` m
JOIN `store_chats` c ON c.`id` = m.`chat_id`
SET m.`staff` = true
WHERE m.`side` = 'store' AND c.`vendor_id` IS NULL;

-- Existing replies in a store's chat written by a super admin / admin / moderator who is not on that store's team.
UPDATE `store_chat_messages` m
JOIN `store_chats` c ON c.`id` = m.`chat_id`
JOIN `users` u ON u.`id` = m.`sender_id`
SET m.`staff` = true
WHERE m.`side` = 'store'
  AND c.`vendor_id` IS NOT NULL
  AND u.`role` IN ('super_admin', 'admin', 'moderator')
  AND NOT EXISTS (SELECT 1 FROM `vendors` v WHERE v.`id` = c.`vendor_id` AND v.`user_id` = u.`id`)
  AND NOT EXISTS (SELECT 1 FROM `vendor_members` vm WHERE vm.`vendor_id` = c.`vendor_id` AND vm.`user_id` = u.`id`);
