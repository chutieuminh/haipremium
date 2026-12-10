// Shared schema migration requirements. Historical tables are optional for new installations.
export const schemaSpec = {
  "rules": {
    "cart_items": {
      "hp_cart_quantity": "`quantity` BETWEEN 1 AND 99"
    },
    "order_items": {
      "hp_item_quantity": "`quantity` > 0",
      "hp_item_amount": "`unitPrice` >= 0 AND `lineTotal` = `unitPrice` * `quantity`"
    },
    "orders": {
      "hp_order_amount": "`subtotal` >= 0 AND `discountAmount` >= 0 AND `discountAmount` <= `subtotal` AND `total` = `subtotal` - `discountAmount`"
    },
    "product_packages": {
      "hp_package_price": "`originalPrice` >= 0 AND `salePrice` >= 0 AND (`originalPrice` = 0 OR `originalPrice` >= `salePrice`)"
    },
    "products": {
      "hp_product_price": "`originalPrice` >= 0 AND `basePrice` >= 0"
    },
    "coupons": {
      "hp_coupon_value": "`discountValue` >= 0 AND (`discountType` <> 'PERCENTAGE' OR `discountValue` <= 100) AND `minimumOrderValue` >= 0 AND (`maximumDiscount` IS NULL OR `maximumDiscount` >= 0)",
      "hp_coupon_dates": "`startDate` IS NULL OR `endDate` IS NULL OR `startDate` <= `endDate`",
      "hp_coupon_limit": "`usageLimitPerUser` >= 1"
    },
    "coupon_usages": {
      "hp_coupon_usage_amount": "`discountAmount` >= 0"
    },
    "reviews": {
      "hp_review_rating": "`rating` BETWEEN 1 AND 5"
    },
    "payments": {
      "hp_payment_amount": "`amount` >= 0"
    }
  },
  "notNull": {
    "product_packages": {
      "stock": "int unsigned DEFAULT 0",
      "warrantyDays": "int unsigned DEFAULT 30",
      "isActive": "tinyint(1) DEFAULT 1"
    },
    "products": {
      "soldCount": "int unsigned DEFAULT 0",
      "viewCount": "int unsigned DEFAULT 0",
      "isFeatured": "tinyint(1) DEFAULT 0",
      "isBestSeller": "tinyint(1) DEFAULT 0",
      "status": "enum('active','inactive') DEFAULT 'active'"
    },
    "coupons": {
      "usedCount": "int unsigned DEFAULT 0",
      "minimumOrderValue": "decimal(12,2) DEFAULT 0",
      "usageLimitPerUser": "int unsigned DEFAULT 1",
      "isActive": "tinyint(1) DEFAULT 1"
    },
    "categories": {
      "isActive": "tinyint(1) DEFAULT 1"
    },
    "support_requests": {
      "status": "enum('open','in_progress','resolved','closed') DEFAULT 'open'"
    }
  },
  "restrict": {
    "products": [
      "categoryId"
    ],
    "orders": [
      "userId",
      "couponId"
    ],
    "order_items": [
      "orderId",
      "productId",
      "packageId"
    ],
    "inventories": [
      "packageId",
      "orderId",
      "assignedUserId"
    ],
    "order_deliveries": [
      "orderItemId",
      "inventoryId",
      "userId"
    ],
    "coupon_usages": [
      "couponId",
      "userId",
      "orderId"
    ],
    "payments": [
      "orderId"
    ],
    "support_requests": [
      "userId",
      "orderId"
    ],
    "reviews": [
      "orderItemId",
      "productId",
      "userId"
    ]
  },
  "unique": {
    "cart_items": {
      "hp_cart_single": [
        "cartId"
      ]
    },
    "coupon_usages": {
      "hp_coupon_order": [
        "orderId"
      ]
    }
  },
  "indexes": {
    "orders": {
      "hp_orders_expiry": [
        "orderStatus",
        "createdAt",
        "orderCode"
      ]
    }
  },
  "duplicates": {
    "categories": "categories_slug",
    "coupons": "coupons_code",
    "products": "products_slug",
    "orders": "orders_order_code",
    "refresh_tokens": "refresh_tokens_token_hash",
    "users": "users_email"
  },
  "enumValues": [
    "Tài khoản riêng",
    "Tài khoản dùng chung",
    "Nâng cấp chính chủ",
    "Mã kích hoạt",
    "Thành viên nhóm"
  ],
  "originalEnum": [
    "TÃ i khoáº£n riÃªng",
    "TÃ i khoáº£n dÃ¹ng chung",
    "NÃ¢ng cáº¥p chÃ­nh chá»§",
    "MÃ£ kÃ­ch hoáº¡t",
    "ThÃ nh viÃªn nhÃ³m"
  ],
  "legacy": [
    "favorites",
    "reviews",
    "payments"
  ]
};
