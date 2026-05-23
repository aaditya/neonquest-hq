-- Add CastResult enum values for the CP3 cast/counter pipeline. New values
-- must each be added in their own committed statement (Postgres requires
-- enum additions to be visible before any row references them).

ALTER TYPE "CastResult" ADD VALUE 'INTERRUPTED';
ALTER TYPE "CastResult" ADD VALUE 'REFLECTED';
