# Midnight AIM: the overnight music show

Plays every song that's been made, shuffled, forever. The first 90 minutes mix in the lively kinds, then it winds down to the calm ones. Five 3D worlds follow the music, titles come up in the lower third, and a VJ pops up every two or three songs to introduce one.

| File | What it does |
| --- | --- |
| `songs.json` | The catalog: title, band, album, style, lyrics, which VJ introduces it and what they say |
| `app.js` | The director: what plays next, titles, VJ breaks, changing worlds |
| `worlds.js` | Fuzz, Tellies, Chute, Wax and Drift, the color sets, and which kind of song goes where (`SUITS`) |
| `vj.js`, `sound.js` | The puppets, and turning sound into movement |
| `make_songs.py`, `make_vj.py` | Run on the streaming PC: songs with ACE-Step 1.5, VJ intros with Chatterbox Turbo from `voices/*_ref.wav` |
| `build.py` | Run it after any change. It writes `files.json`, which tells the PC what to download |

The bands are invented. The AIM TV characters are the VJs, never the artists.

**The collection** is 225 songs, about 14 hours, so a song waits at least a night and a half before it comes back. What has played is remembered from night to night. Each quarter about 50 songs carry over and about 175 new ones replace the rest: take the old ones out of `songs.json` and they stop playing, though their files stay on the PC.

**Add songs:** add them to `songs.json` with a new `id`, run `python show/build.py`, commit and push. The TPN Control Center picks them up within half an hour and offers to make them.

**Look at it without any songs:** serve this repository and open `show/?demo`. Add `&world=fuzz` (or `tellies`, `chute`, `wax`, `drift`) to stay in one place.

Fonts: Bungee and Permanent Marker, both open licensed.
