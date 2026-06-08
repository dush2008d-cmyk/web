/*
  Warnings:

  - A unique constraint covering the columns `[robloxUsername]` on the table `User` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE "User" ADD COLUMN     "robloxUsername" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "User_robloxUsername_key" ON "User"("robloxUsername");
