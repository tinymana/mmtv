-- AIM TV core schema, Phase 1.
-- Media files live on disk and in object storage; the database stores paths and metadata.
-- Public (anon) users can read what is on air; only the service role writes.

create extension if not exists pgcrypto;

-- ---------- fictional music industry ----------
create table labels (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique,
  bio         text,
  created_at  timestamptz not null default now()
);

create table artists (
  id               uuid primary key default gen_random_uuid(),
  slug             text not null unique,
  name             text not null,
  genre            text not null,
  subgenre         text,
  bio              text,
  personality      text,
  vocal_profile    text,                 -- how the music model should make them sound
  label_id         uuid references labels(id),
  puppet_asset     text,                 -- path to the rigged GLB
  voice_lora       text,                 -- ACE-Step LoRA id/path for a consistent sound
  status           text not null default 'active' check (status in ('active','hiatus','broken_up','retired')),
  is_fictional     boolean not null default true,
  created_at       timestamptz not null default now()
);

create table albums (
  id            uuid primary key default gen_random_uuid(),
  artist_id     uuid not null references artists(id),
  title         text not null,
  release_date  date,
  artwork_path  text,
  created_at    timestamptz not null default now()
);

create table songs (
  id               uuid primary key default gen_random_uuid(),
  artist_id        uuid not null references artists(id),
  album_id         uuid references albums(id),
  title            text not null,
  genre            text not null,
  subgenre         text,
  lyrics           text,
  bpm              numeric(6,2),
  musical_key      text,
  duration_s       numeric(8,2),
  release_date     date,
  content_rating   text not null default 'clean' check (content_rating in ('clean','mild','explicit')),
  audio_path       text,
  stems            jsonb,                -- {"vocals": "...", "instrumental": "..."}
  lyric_timings    jsonb,
  -- provenance: required for every generated file
  provider         text not null,        -- acestep | elevenlabs | suno_manual | human
  model_version    text,
  seed             bigint,
  prompt           text,
  cost_usd         numeric(10,4) not null default 0,
  license_terms    text,                 -- URL of the provider terms on the day it was made
  is_ai_generated  boolean not null default true,
  created_at       timestamptz not null default now()
);

-- ---------- videos ----------
create table videos (
  id               uuid primary key default gen_random_uuid(),
  song_id          uuid references songs(id),
  kind             text not null default 'music_video'
                   check (kind in ('music_video','vj_segment','bumper','station_id','promo','emergency')),
  style            text,                 -- puppet performance, lyric video, retro VHS, ...
  file_path        text not null,
  duration_s       numeric(8,2),
  status           text not null default 'queued'
                   check (status in ('queued','generating','qc_failed','awaiting_approval','approved','retired')),
  is_ai_generated  boolean not null default true,
  disclosure_text  text not null default 'AI music · fictional artist',
  premiere_at      timestamptz,
  cost_usd         numeric(10,4) not null default 0,
  qc               jsonb,                -- black frames, silence, loudness, duration checks
  created_at       timestamptz not null default now()
);

-- ---------- programming ----------
create table shows (
  id            uuid primary key default gen_random_uuid(),
  slug          text not null unique,
  name          text not null,
  format        text,
  genres        text[] not null default '{}',
  host_vj_id    uuid,
  daily_start   time,                    -- default slot, Pacific time
  daily_minutes int,
  active        boolean not null default true
);

create table vjs (
  id            uuid primary key default gen_random_uuid(),
  slug          text not null unique,
  name          text not null,
  personality   text,
  comedic_style text,
  favorite_genres text[] not null default '{}',
  voice_id      text,                    -- Chatterbox reference or ElevenLabs voice
  puppet_asset  text,
  created_at    timestamptz not null default now()
);

alter table shows add constraint shows_host_fk foreign key (host_vj_id) references vjs(id);

create table schedule_slots (
  id          uuid primary key default gen_random_uuid(),
  starts_at   timestamptz not null,
  show_id     uuid references shows(id),
  video_id    uuid not null references videos(id),
  position    int not null default 0,
  created_at  timestamptz not null default now()
);
create index schedule_slots_starts_at on schedule_slots (starts_at);

-- As-run log: what actually aired. Source of truth for "recently played" and charts.
create table playout_log (
  id          bigserial primary key,
  event       text not null default 'play' check (event in ('play','error','slate')),
  mode        text,                      -- main | emergency | slate
  video_id    uuid references videos(id),
  file        text,
  show_name   text,
  artist      text,
  title       text,
  reason      text,
  started_at  timestamptz not null default now()
);
create index playout_log_started_at on playout_log (started_at desc);

-- ---------- row-level security ----------
alter table labels          enable row level security;
alter table artists         enable row level security;
alter table albums          enable row level security;
alter table songs           enable row level security;
alter table videos          enable row level security;
alter table shows           enable row level security;
alter table vjs             enable row level security;
alter table schedule_slots  enable row level security;
alter table playout_log     enable row level security;

create policy "public read" on labels         for select using (true);
create policy "public read" on artists        for select using (true);
create policy "public read" on albums         for select using (true);
create policy "public read" on songs          for select using (true);
create policy "public read" on videos         for select using (status = 'approved');
create policy "public read" on shows          for select using (active);
create policy "public read" on vjs            for select using (true);
create policy "public read" on schedule_slots for select using (true);
create policy "public read" on playout_log    for select using (event = 'play');
-- No insert/update/delete policies: only the service role (producer, workers, playout) writes.
