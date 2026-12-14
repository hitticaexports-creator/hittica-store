-- Redefining "Settlement" in an earlier migration dropped its freeze triggers; restore them.
DROP TRIGGER IF EXISTS "Settlement_frozen_update";
DROP TRIGGER IF EXISTS "Settlement_frozen_delete";
CREATE TRIGGER "Settlement_frozen_update" BEFORE UPDATE ON "Settlement" WHEN OLD."status" = 'SIGNED_OFF' BEGIN SELECT RAISE(ABORT, 'Signed-off settlement is immutable'); END;
CREATE TRIGGER "Settlement_frozen_delete" BEFORE DELETE ON "Settlement" WHEN OLD."status" = 'SIGNED_OFF' BEGIN SELECT RAISE(ABORT, 'Signed-off settlement is immutable'); END;
