-- Each notebook keeps its own display (list, grid, table or kanban). Adds a column, removes nothing.
ALTER TABLE "Notebook" ADD COLUMN IF NOT EXISTS "viewMode" TEXT;
