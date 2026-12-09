ALTER TABLE "admin_user"
  ADD COLUMN "peut_valider_catalogue" BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN "password_reset_pending" BOOLEAN NOT NULL DEFAULT FALSE;
