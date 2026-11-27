CREATE TYPE "MembershipPlan" AS ENUM ('MONTHLY', 'THREE_MONTH');
CREATE TYPE "MembershipTermStatus" AS ENUM ('ACTIVE', 'COMPLETED', 'TERMINATED');
ALTER TYPE "BillingPeriodStatus" ADD VALUE 'COVERED_BY_PACKAGE';

CREATE TABLE "MembershipTerm" (
    "id" TEXT NOT NULL,
    "membershipId" TEXT NOT NULL,
    "plan" "MembershipPlan" NOT NULL,
    "startsOn" DATE NOT NULL,
    "endsOn" DATE NOT NULL,
    "renewalDate" DATE NOT NULL,
    "price" DECIMAL(10,2) NOT NULL,
    "status" "MembershipTermStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "MembershipTerm_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "BillingPeriod" ADD COLUMN "termId" TEXT;
ALTER TABLE "Payment" ADD COLUMN "membershipTermId" TEXT;
ALTER TABLE "Payment" ADD COLUMN "voidedAt" TIMESTAMP(3);
ALTER TABLE "Payment" ADD COLUMN "voidReason" VARCHAR(500);

CREATE UNIQUE INDEX "MembershipTerm_membershipId_startsOn_key" ON "MembershipTerm"("membershipId", "startsOn");
CREATE INDEX "MembershipTerm_membershipId_startsOn_idx" ON "MembershipTerm"("membershipId", "startsOn");
CREATE INDEX "MembershipTerm_status_renewalDate_idx" ON "MembershipTerm"("status", "renewalDate");
CREATE INDEX "BillingPeriod_termId_idx" ON "BillingPeriod"("termId");
CREATE UNIQUE INDEX "Payment_membershipTermId_key" ON "Payment"("membershipTermId");

ALTER TABLE "MembershipTerm"
ADD CONSTRAINT "MembershipTerm_membershipId_fkey"
FOREIGN KEY ("membershipId") REFERENCES "Membership"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "BillingPeriod"
ADD CONSTRAINT "BillingPeriod_termId_fkey"
FOREIGN KEY ("termId") REFERENCES "MembershipTerm"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Payment"
ADD CONSTRAINT "Payment_membershipTermId_fkey"
FOREIGN KEY ("membershipTermId") REFERENCES "MembershipTerm"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
