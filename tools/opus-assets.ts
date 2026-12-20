import { writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { OPUS_ASSETS, OPUS_DIR, PROBE_AUDIO_RATE, samplesOf } from "../src/probe/audio.ts";
import { FFMPEG_HINT } from "../src/sim/record.ts";
import { encodeWav } from "../src/sim/sound.ts";

const ffmpeg = Bun.which("ffmpeg");
if (!ffmpeg) throw new Error(`${FFMPEG_HINT}.`);
const tmp = mkdtempSync(join(tmpdir(), "mj-opus-"));
try {
  for (const a of OPUS_ASSETS) {
    const wav = join(tmp, `${a.id}.wav`);
    writeFileSync(wav, encodeWav(samplesOf(a.seconds, a.sample), PROBE_AUDIO_RATE));
    const out = join(OPUS_DIR, a.file);
    const r = Bun.spawnSync([ffmpeg, "-hide_banner", "-loglevel", "error", "-y", "-i", wav, "-c:a", "libopus", "-b:a", `${a.kbps}k`, "-vbr", "constrained", "-map_metadata", "-1", "-fflags", "+bitexact", "-flags:a", "+bitexact", out]);
    if (r.exitCode !== 0) throw new Error(`ffmpeg failed on ${a.file}: ${r.stderr}`);
    console.log(`${out}: ${Bun.file(out).size} bytes`);
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
