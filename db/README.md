# Database

Supabase Postgres: project `aim-tv` (`mpdesdsdzgtofslbrdgy`, US West) in the tiny-mana-studios organization, created December 14, 2026. Both files below have been applied there.

- API URL: `https://mpdesdsdzgtofslbrdgy.supabase.co`
- Publishable key (safe in web pages; RLS limits it to reading public rows): `sb_publishable_l732T70z9jrFduIu6D__3g_TI8GfBrD`
- The service-role key is for the producer and workers only. Keep it in a local `.env`, never in git.

- `migrations/0001_core.sql` — labels, artists, albums, songs (with provenance), videos, shows, VJs, schedule slots, as-run log, and row-level security: the public can read what is approved and on air; only the service role writes.
- `seed/shows.sql` — the 17 AIM TV shows with their working titles.

Apply with the Supabase CLI (`supabase db push`) or paste into the SQL editor, migration first, then the seed.
