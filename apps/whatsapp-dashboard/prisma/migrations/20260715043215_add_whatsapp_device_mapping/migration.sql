-- CreateTable
CREATE TABLE "whatsapp_device_mappings" (
    "user_id" TEXT NOT NULL,
    "device_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "whatsapp_device_mappings_pkey" PRIMARY KEY ("user_id")
);
