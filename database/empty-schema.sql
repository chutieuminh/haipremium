-- MySQL 8.0.16+; new installations only. Existing databases use db:migrate.
-- Structure only. No customer data, sessions, credentials or DROP statements.
CREATE DATABASE IF NOT EXISTS `haipremium` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE `haipremium`;
SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS `categories` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `code` varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL,
  `name` varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL,
  `slug` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` text COLLATE utf8mb4_unicode_ci,
  `icon` varchar(80) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `accent` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT '#1689D8',
  `isActive` tinyint(1) NOT NULL DEFAULT 1,
  `createdAt` datetime NOT NULL,
  `updatedAt` datetime NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `code` (`code`),
  UNIQUE KEY `slug` (`slug`),
  KEY `categories_is_active` (`isActive`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `coupons` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `code` varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `discountType` enum('PERCENTAGE', 'FIXED_AMOUNT') COLLATE utf8mb4_unicode_ci NOT NULL,
  `discountValue` decimal(12, 2) NOT NULL,
  `minimumOrderValue` decimal(12,2) NOT NULL DEFAULT 0,
  `maximumDiscount` decimal(12, 2) DEFAULT NULL,
  `usageLimit` int unsigned DEFAULT NULL,
  `usageLimitPerUser` int unsigned NOT NULL DEFAULT 1,
  `usedCount` int unsigned NOT NULL DEFAULT 0,
  `startDate` datetime DEFAULT NULL,
  `endDate` datetime DEFAULT NULL,
  `isActive` tinyint(1) NOT NULL DEFAULT 1,
  `createdAt` datetime NOT NULL,
  `updatedAt` datetime NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `code` (`code`),
  KEY `coupons_is_active_start_date_end_date` (`isActive`, `startDate`, `endDate`),
  CONSTRAINT `hp_coupon_value` CHECK (`discountValue` >= 0 AND (`discountType` <> 'PERCENTAGE' OR `discountValue` <= 100) AND `minimumOrderValue` >= 0 AND (`maximumDiscount` IS NULL OR `maximumDiscount` >= 0)),
  CONSTRAINT `hp_coupon_dates` CHECK (`startDate` IS NULL OR `endDate` IS NULL OR `startDate` <= `endDate`),
  CONSTRAINT `hp_coupon_limit` CHECK (`usageLimitPerUser` >= 1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `products` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(180) COLLATE utf8mb4_unicode_ci NOT NULL,
  `sortOrder` int unsigned NOT NULL DEFAULT 0,
  `slug` varchar(190) COLLATE utf8mb4_unicode_ci NOT NULL,
  `shortDescription` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `description` longtext COLLATE utf8mb4_unicode_ci,
  `logo` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `originalPrice` decimal(12, 2) NOT NULL DEFAULT '0.00',
  `basePrice` decimal(12, 2) NOT NULL DEFAULT '0.00',
  `status` enum('active','inactive') NOT NULL DEFAULT 'active',
  `isFeatured` tinyint(1) NOT NULL DEFAULT 0,
  `isBestSeller` tinyint(1) NOT NULL DEFAULT 0,
  `warrantyDescription` text COLLATE utf8mb4_unicode_ci,
  `usageInstructions` text COLLATE utf8mb4_unicode_ci,
  `terms` text COLLATE utf8mb4_unicode_ci,
  `features` json DEFAULT NULL,
  `badge` varchar(80) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `soldCount` int unsigned NOT NULL DEFAULT 0,
  `viewCount` int unsigned NOT NULL DEFAULT 0,
  `averageRating` decimal(3, 2) DEFAULT '0.00',
  `reviewCount` int unsigned DEFAULT '0',
  `seoTitle` varchar(190) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `seoDescription` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `createdAt` datetime NOT NULL,
  `updatedAt` datetime NOT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `categoryId` int unsigned NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `slug` (`slug`),
  KEY `products_status` (`status`),
  KEY `products_is_featured` (`isFeatured`),
  KEY `products_is_best_seller` (`isBestSeller`),
  KEY `products_created_at` (`createdAt`),
  KEY `products_category_id_status` (`categoryId`, `status`),
  CONSTRAINT `products_ibfk_1` FOREIGN KEY (`categoryId`) REFERENCES `categories` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `hp_product_price` CHECK (`originalPrice` >= 0 AND `basePrice` >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `settings` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `key` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `value` text COLLATE utf8mb4_unicode_ci,
  `type` enum('text', 'number', 'boolean', 'json', 'secret') COLLATE utf8mb4_unicode_ci DEFAULT 'text',
  `createdAt` datetime NOT NULL,
  `updatedAt` datetime NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `key` (`key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `users` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `fullName` varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL,
  `email` varchar(190) COLLATE utf8mb4_unicode_ci NOT NULL,
  `phone` varchar(30) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `passwordHash` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `googleSubject` varchar(255) COLLATE utf8mb4_bin DEFAULT NULL,
  `adminPermissions` json DEFAULT NULL,
  `internalNote` text DEFAULT NULL,
  `avatar` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `role` enum('customer', 'admin') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'customer',
  `status` enum('active', 'blocked') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'active',
  `createdAt` datetime NOT NULL,
  `updatedAt` datetime NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `email` (`email`),
  UNIQUE KEY `hp_users_google_subject` (`googleSubject`),
  KEY `users_role_status` (`role`, `status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `audit_logs` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `action` varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL,
  `entityType` varchar(80) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `entityId` varchar(80) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `metadata` json DEFAULT NULL,
  `ipAddress` varchar(80) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `createdAt` datetime NOT NULL,
  `actorUserId` int unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `actorUserId` (`actorUserId`),
  KEY `audit_logs_action` (`action`),
  KEY `audit_logs_created_at` (`createdAt`),
  CONSTRAINT `audit_logs_ibfk_1` FOREIGN KEY (`actorUserId`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `carts` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `createdAt` datetime NOT NULL,
  `updatedAt` datetime NOT NULL,
  `userId` int unsigned NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `carts_user_id` (`userId`),
  CONSTRAINT `carts_ibfk_1` FOREIGN KEY (`userId`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `orders` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `orderCode` varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL,
  `customerName` varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL,
  `customerEmail` varchar(190) COLLATE utf8mb4_unicode_ci NOT NULL,
  `customerPhone` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL,
  `note` text COLLATE utf8mb4_unicode_ci,
  `subtotal` decimal(12, 2) NOT NULL,
  `discountAmount` decimal(12, 2) NOT NULL DEFAULT '0.00',
  `extraCost` decimal(12,2) NOT NULL DEFAULT 0,
  `total` decimal(12, 2) NOT NULL,
  `orderStatus` enum('pending', 'pending_payment', 'payment_review', 'paid', 'processing', 'completed', 'cancelled', 'refunded') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'pending',
  `internalNote` text COLLATE utf8mb4_unicode_ci,
  `completedAt` datetime DEFAULT NULL,
  `telegramPending` tinyint(1) NOT NULL DEFAULT 0,
  `telegramNextAttemptAt` datetime DEFAULT NULL,
  `telegramAttempts` int unsigned NOT NULL DEFAULT 0,
  `renewalItemId` int unsigned DEFAULT NULL,
  `renewalOrderCode` varchar(40) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `createdAt` datetime NOT NULL,
  `updatedAt` datetime NOT NULL,
  `userId` int unsigned NOT NULL,
  `couponId` int unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `hp_orders_finance` (`orderStatus`,`completedAt`),
  KEY `hp_orders_telegram_due` (`telegramPending`,`telegramNextAttemptAt`),
  UNIQUE KEY `orderCode` (`orderCode`),
  KEY `couponId` (`couponId`),
  KEY `orders_user_id_created_at` (`userId`, `createdAt`),
  KEY `orders_order_status` (`orderStatus`),
  KEY `orders_created_at` (`createdAt`),
  CONSTRAINT `orders_ibfk_1` FOREIGN KEY (`userId`) REFERENCES `users` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `orders_ibfk_2` FOREIGN KEY (`couponId`) REFERENCES `coupons` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  KEY `hp_orders_expiry` (`orderStatus`, `createdAt`, `orderCode`),
  KEY `hp_orders_renewal` (`userId`, `renewalItemId`, `orderStatus`),
  CONSTRAINT `hp_order_amount` CHECK (`subtotal` >= 0 AND `discountAmount` >= 0 AND `discountAmount` <= `subtotal` AND `total` = `subtotal` - `discountAmount`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `product_images` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `url` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `altText` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `sortOrder` int DEFAULT '0',
  `createdAt` datetime NOT NULL,
  `updatedAt` datetime NOT NULL,
  `productId` int unsigned NOT NULL,
  PRIMARY KEY (`id`),
  KEY `productId` (`productId`),
  CONSTRAINT `product_images_ibfk_1` FOREIGN KEY (`productId`) REFERENCES `products` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `product_packages` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL,
  `duration` varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL,
  `sortOrder` int unsigned NOT NULL DEFAULT 0,
  `warrantyMode` enum('none','days','full') DEFAULT NULL,
  `sharedUsers` varchar(40) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `accountType` enum('Tài khoản riêng', 'Tài khoản dùng chung', 'Nâng cấp chính chủ', 'Mã kích hoạt', 'Thành viên nhóm') COLLATE utf8mb4_unicode_ci NOT NULL,
  `components` json DEFAULT NULL,
  `description` text COLLATE utf8mb4_unicode_ci,
  `originalPrice` decimal(12, 2) NOT NULL DEFAULT '0.00',
  `costPrice` decimal(12,2) DEFAULT NULL,
  `salePrice` decimal(12, 2) NOT NULL DEFAULT '0.00',
  `stock` int unsigned NOT NULL DEFAULT 0,
  `warrantyDays` int unsigned NOT NULL DEFAULT 30,
  `isActive` tinyint(1) NOT NULL DEFAULT 1,
  `createdAt` datetime NOT NULL,
  `updatedAt` datetime NOT NULL,
  `productId` int unsigned NOT NULL,
  PRIMARY KEY (`id`),
  KEY `product_packages_product_id_is_active` (`productId`, `isActive`),
  CONSTRAINT `product_packages_ibfk_1` FOREIGN KEY (`productId`) REFERENCES `products` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `hp_package_price` CHECK (`originalPrice` >= 0 AND `salePrice` >= 0 AND (`originalPrice` = 0 OR `originalPrice` >= `salePrice`))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `refresh_tokens` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `tokenHash` varchar(64) COLLATE utf8mb4_unicode_ci NOT NULL,
  `expiresAt` datetime NOT NULL,
  `revokedAt` datetime DEFAULT NULL,
  `createdAt` datetime NOT NULL,
  `updatedAt` datetime NOT NULL,
  `userId` int unsigned NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `tokenHash` (`tokenHash`),
  KEY `userId` (`userId`),
  KEY `refresh_tokens_expires_at` (`expiresAt`),
  CONSTRAINT `refresh_tokens_ibfk_1` FOREIGN KEY (`userId`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `support_requests` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `subject` varchar(190) COLLATE utf8mb4_unicode_ci NOT NULL,
  `message` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `status` enum('open','in_progress','resolved','closed') NOT NULL DEFAULT 'open',
  `adminReply` text COLLATE utf8mb4_unicode_ci,
  `telegramPending` tinyint(1) NOT NULL DEFAULT 0,
  `telegramNextAttemptAt` datetime DEFAULT NULL,
  `telegramAttempts` int unsigned NOT NULL DEFAULT 0,
  `createdAt` datetime NOT NULL,
  `updatedAt` datetime NOT NULL,
  `userId` int unsigned NOT NULL,
  `orderId` int unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `orderId` (`orderId`),
  KEY `hp_support_telegram_due` (`telegramPending`, `telegramNextAttemptAt`),
  KEY `support_requests_user_id_status` (`userId`, `status`),
  CONSTRAINT `support_requests_ibfk_1` FOREIGN KEY (`userId`) REFERENCES `users` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `support_requests_ibfk_2` FOREIGN KEY (`orderId`) REFERENCES `orders` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `cart_items` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `quantity` int unsigned NOT NULL DEFAULT '1',
  `createdAt` datetime NOT NULL,
  `updatedAt` datetime NOT NULL,
  `cartId` int unsigned NOT NULL,
  `packageId` int unsigned NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `cart_items_cart_id_package_id` (`cartId`, `packageId`),
  KEY `packageId` (`packageId`),
  CONSTRAINT `cart_items_ibfk_1` FOREIGN KEY (`cartId`) REFERENCES `carts` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `cart_items_ibfk_2` FOREIGN KEY (`packageId`) REFERENCES `product_packages` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  UNIQUE KEY `hp_cart_single` (`cartId`),
  CONSTRAINT `hp_cart_quantity` CHECK (`quantity` BETWEEN 1 AND 99)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `coupon_usages` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `discountAmount` decimal(12, 2) NOT NULL,
  `createdAt` datetime NOT NULL,
  `updatedAt` datetime NOT NULL,
  `couponId` int unsigned NOT NULL,
  `userId` int unsigned NOT NULL,
  `orderId` int unsigned NOT NULL,
  PRIMARY KEY (`id`),
  KEY `userId` (`userId`),
  KEY `orderId` (`orderId`),
  KEY `coupon_usages_coupon_id_user_id` (`couponId`, `userId`),
  CONSTRAINT `coupon_usages_ibfk_1` FOREIGN KEY (`couponId`) REFERENCES `coupons` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `coupon_usages_ibfk_2` FOREIGN KEY (`userId`) REFERENCES `users` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `coupon_usages_ibfk_3` FOREIGN KEY (`orderId`) REFERENCES `orders` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  UNIQUE KEY `hp_coupon_order` (`orderId`),
  CONSTRAINT `hp_coupon_usage_amount` CHECK (`discountAmount` >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `inventories` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `type` enum(
    'ACCOUNT',
    'LICENSE_KEY',
    'INVITE_LINK',
    'MANUAL_DELIVERY'
  ) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'ACCOUNT',
  `loginEmail` varchar(190) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `loginUsername` varchar(190) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `encryptedPassword` text COLLATE utf8mb4_unicode_ci,
  `encryptedActivationCode` text COLLATE utf8mb4_unicode_ci,
  `encryptedRecoveryInfo` text COLLATE utf8mb4_unicode_ci,
  `additionalInformation` text COLLATE utf8mb4_unicode_ci,
  `status` enum('AVAILABLE', 'RESERVED', 'SOLD', 'DISABLED') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'AVAILABLE',
  `assignedAt` datetime DEFAULT NULL,
  `expiresAt` datetime DEFAULT NULL,
  `createdAt` datetime NOT NULL,
  `updatedAt` datetime NOT NULL,
  `packageId` int unsigned NOT NULL,
  `orderId` int unsigned DEFAULT NULL,
  `assignedUserId` int unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `inventories_package_id_status` (`packageId`, `status`),
  KEY `inventories_order_id` (`orderId`),
  KEY `inventories_assigned_user_id` (`assignedUserId`),
  CONSTRAINT `inventories_ibfk_1` FOREIGN KEY (`packageId`) REFERENCES `product_packages` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `inventories_ibfk_2` FOREIGN KEY (`orderId`) REFERENCES `orders` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT `inventories_ibfk_3` FOREIGN KEY (`assignedUserId`) REFERENCES `users` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `order_items` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `productName` varchar(180) COLLATE utf8mb4_unicode_ci NOT NULL,
  `productSlug` varchar(190) COLLATE utf8mb4_unicode_ci NOT NULL,
  `packageName` varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL,
  `accountType` varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL,
  `components` json DEFAULT NULL,
  `durationSnapshot` varchar(80) DEFAULT NULL,
  `warrantyDaysSnapshot` int unsigned DEFAULT NULL,
  `warrantyModeSnapshot` varchar(10) DEFAULT NULL,
  `activatedAt` datetime DEFAULT NULL,
  `expiresAt` datetime DEFAULT NULL,
  `warrantyExpiresAt` datetime DEFAULT NULL,
  `unitCostSnapshot` decimal(12,2) DEFAULT NULL,
  `unitPrice` decimal(12, 2) NOT NULL,
  `quantity` int unsigned NOT NULL,
  `lineTotal` decimal(12, 2) NOT NULL,
  `createdAt` datetime NOT NULL,
  `updatedAt` datetime NOT NULL,
  `orderId` int unsigned NOT NULL,
  `productId` int unsigned NOT NULL,
  `packageId` int unsigned NOT NULL,
  PRIMARY KEY (`id`),
  KEY `hp_order_items_expiry` (`expiresAt`),
  KEY `packageId` (`packageId`),
  KEY `order_items_order_id` (`orderId`),
  KEY `order_items_product_id` (`productId`),
  CONSTRAINT `order_items_ibfk_1` FOREIGN KEY (`orderId`) REFERENCES `orders` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `order_items_ibfk_2` FOREIGN KEY (`productId`) REFERENCES `products` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `order_items_ibfk_3` FOREIGN KEY (`packageId`) REFERENCES `product_packages` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `hp_item_quantity` CHECK (`quantity` > 0),
  CONSTRAINT `hp_item_amount` CHECK (`unitPrice` >= 0 AND `lineTotal` = `unitPrice` * `quantity`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `order_deliveries` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `deliveredAt` datetime NOT NULL,
  `viewedAt` datetime DEFAULT NULL,
  `createdAt` datetime NOT NULL,
  `updatedAt` datetime NOT NULL,
  `orderItemId` int unsigned NOT NULL,
  `inventoryId` int unsigned NOT NULL,
  `userId` int unsigned NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `order_deliveries_inventory_id` (`inventoryId`),
  KEY `orderItemId` (`orderItemId`),
  KEY `order_deliveries_user_id` (`userId`),
  CONSTRAINT `order_deliveries_ibfk_1` FOREIGN KEY (`orderItemId`) REFERENCES `order_items` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `order_deliveries_ibfk_2` FOREIGN KEY (`inventoryId`) REFERENCES `inventories` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `order_deliveries_ibfk_3` FOREIGN KEY (`userId`) REFERENCES `users` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `schema_migrations` (
  `version` varchar(100) NOT NULL PRIMARY KEY,
  `appliedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `notifications` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `userId` int unsigned NOT NULL,
  `type` enum('order','system') NOT NULL DEFAULT 'system',
  `title` varchar(190) NOT NULL,
  `message` varchar(500) NOT NULL,
  `link` varchar(255) DEFAULT NULL,
  `isRead` tinyint(1) NOT NULL DEFAULT 0,
  `readAt` datetime DEFAULT NULL,
  `createdAt` datetime NOT NULL,
  `updatedAt` datetime NOT NULL,
  PRIMARY KEY (`id`),
  KEY `notifications_user_read_created` (`userId`,`isRead`,`createdAt`),
  KEY `notifications_user_type_created` (`userId`,`type`,`createdAt`),
  CONSTRAINT `notifications_user_fk` FOREIGN KEY (`userId`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `support_attachments` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `requestId` int unsigned NOT NULL,
  `mimeType` varchar(30) NOT NULL,
  `byteSize` int unsigned NOT NULL,
  `content` mediumblob NOT NULL,
  `createdAt` datetime NOT NULL,
  PRIMARY KEY (`id`),
  KEY `support_attachments_request` (`requestId`),
  CONSTRAINT `support_attachments_request_fk` FOREIGN KEY (`requestId`) REFERENCES `support_requests` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
