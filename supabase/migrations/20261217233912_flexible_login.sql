ALTER TABLE novo_gestor."User"
  ADD COLUMN username text,
  ADD CONSTRAINT "User_username_format" CHECK (username ~ '^[a-z][a-z0-9._-]{2,39}$'),
  ADD CONSTRAINT "User_username_key" UNIQUE (username),
  ADD CONSTRAINT "User_phone_key" UNIQUE (phone),
  DROP CONSTRAINT "User_login_identifier_check",
  ADD CONSTRAINT "User_login_identifier_check" CHECK (
    username IS NOT NULL OR nullif(btrim(email), '') IS NOT NULL
    OR (phone IS NOT NULL AND phone ~ '^\+[1-9][0-9]{7,14}$')
  );

DROP INDEX novo_gestor."User_provider_phone_login_key";
