-- Speaking voice for artists (interviews, Behind the Felt), plus the launch cast's ElevenLabs voices.
alter table artists add column if not exists voice_id text;

update vjs set voice_id = 'UiKJTGaKA864UDh0Ua0v' where slug = 'dee-dee-decibel';
update vjs set voice_id = '6rvla4w14fNTmjj69St9' where slug = 'skip-static';
update vjs set voice_id = 'i1PJYNDfLRGugFbsCkAI' where slug = 'dj-lint';
update artists set voice_id = 'PoE15vJCqrznojSgzOMg' where slug = 'roxie-riot';
