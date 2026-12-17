# How we worked it out

**The question:** is the "aye" in Metro Boomin and Future's "I Can't Save You (Interlude)" the one from 0:33 of Gunna's "My Soul"?

**The answer:** yes, it is the same recording. Where that recording first came from is still open.

![Spectrograms of both sounds](spectrogram.webp)

Gunna is on top, Metro below. The left column is the isolated vocal, the middle is the untouched mix, the right is the waveform. Both have the same pitch curve and the same sweep up to 2–3 kHz as the mouth moves from "ah" to "ee".

## What we did

1. **Started with previews.** Apple's official 30-second clips came first. The Gunna clip included 0:33. The Metro clip covered only about 0:45 to 1:15 and turned up nothing.
2. **Got the full songs** from the official YouTube uploads and isolated the vocals with [Demucs](https://github.com/facebookresearch/demucs).
3. **Searched the whole Metro track** for the syllable, trying different pitches and speeds. The best waveform hit, in both the isolated vocal and the full mix, was the very first moment of the song. The score was low, about 0.3, which is no better than a reversed copy gets. That made it a lead, not proof.
4. **Zoomed in with short slices.** Speeding a sound up without changing its pitch scrambles a whole-clip comparison, but slices of a few hundredths of a second still match. If it is the same recording, they should also match in order.
5. **Tried to prove it wrong** with other parts of both songs, pitch-shifted to match the "aye".

## Results

Slices are 35 ms long and start every 10 ms.

| Compared with Gunna's "aye" | Slices in order | Median match |
|---|---|---|
| Metro's opening, isolated vocal | 22 of 22 | 0.61 |
| Metro's opening, untouched full mix | 21 of 22 | 0.53 |
| Best of 1,564 pitch-matched snippets from both songs | 8 of 22 | 0.60 |
| Typical pitch-matched snippet | 2 of 22 | 0.21 |

The two bests in the third row are different snippets. The one scoring 0.60 had no two slices in order, which is why order matters more than score. In a related test, a copy of the "aye" we sped up ourselves scored 0.58, so about 0.6 is what a true match looks like after time-stretching.

Across those 0.21 seconds of Metro's track, the matches move through 0.24 seconds of Gunna's. That is where "about 12% faster" comes from.

## What went wrong along the way

- **The first two scans were useless.** They scored reversed audio as highly as the real thing, and the second missed a clip we had planted on purpose. Planted and reversed controls are what exposed them.
- **The first waveform test looked unfair on the planted clip** because we had buried it under louder vocals.
- **The previews misled us.** "No match" was true only for the 30 seconds we had.

## What we don't know

- **The original source.** [XXL's tracklist](https://www.xxlmag.com/gunna-drip-season-3-mixtape/) credits "My Soul" to Metro Boomin and London on da Track, so Metro links the two songs. He may have reused a session vocal or a sound from his own library. Both songs could also draw on an older record or sample pack. We found no source that names the sound or credits a sample.
- **Whether it was played from a sampler.** That is our best guess, since a kick drum lands with the "aye" in both songs. Metro's engineer has [described his setup](https://www.soundonsound.com/techniques/inside-track-metro-boomin-heroes-villains) as FL Studio and Pro Tools around an Akai MPC 2000XL, which is a sampler.
- **Whether it repeats.** We found it only at 0:00 of the Metro track. Later uses could be buried or processed differently.

Hearing the same "aye" in something released before February 2018 would help. If you know of one, open an issue.

## Run it yourself

You need `yt-dlp`, `ffmpeg` and [`uv`](https://docs.astral.sh/uv/):

    ./analysis/run.sh

If the Demucs model download fails on certificates on macOS, run `export SSL_CERT_FILE=/etc/ssl/cert.pem` first.

| Script | What it does |
|---|---|
| `1-find.py` | searches the whole Metro track for the syllable |
| `2-compare.py` | compares the two sounds slice by slice and draws the spectrograms |
| `3-pitch-matched-control.py` | runs the same comparison on pitch-matched snippets |

[`analysis/results.txt`](../analysis/results.txt) is the output of a full run. Scores move by about 0.01 between runs because the vocal separation is slightly random.
