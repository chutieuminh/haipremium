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
