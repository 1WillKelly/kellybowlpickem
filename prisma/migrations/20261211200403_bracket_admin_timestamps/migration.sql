-- AlterTable
ALTER TABLE "Participant" ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "ParticipantChampionshipPick" ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "ParticipantPick" ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "Season" ADD COLUMN     "bracketLocksAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "PlayoffSeed" (
    "id" TEXT NOT NULL,
    "seasonId" TEXT NOT NULL,
    "seed" INTEGER NOT NULL,
    "teamId" TEXT NOT NULL,

    CONSTRAINT "PlayoffSeed_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ParticipantBracketPick" (
    "id" TEXT NOT NULL,
    "seasonId" TEXT NOT NULL,
    "participantId" TEXT NOT NULL,
    "slot" TEXT NOT NULL,
    "teamId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ParticipantBracketPick_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdminUser" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "addedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdminUser_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PlayoffSeed_seasonId_idx" ON "PlayoffSeed"("seasonId");

-- CreateIndex
CREATE INDEX "PlayoffSeed_teamId_idx" ON "PlayoffSeed"("teamId");

-- CreateIndex
CREATE UNIQUE INDEX "PlayoffSeed_seasonId_seed_key" ON "PlayoffSeed"("seasonId", "seed");

-- CreateIndex
CREATE UNIQUE INDEX "PlayoffSeed_seasonId_teamId_key" ON "PlayoffSeed"("seasonId", "teamId");

-- CreateIndex
CREATE INDEX "ParticipantBracketPick_participantId_idx" ON "ParticipantBracketPick"("participantId");

-- CreateIndex
CREATE INDEX "ParticipantBracketPick_seasonId_idx" ON "ParticipantBracketPick"("seasonId");

-- CreateIndex
CREATE INDEX "ParticipantBracketPick_teamId_idx" ON "ParticipantBracketPick"("teamId");

-- CreateIndex
CREATE UNIQUE INDEX "ParticipantBracketPick_participantId_seasonId_slot_key" ON "ParticipantBracketPick"("participantId", "seasonId", "slot");

-- CreateIndex
CREATE UNIQUE INDEX "AdminUser_email_key" ON "AdminUser"("email");
