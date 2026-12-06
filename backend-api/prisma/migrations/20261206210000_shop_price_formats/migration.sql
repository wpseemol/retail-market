-- Storefront price look: code ("BDT 82,990"), tk ("Tk 10,800"), symbol_after ("24,999৳"), symbol_before ("৳24,999").
ALTER TABLE `site_settings`
  ADD COLUMN `shop_card_price_format` VARCHAR(16) NOT NULL DEFAULT 'code',
  ADD COLUMN `shop_page_price_format` VARCHAR(16) NOT NULL DEFAULT 'code';
