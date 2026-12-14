-- CreateEnum
CREATE TYPE "OperatorNoticeKind" AS ENUM ('DISRUPTION', 'ANNOUNCEMENT');

-- CreateEnum
CREATE TYPE "OperatorNoticeSeverity" AS ENUM ('INFO', 'WARNING', 'CRITICAL');

-- CreateTable
CREATE TABLE "OperatorNotice" (
    "id" TEXT NOT NULL,
    "kind" "OperatorNoticeKind" NOT NULL,
    "severity" "OperatorNoticeSeverity" NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "stationEvas" INTEGER[],
    "authorId" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "publishedAt" TIMESTAMP(3),
    "resolvedAt" TIMESTAMP(3),
    "resolvedById" TEXT,

    CONSTRAINT "OperatorNotice_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "OperatorNotice_authorId_publishedAt_idx" ON "OperatorNotice"("authorId", "publishedAt");

-- CreateIndex
CREATE INDEX "OperatorNotice_resolvedAt_publishedAt_idx" ON "OperatorNotice"("resolvedAt", "publishedAt");

-- AddForeignKey
ALTER TABLE "OperatorNotice" ADD CONSTRAINT "OperatorNotice_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OperatorNotice" ADD CONSTRAINT "OperatorNotice_resolvedById_fkey" FOREIGN KEY ("resolvedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
