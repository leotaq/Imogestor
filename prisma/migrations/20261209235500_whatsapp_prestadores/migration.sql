ALTER TABLE "User"
  ALTER COLUMN "email" DROP NOT NULL,
  ADD CONSTRAINT "User_login_identifier_check" CHECK (
    "email" IS NOT NULL OR (
      "role" = 'PRESTADOR' AND "phone" IS NOT NULL AND "phone" ~ '^\+[1-9][0-9]{7,14}$'
    )
  );

CREATE UNIQUE INDEX "User_provider_phone_login_key" ON "User" ("phone")
  WHERE "role" = 'PRESTADOR' AND "phone" IS NOT NULL;
