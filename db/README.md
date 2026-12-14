# Database

Supabase Postgres, in a new project under the tiny-mana-studios organization (not created yet).

- `migrations/0001_core.sql` — labels, artists, albums, songs (with provenance), videos, shows, VJs, schedule slots, as-run log, and row-level security: the public can read what is approved and on air; only the service role writes.
- `seed/shows.sql` — the 17 AIM TV shows with their working titles.

Apply with the Supabase CLI (`supabase db push`) or paste into the SQL editor, migration first, then the seed.
