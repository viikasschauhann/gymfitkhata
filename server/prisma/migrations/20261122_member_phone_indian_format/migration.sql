-- Data-only migration: store member phones in the canonical "+91-XXXXXXXXXX" form used by the API
-- (see server/src/modules/members/phone.ts). No schema change.
--
-- Converts recognisable Indian mobile numbers only:
--   9922545467 / 09922545467 / 919922545467 / +919922545467, with optional spaces, dashes, dots or brackets.
-- Rows that are not valid Indian mobiles (e.g. the fictional dev seed numbers 0000000001...) are left unchanged
-- and must be corrected through the Edit member form before their phone can be saved again.
--
-- If two existing rows normalise to the same number, the unique index on "phone" makes this migration fail and
-- roll back. Resolve the duplicate members first, then re-run.

UPDATE "Member"
SET "phone" = '+91-' || RIGHT(regexp_replace("phone", '[\s().-]', '', 'g'), 10)
WHERE regexp_replace("phone", '[\s().-]', '', 'g') ~ '^(\+?91|0)?[6-9][0-9]{9}$'
  AND "phone" !~ '^\+91-[6-9][0-9]{9}$';
