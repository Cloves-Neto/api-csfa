-- AlterTable: Add BetterAuth standard columns and allow OAuth-only users (nullable password)
ALTER TABLE "users"
  ALTER COLUMN "password" DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS "name" TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS "emailVerified" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "image" TEXT;

-- Backfill existing users into BetterAuth fields (without ever assigning NULL to NOT NULL "name")
UPDATE "users"
SET
  "name" = COALESCE(NULLIF(TRIM(COALESCE("firstName", '') || ' ' || COALESCE("lastName", '')), ''), "email", ''),
  "emailVerified" = ("emailVerifiedAt" IS NOT NULL),
  "image" = COALESCE("image", "imageUrl")
WHERE "name" = '' OR "emailVerified" = false OR "image" IS NULL;

-- CreateTable: BetterAuth sessions
CREATE TABLE IF NOT EXISTS "auth_sessions" (
    "id" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "token" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "userId" TEXT NOT NULL,

    CONSTRAINT "auth_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable: BetterAuth accounts (credential & OAuth)
CREATE TABLE IF NOT EXISTS "auth_accounts" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "accessToken" TEXT,
    "refreshToken" TEXT,
    "idToken" TEXT,
    "accessTokenExpiresAt" TIMESTAMP(3),
    "refreshTokenExpiresAt" TIMESTAMP(3),
    "scope" TEXT,
    "password" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "auth_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable: BetterAuth verifications
CREATE TABLE IF NOT EXISTS "auth_verifications" (
    "id" TEXT NOT NULL,
    "identifier" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "auth_verifications_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "auth_sessions_token_key" ON "auth_sessions"("token");
CREATE INDEX IF NOT EXISTS "auth_sessions_userId_idx" ON "auth_sessions"("userId");

CREATE INDEX IF NOT EXISTS "auth_accounts_userId_idx" ON "auth_accounts"("userId");
CREATE UNIQUE INDEX IF NOT EXISTS "auth_accounts_providerId_accountId_key" ON "auth_accounts"("providerId", "accountId");

CREATE INDEX IF NOT EXISTS "auth_verifications_identifier_idx" ON "auth_verifications"("identifier");

-- AddForeignKey
ALTER TABLE "auth_sessions" ADD CONSTRAINT "auth_sessions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "auth_accounts" ADD CONSTRAINT "auth_accounts_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill credential accounts for existing users so they can log in immediately via BetterAuth
INSERT INTO "auth_accounts" ("id", "accountId", "providerId", "userId", "password", "createdAt", "updatedAt")
SELECT
  gen_random_uuid()::text,
  u."id",
  'credential',
  u."id",
  u."password",
  NOW(),
  NOW()
FROM "users" u
WHERE u."password" IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM "auth_accounts" a
    WHERE a."providerId" = 'credential' AND a."accountId" = u."id"
  );
