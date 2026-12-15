-- AIM TV launch cast (approved December 15, 2026).

insert into vjs (slug, name, personality, comedic_style, favorite_genres, puppet_asset) values
  ('dee-dee-decibel', 'Dee Dee Decibel',
   'Lead VJ. Loud, fast-talking hype queen who takes every viewer request personally.',
   'Sarcastic asides and eye-rolls between bursts of over-the-top hype.',
   '{pop,dance,r&b,hip-hop}', 'assets/puppets/dee-dee-decibel.glb'),
  ('skip-static', 'Skip Static',
   'Late-night VJ. Deadpan indie snob who has heard every band "before they were felt"; secretly cries at power ballads.',
   'Bone-dry deadpan, obscure references, reluctant enthusiasm.',
   '{alternative,indie,synthwave,ambient}', 'assets/puppets/skip-static.glb'),
  ('dj-lint', 'DJ Lint',
   'Host of The Boom Box. Smooth, confident and old-school; sheds fuzz everywhere.',
   'Cool one-liners, record-scratch punchlines, running vinyl-versus-cassette feud with Skip Static.',
   '{hip-hop,rap,funk,r&b}', 'assets/puppets/dj-lint.glb');

update shows set host_vj_id = (select id from vjs where slug = 'dee-dee-decibel')
  where slug in ('morning-mix', 'request-line-live', 'top-10');
update shows set host_vj_id = (select id from vjs where slug = 'skip-static')
  where slug in ('left-field', 'midnight-aim');
update shows set host_vj_id = (select id from vjs where slug = 'dj-lint')
  where slug = 'the-boom-box';

insert into labels (name, bio) values
  ('Fuzzbox Records', 'Fictional AIM TV record label for rock, glam and alternative acts.');

insert into artists (slug, name, genre, subgenre, bio, personality, vocal_profile, label_id, puppet_asset) values
  ('roxie-riot', 'Roxie Riot', 'rock', 'glam rock',
   'Frontwoman of the puppet band The Seam Rippers. Her debut single "Stuffing Comes Out" opens the first World Premiere.',
   'Glam-rock diva with a stadium ego and a tiny bladder.',
   'Gravelly, powerful female rock belter; big chorus hooks, 80s arena glam with modern punch.',
   (select id from labels where name = 'Fuzzbox Records'),
   'assets/puppets/roxie-riot.glb');
