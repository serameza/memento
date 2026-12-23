-- Journal: the day a note belongs to (YYYY-MM-DD). Adds a column, removes nothing.
ALTER TABLE "Note" ADD COLUMN IF NOT EXISTS "journalDay" TEXT;

-- Notes made by the former "Daily journal" block (title "2026-12-23", with the color or the label it
-- gave them) join the journal.
UPDATE "Note" n
SET "journalDay" = e.title
FROM (
  SELECT DISTINCT ON ("userId", title) id, title
  FROM "Note"
  WHERE "userId" IS NOT NULL
    AND "trashedAt" IS NULL
    AND title ~ '^[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$'
    AND (color = '#FEF9C3' OR labels LIKE '%"daily"%')
  ORDER BY "userId", title, "contentUpdatedAt" DESC
) e
WHERE n.id = e.id AND n."journalDay" IS NULL;

-- One note per day and per account.
CREATE UNIQUE INDEX IF NOT EXISTS "Note_userId_journalDay_key" ON "Note"("userId", "journalDay");
