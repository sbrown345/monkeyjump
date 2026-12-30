# The Second Hands

> **Game / tech demo.** **Purpose:** Prove that a rhythm game with a full band works on a watch that plays one sound at a time. **Goal:** Every tap plays your guitar inside the whole mix, and a miss drops only your guitar.

When you pick up an old guitar at a pawn shop, the dead watch you just bought counts you in. It belonged to the drummer of the Second Hands, a rock band who were running late for the biggest gig of their lives in 1979. Their ghosts have been stuck in the watch ever since. Play guitar to help them get past Mr. Quartz and make it to the show by midnight.

![Playing in a cavern with the skeleton drummer, in the clockwork hall with Mr. Quartz, and on the moonlit stage with three of the band](../../assets/demos/second-hands.webp)

Notes come down three lanes. Tap the left, middle or right of the screen, anywhere from top to bottom, as a note reaches its ring. A gold bar takes a tap anywhere. Keep holding a note with a tail. Leave Mr. Quartz's crystals alone. A tap at the wrong time or in the wrong lane flashes red, buzzes, ends your streak and tires the band. The stars count how close your taps were as well as how many notes you hit, and wrong taps take away from them. The ring around the screen is the band's strength, and the song stops when it runs out, except in chapter 1. START or BACK pauses.

Every chapter has two levels, and you can start on either. **Hard** brings the notes down faster, has you play most of the quick notes that Normal plays for you, and costs more for a miss. The watch keeps your best score and stars for each chapter on each level, the chapters you have reached and how late your taps arrive. Swipe on the level screen to change chapter.

## How one speaker plays a band

`Audio.Output` has one voice, and starting a clip stops the last one. So nothing is mixed on the watch. [`bake-songs.ts`](bake-songs.ts) bakes two clips for every note you can play:

- **Hit:** the whole band from that note on, with your note and the lick after it.
- **Miss:** a scratched string, then the band without you, from the moment the note can no longer be hit.

Each clip runs a little past the next note. A tap cuts to the next hit clip exactly as its note starts, so the attack covers the join. If no tap comes, the miss clip takes over. Repeated bars share clips, and so do the two levels. The 897 notes take 1,040 clips, which are 3.3 MB as 32 kbps Opus.

Four things about the watch shaped this:

- Cutting in on a playing clip costs about 14 ms (fēnix 9 Pro, firmware 8.26). For an Opus clip mj adds 21 ms, measured on firmware 7.22 for plays that didn't cut in.
- Playing the clip that is already playing stops it. When two notes in a row need the same sound, the baker writes it twice.
- `getPosition()` always reads 0, so the game keeps its own clock from when the count-in starts.
- A finger is heard some time after it lands. The game learns how late from your taps and saves it.

**Not tested on a watch.** mj swaps clips with no gap. How long the real speaker is silent between two clips isn't measured, and neither is how late a tap sounds.

## The light show

Each effect comes from another demo and fits in what is left of a frame.

- **Stage lights and lit lanes** are pictures drawn with `BLEND_MODE_ADDITIVE`, as in [Mirage](../mirage) and [Astra Camera](../astra-camera). Only `drawBitmap` adds light on this watch, so they are drawn at their own size.
- **Sparks, and the stage jumping on a strum,** come from [Firebridge](../firebridge). A spark's place is worked out from the time since the hit, so nothing is stored for it.
- **Scores and captions** are drawn once and copied until they change, as in [Tilewind](../tilewind). Without that the show took the game under 30 fps.

## What to read

| File | What it shows |
| --- | --- |
| [`songs.ts`](songs.ts) | The five songs, written a bar at a time as text |
| [`synth.ts`](synth.ts) | Every instrument, made from sums: a plucked string through an amplifier, bass, organ, voice, drums |
| [`bake-songs.ts`](bake-songs.ts) | Cutting songs into clips, and writing each chart as JSON |
| [`source/Gig.mc`](source/Gig.mc) | Judging taps, and drawing the road, the notes and the band |
| [`source/Show.mc`](source/Show.mc) | The light show |
| [`source/Scores.mc`](source/Scores.mc) | Saved bests |
| [`source/Speaker.mc`](source/Speaker.mc) | Loading and playing clips |
| [`source/SecondHands.mc`](source/SecondHands.mc) | The screens, and `Selectable`s that hear a finger the moment it lands |
| [`source/Story.mc`](source/Story.mc) | The story |

## Build, play and change it

The clips and pictures are checked in. Run these from the repository root.

```sh
bun src/cli.ts build demos/second-hands
bun demos/second-hands/play.ts 4
bun demos/second-hands/play.ts 3 --skip 2 --expect stopped
bun demos/second-hands/through.ts
```

[`through.ts`](through.ts) plays the whole show from an empty watch, once on Normal and once on Hard. A third player pauses, is covered, quits, plays badly, fails and starts again. It checks the scores, the chapters that open and what is still there after a relaunch.

[`play.ts`](play.ts) plays a chapter by tapping, up to 25 ms early or late, and fails if the chapter doesn't end as expected. `--hard` plays the Hard level and `--skip 2` misses every second note, `--error 100` taps loosely and `--mash` taps without listening. It saves screenshots to `out/second-hands/chapter-4/`, with the steps to film the same run:

```sh
bun src/cli.ts build demos/second-hands --release
cd out/second-hands/chapter-4
bun ../../../src/cli.ts record ../../../demos/second-hands/bin/release/SecondHands.prg play.mp4 "$(cat steps.txt)" --seed seed.json --frames 5000
```

After changing a song, run `bun demos/second-hands/bake-songs.ts` (needs ffmpeg). It also writes each song in one piece to `out/second-hands/`, to listen to. [`listen.ts`](listen.ts) compares that with the sound of a film, to find gaps. After changing a picture in `art/`, run `bun demos/second-hands/bake-art.ts` (needs ImageMagick). The pictures were generated with GPT-6.3 Astra.
