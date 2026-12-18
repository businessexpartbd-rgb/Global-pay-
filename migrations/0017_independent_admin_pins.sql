-- Five independent administrator accounts. Existing rows and wallet data remain unchanged.
ALTER TABLE gp_team_admins ADD COLUMN gate TEXT NOT NULL DEFAULT '';
