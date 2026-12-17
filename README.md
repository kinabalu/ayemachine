# Aye Machine

A beat machine built from one sound: the "aye" that appears in both Gunna's "My Soul" (2018) and Metro Boomin and Future's "I Can't Save You (Interlude)" (2022).

**Play it: https://ayemachine.wecodefire.com**

![The Aye Machine step sequencer](docs/app.webp)

## Where the sound comes from

It started with a hunch that the "aye" opening the Metro Boomin track was the same one heard 33 seconds into "My Soul". Comparing the waveforms says it is the same recording.

| | Gunna, "My Soul" | Metro Boomin & Future, "I Can't Save You (Interlude)" [feat. Don Toliver] |
|---|---|---|
| Listen | [YouTube](https://youtu.be/oTNZgtdVSrQ) · [Apple Music](https://music.apple.com/us/album/my-soul/1457014642?i=1457014748) | [YouTube](https://youtu.be/4ODmccgeQA4) · [Apple Music](https://music.apple.com/us/album/i-cant-save-you-interlude-feat-don-toliver/1657271960?i=1657271973) |
| Album | Drip Season 3 (2018) | HEROES & VILLAINS (2022) |
| Where | about 0:33.4 | 0:00, the first sound in the song |
| Pitch | original | same |
| Speed | original | about 12% faster |
| Effects | mostly dry | smeared tail, probably reverb or echo |

Cut the first 0.2 seconds of the Metro track into 22 overlapping slices, search for each inside Gunna's "aye", and all 22 land in order. The best of 1,564 other pitch-matched snippets managed 8.

[How we worked it out](docs/how-we-did-it.md) has the full story, including what failed and what is still unknown.

## The machine

- Eight pitch rows in F minor pentatonic. F3 is the sample's own pitch.
- Five ways to play the sound: Aye, Chop, Flip, Stutter and Dive.
- **Aye speed** changes length without changing pitch. It starts at 1.14x, close to the speed-up in the Metro track.
- Synthesized drums and a tuned 808, swing, reverb, echo, four patterns that chain, a random beat generator and WAV export.
- **Swap the sound** loads any audio file.

Keys: Space plays, A to K hit the pitches, 1 to 5 pick the style, Cmd/Ctrl+Z undoes.

It is plain HTML, CSS and JavaScript using the Web Audio API. There is no build step: open `public/index.html`.

## What's here

| Path | What it is |
|---|---|
| `public/` | the site |
| `analysis/` | scripts that compare the two songs, plus `results.txt` from a full run |
| `docs/` | the write-up and images |
| `tools/` | the icon generator and an iPhone test that runs in WebKit |
| `aye.wav` | the source clip for `public/sample.js` |

To change the built-in sound, replace `aye.wav` (16-bit mono) and run:

    printf 'window.AYE_WAV = "%s";\n' "$(base64 -i aye.wav | tr -d '\n')" > public/sample.js

## Deploy

The site is an assets-only Cloudflare Worker, configured in `cloudflare.config.ts`:

    npm install
    npm run deploy

## About the sample

The 0.36-second "aye" is cut from "My Soul". It belongs to its rights holders and has not been cleared. If you release a beat made here, clear the sample or swap in your own sound. The full songs are not in this repo.

## License

The code and write-up are under the [MIT License](LICENSE). It does not cover:

- **The "aye" sample** (`aye.wav` and `public/sample.js`), which belongs to its rights holders.
- **The spectrogram and analysis inputs**, as far as they derive from the two songs.
- **The fonts**, [Bagel Fat One](https://fonts.google.com/specimen/Bagel+Fat+One) and [Schibsted Grotesk](https://fonts.google.com/specimen/Schibsted+Grotesk), which are under the SIL Open Font License. Their license texts are in `public/assets/fonts/`.
