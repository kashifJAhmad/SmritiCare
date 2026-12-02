CREATE TABLE `MemoryMediaDeletion` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `memoryId` VARCHAR(191) NOT NULL,
    `objectKey` VARCHAR(512) NOT NULL,
    `attempts` INTEGER NOT NULL DEFAULT 0,
    `lastError` TEXT NULL,
    `deletedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `MemoryMediaDeletion_userId_memoryId_deletedAt_idx`(`userId`, `memoryId`, `deletedAt`),
    UNIQUE INDEX `MemoryMediaDeletion_memoryId_objectKey_key`(`memoryId`, `objectKey`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
