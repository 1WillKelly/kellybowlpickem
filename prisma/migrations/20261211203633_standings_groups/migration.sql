-- CreateTable
CREATE TABLE "StandingsGroup" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StandingsGroup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StandingsGroupMember" (
    "id" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "participantId" TEXT NOT NULL,
    "addedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StandingsGroupMember_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "StandingsGroup_slug_key" ON "StandingsGroup"("slug");

-- CreateIndex
CREATE INDEX "StandingsGroupMember_participantId_idx" ON "StandingsGroupMember"("participantId");

-- CreateIndex
CREATE UNIQUE INDEX "StandingsGroupMember_groupId_participantId_key" ON "StandingsGroupMember"("groupId", "participantId");

-- Move the Dawgfathers list (previously hard-coded in src/pages/dawgfathers.tsx)
-- into the database so admins can edit it. Only ids that exist are copied.
INSERT INTO "StandingsGroup" ("id", "slug", "name")
VALUES ('grp_dawgfathers', 'dawgfathers', 'Dawgfathers');

INSERT INTO "StandingsGroupMember" ("id", "groupId", "participantId", "addedBy")
SELECT 'gm_' || p."id", 'grp_dawgfathers', p."id", 'migration'
FROM "Participant" p
WHERE p."id" IN (
    'cm5886qi30013fa98bzjpkh3t',
    'cm5880loq001g2gk6a4pqre6w',
    'cm588566o00392gk6qg6mcrja',
    'cm58851qb000dfa98mdeyllkj',
    'cm58841f5002r2gk6hd9ra1jd',
    'cm5884hmo0007fa98luc2rgxq',
    'cm5884bww0003fa984lcag8k7',
    'cmj7ebt4t0022136qnvgtfx6y',
    'cmj7ehqn6001b4ksairc4wp6o'
);
