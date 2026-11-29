-- SafeTag full database schema for Neon (PostgreSQL).
-- Safe to re-run: every statement is CREATE ... IF NOT EXISTS (or guarded).
-- Paste into the Neon SQL Editor, or use `npx prisma db push` instead (equivalent).
--
-- This file contains NO credentials. Create staff accounts with `npm run seed:admin`
-- in the staff app (reads SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD from env vars).

DO $$ BEGIN CREATE TYPE "UserRole" AS ENUM ('CUSTOMER','GUARDIAN','ADMIN','SUPER_ADMIN'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "ProfileType" AS ENUM ('ADULT','CHILD'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "ProfileStatus" AS ENUM ('ACTIVE','SUSPENDED','DEACTIVATED','ANONYMISED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "VerificationStatus" AS ENUM ('UNVERIFIED','INFORMATION_SUPPLIED','ADMIN_REVIEWED','IDENTITY_VERIFIED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "Gender" AS ENUM ('MALE','FEMALE','OTHER','PREFER_NOT_TO_SAY'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "PhotoType" AS ENUM ('PRIVATE','EMERGENCY'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "GuardianPermission" AS ENUM ('VIEW','EDIT','EMERGENCY','FULL'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "VerificationState" AS ENUM ('PENDING','VERIFIED','REJECTED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "TagStatus" AS ENUM ('ACTIVE','EMERGENCY','DEACTIVATED','REPLACED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "OrderStatus" AS ENUM ('NEW','AWAITING_INFORMATION','PROFILE_CREATED','TAG_ASSIGNED','TAG_WRITTEN','READY','SHIPPED','COMPLETED','CANCELLED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "PaymentStatus" AS ENUM ('PENDING','PAID','REFUNDED','FAILED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "EmergencyEventStatus" AS ENUM ('ACTIVE','RESOLVED','CANCELLED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS "User" (id TEXT PRIMARY KEY, email TEXT NOT NULL, "emailVerified" TIMESTAMP(3), "passwordHash" TEXT, phone TEXT, "phoneVerified" TIMESTAMP(3), role "UserRole" NOT NULL DEFAULT 'CUSTOMER', "isActive" BOOLEAN NOT NULL DEFAULT true, "lastLoginAt" TIMESTAMP(3), "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE UNIQUE INDEX IF NOT EXISTS "User_email_key" ON "User"(email);
CREATE UNIQUE INDEX IF NOT EXISTS "User_phone_key" ON "User"(phone);
CREATE INDEX IF NOT EXISTS "User_email_idx" ON "User"(email);
CREATE INDEX IF NOT EXISTS "User_phone_idx" ON "User"(phone);
CREATE INDEX IF NOT EXISTS "User_role_idx" ON "User"(role);

CREATE TABLE IF NOT EXISTS "Order" (id TEXT PRIMARY KEY, "orderNumber" TEXT NOT NULL, "customerName" TEXT, "customerEmail" TEXT, "customerPhone" TEXT, product TEXT, status "OrderStatus" NOT NULL DEFAULT 'NEW', "paymentStatus" "PaymentStatus" NOT NULL DEFAULT 'PENDING', "dateOrdered" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "dateCreated" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, notes TEXT, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE UNIQUE INDEX IF NOT EXISTS "Order_orderNumber_key" ON "Order"("orderNumber");
CREATE INDEX IF NOT EXISTS "Order_orderNumber_idx" ON "Order"("orderNumber");
CREATE INDEX IF NOT EXISTS "Order_status_idx" ON "Order"(status);
CREATE INDEX IF NOT EXISTS "Order_customerEmail_idx" ON "Order"("customerEmail");

CREATE TABLE IF NOT EXISTS "Profile" (id TEXT PRIMARY KEY, "safeTagId" TEXT NOT NULL, "publicTagId" TEXT, "profileType" "ProfileType" NOT NULL, status "ProfileStatus" NOT NULL DEFAULT 'ACTIVE', "verificationStatus" "VerificationStatus" NOT NULL DEFAULT 'UNVERIFIED', "firstName" TEXT NOT NULL, "middleNames" TEXT, surname TEXT NOT NULL, "preferredName" TEXT, "dateOfBirth" TIMESTAMP(3), gender "Gender", "idPassportType" TEXT, "idPassportNumber" TEXT, nationality TEXT, "emergencyMode" BOOLEAN NOT NULL DEFAULT false, "emergencyActivatedAt" TIMESTAMP(3), "emergencyActivatedBy" TEXT, "ownerId" TEXT REFERENCES "User"(id) ON DELETE SET NULL ON UPDATE CASCADE, "orderId" TEXT REFERENCES "Order"(id) ON DELETE SET NULL ON UPDATE CASCADE, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE UNIQUE INDEX IF NOT EXISTS "Profile_safeTagId_key" ON "Profile"("safeTagId");
CREATE UNIQUE INDEX IF NOT EXISTS "Profile_publicTagId_key" ON "Profile"("publicTagId");
CREATE INDEX IF NOT EXISTS "Profile_safeTagId_idx" ON "Profile"("safeTagId");
CREATE INDEX IF NOT EXISTS "Profile_publicTagId_idx" ON "Profile"("publicTagId");
CREATE INDEX IF NOT EXISTS "Profile_surname_idx" ON "Profile"(surname);
CREATE INDEX IF NOT EXISTS "Profile_firstName_idx" ON "Profile"("firstName");
CREATE INDEX IF NOT EXISTS "Profile_status_idx" ON "Profile"(status);
CREATE INDEX IF NOT EXISTS "Profile_emergencyMode_idx" ON "Profile"("emergencyMode");
CREATE INDEX IF NOT EXISTS "Profile_profileType_idx" ON "Profile"("profileType");
CREATE INDEX IF NOT EXISTS "Profile_ownerId_idx" ON "Profile"("ownerId");
CREATE INDEX IF NOT EXISTS "Profile_idPassportNumber_idx" ON "Profile"("idPassportNumber");

CREATE TABLE IF NOT EXISTS "Account" (id TEXT PRIMARY KEY, "userId" TEXT NOT NULL REFERENCES "User"(id) ON DELETE CASCADE ON UPDATE CASCADE, type TEXT NOT NULL, provider TEXT NOT NULL, "providerAccountId" TEXT NOT NULL, refresh_token TEXT, access_token TEXT, expires_at INTEGER, token_type TEXT, scope TEXT, id_token TEXT, session_state TEXT);
CREATE UNIQUE INDEX IF NOT EXISTS "Account_provider_providerAccountId_key" ON "Account"(provider, "providerAccountId");
CREATE TABLE IF NOT EXISTS "Session" (id TEXT PRIMARY KEY, "sessionToken" TEXT NOT NULL, "userId" TEXT NOT NULL REFERENCES "User"(id) ON DELETE CASCADE ON UPDATE CASCADE, expires TIMESTAMP(3) NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS "Session_sessionToken_key" ON "Session"("sessionToken");
CREATE TABLE IF NOT EXISTS "VerificationToken" (identifier TEXT NOT NULL, token TEXT NOT NULL, expires TIMESTAMP(3) NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS "VerificationToken_token_key" ON "VerificationToken"(token);
CREATE UNIQUE INDEX IF NOT EXISTS "VerificationToken_identifier_token_key" ON "VerificationToken"(identifier, token);

CREATE TABLE IF NOT EXISTS "Photo" (id TEXT PRIMARY KEY, "profileId" TEXT NOT NULL REFERENCES "Profile"(id) ON DELETE CASCADE ON UPDATE CASCADE, type "PhotoType" NOT NULL DEFAULT 'PRIVATE', "storageKey" TEXT NOT NULL, url TEXT, "mimeType" TEXT NOT NULL, "sizeBytes" INTEGER, width INTEGER, height INTEGER, "isPrimary" BOOLEAN NOT NULL DEFAULT false, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX IF NOT EXISTS "Photo_profileId_idx" ON "Photo"("profileId");
CREATE INDEX IF NOT EXISTS "Photo_type_idx" ON "Photo"(type);
CREATE TABLE IF NOT EXISTS "Address" (id TEXT PRIMARY KEY, "profileId" TEXT NOT NULL REFERENCES "Profile"(id) ON DELETE CASCADE ON UPDATE CASCADE, street TEXT, suburb TEXT, city TEXT, province TEXT, "postalCode" TEXT, country TEXT NOT NULL DEFAULT 'ZA', "isPrimary" BOOLEAN NOT NULL DEFAULT true, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX IF NOT EXISTS "Address_profileId_idx" ON "Address"("profileId");

CREATE TABLE IF NOT EXISTS "GuardianRelationship" (id TEXT PRIMARY KEY, "childProfileId" TEXT NOT NULL REFERENCES "Profile"(id) ON DELETE CASCADE ON UPDATE CASCADE, "guardianUserId" TEXT REFERENCES "User"(id) ON DELETE SET NULL ON UPDATE CASCADE, "guardianProfileId" TEXT REFERENCES "Profile"(id) ON DELETE SET NULL ON UPDATE CASCADE, relationship TEXT NOT NULL, phone TEXT, email TEXT, "permissionLevel" "GuardianPermission" NOT NULL DEFAULT 'VIEW', "verificationStatus" "VerificationState" NOT NULL DEFAULT 'PENDING', "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX IF NOT EXISTS "GuardianRelationship_childProfileId_idx" ON "GuardianRelationship"("childProfileId");
CREATE INDEX IF NOT EXISTS "GuardianRelationship_guardianUserId_idx" ON "GuardianRelationship"("guardianUserId");
CREATE INDEX IF NOT EXISTS "GuardianRelationship_guardianProfileId_idx" ON "GuardianRelationship"("guardianProfileId");

CREATE TABLE IF NOT EXISTS "EmergencyContact" (id TEXT PRIMARY KEY, "profileId" TEXT NOT NULL REFERENCES "Profile"(id) ON DELETE CASCADE ON UPDATE CASCADE, name TEXT NOT NULL, relationship TEXT NOT NULL, phone TEXT NOT NULL, "altPhone" TEXT, email TEXT, priority INTEGER NOT NULL DEFAULT 1, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX IF NOT EXISTS "EmergencyContact_profileId_idx" ON "EmergencyContact"("profileId");
CREATE INDEX IF NOT EXISTS "EmergencyContact_priority_idx" ON "EmergencyContact"(priority);

CREATE TABLE IF NOT EXISTS "NFCTag" (id TEXT PRIMARY KEY, "internalId" TEXT NOT NULL, "publicTagId" TEXT NOT NULL, "profileId" TEXT REFERENCES "Profile"(id) ON DELETE SET NULL ON UPDATE CASCADE, status "TagStatus" NOT NULL DEFAULT 'ACTIVE', "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "activatedAt" TIMESTAMP(3), "deactivatedAt" TIMESTAMP(3), "replacedById" TEXT REFERENCES "NFCTag"(id) ON DELETE SET NULL ON UPDATE CASCADE, "orderId" TEXT REFERENCES "Order"(id) ON DELETE SET NULL ON UPDATE CASCADE);
CREATE UNIQUE INDEX IF NOT EXISTS "NFCTag_internalId_key" ON "NFCTag"("internalId");
CREATE UNIQUE INDEX IF NOT EXISTS "NFCTag_publicTagId_key" ON "NFCTag"("publicTagId");
CREATE INDEX IF NOT EXISTS "NFCTag_publicTagId_idx" ON "NFCTag"("publicTagId");
CREATE INDEX IF NOT EXISTS "NFCTag_internalId_idx" ON "NFCTag"("internalId");
CREATE INDEX IF NOT EXISTS "NFCTag_profileId_idx" ON "NFCTag"("profileId");
CREATE INDEX IF NOT EXISTS "NFCTag_status_idx" ON "NFCTag"(status);

CREATE TABLE IF NOT EXISTS "EmergencyEvent" (id TEXT PRIMARY KEY, "eventNumber" TEXT NOT NULL, "profileId" TEXT NOT NULL REFERENCES "Profile"(id) ON DELETE RESTRICT ON UPDATE CASCADE, "tagId" TEXT REFERENCES "NFCTag"(id) ON DELETE SET NULL ON UPDATE CASCADE, "activatedBy" TEXT, "activatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "deactivatedAt" TIMESTAMP(3), status "EmergencyEventStatus" NOT NULL DEFAULT 'ACTIVE', notes TEXT, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE UNIQUE INDEX IF NOT EXISTS "EmergencyEvent_eventNumber_key" ON "EmergencyEvent"("eventNumber");
CREATE INDEX IF NOT EXISTS "EmergencyEvent_profileId_idx" ON "EmergencyEvent"("profileId");
CREATE INDEX IF NOT EXISTS "EmergencyEvent_status_idx" ON "EmergencyEvent"(status);
CREATE INDEX IF NOT EXISTS "EmergencyEvent_eventNumber_idx" ON "EmergencyEvent"("eventNumber");
CREATE INDEX IF NOT EXISTS "EmergencyEvent_activatedAt_idx" ON "EmergencyEvent"("activatedAt");

CREATE TABLE IF NOT EXISTS "ScanEvent" (id TEXT PRIMARY KEY, "tagId" TEXT NOT NULL REFERENCES "NFCTag"(id) ON DELETE RESTRICT ON UPDATE CASCADE, "profileId" TEXT REFERENCES "Profile"(id) ON DELETE SET NULL ON UPDATE CASCADE, "emergencyEventId" TEXT REFERENCES "EmergencyEvent"(id) ON DELETE SET NULL ON UPDATE CASCADE, "scannedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "wasEmergencyMode" BOOLEAN NOT NULL DEFAULT false, "emergencyPageAccessed" BOOLEAN NOT NULL DEFAULT false, "locationRequested" BOOLEAN NOT NULL DEFAULT false, "locationShared" BOOLEAN NOT NULL DEFAULT false, "userAgent" TEXT);
CREATE INDEX IF NOT EXISTS "ScanEvent_tagId_idx" ON "ScanEvent"("tagId");
CREATE INDEX IF NOT EXISTS "ScanEvent_profileId_idx" ON "ScanEvent"("profileId");
CREATE INDEX IF NOT EXISTS "ScanEvent_scannedAt_idx" ON "ScanEvent"("scannedAt");
CREATE INDEX IF NOT EXISTS "ScanEvent_wasEmergencyMode_idx" ON "ScanEvent"("wasEmergencyMode");

CREATE TABLE IF NOT EXISTS "LocationShare" (id TEXT PRIMARY KEY, "profileId" TEXT NOT NULL REFERENCES "Profile"(id) ON DELETE RESTRICT ON UPDATE CASCADE, "tagId" TEXT REFERENCES "NFCTag"(id) ON DELETE SET NULL ON UPDATE CASCADE, "emergencyEventId" TEXT REFERENCES "EmergencyEvent"(id) ON DELETE SET NULL ON UPDATE CASCADE, latitude DOUBLE PRECISION NOT NULL, longitude DOUBLE PRECISION NOT NULL, accuracy DOUBLE PRECISION, "sharedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX IF NOT EXISTS "LocationShare_profileId_idx" ON "LocationShare"("profileId");
CREATE INDEX IF NOT EXISTS "LocationShare_emergencyEventId_idx" ON "LocationShare"("emergencyEventId");
CREATE INDEX IF NOT EXISTS "LocationShare_sharedAt_idx" ON "LocationShare"("sharedAt");

CREATE TABLE IF NOT EXISTS "AuditLog" (id TEXT PRIMARY KEY, "userId" TEXT REFERENCES "User"(id) ON DELETE SET NULL ON UPDATE CASCADE, action TEXT NOT NULL, "targetType" TEXT, "targetId" TEXT, metadata JSONB, "ipAddress" TEXT, "userAgent" TEXT, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX IF NOT EXISTS "AuditLog_userId_idx" ON "AuditLog"("userId");
CREATE INDEX IF NOT EXISTS "AuditLog_action_idx" ON "AuditLog"(action);
CREATE INDEX IF NOT EXISTS "AuditLog_targetType_targetId_idx" ON "AuditLog"("targetType","targetId");
CREATE INDEX IF NOT EXISTS "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");

CREATE TABLE IF NOT EXISTS "ShareCode" (id TEXT PRIMARY KEY, "codeHash" TEXT NOT NULL, "codeHint" TEXT NOT NULL, "profileId" TEXT NOT NULL REFERENCES "Profile"(id) ON DELETE CASCADE ON UPDATE CASCADE, "createdById" TEXT REFERENCES "User"(id) ON DELETE SET NULL ON UPDATE CASCADE, "permissionLevel" "GuardianPermission" NOT NULL DEFAULT 'VIEW', relationship TEXT NOT NULL DEFAULT 'Guardian', "expiresAt" TIMESTAMP(3) NOT NULL, "usedAt" TIMESTAMP(3), "usedById" TEXT REFERENCES "User"(id) ON DELETE SET NULL ON UPDATE CASCADE, "revokedAt" TIMESTAMP(3), "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE UNIQUE INDEX IF NOT EXISTS "ShareCode_codeHash_key" ON "ShareCode"("codeHash");
CREATE INDEX IF NOT EXISTS "ShareCode_profileId_idx" ON "ShareCode"("profileId");
