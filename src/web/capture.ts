const PICTURE_PX = 1080;
const FILLS = 0.88;
const RIM_PX = 14;
const HOME_ICON_PX = 180;
const FPS = 30;
const BITS_PER_S = 8_000_000;
// X takes at most 2 min 20 s from a free account.
export const LONGEST_CLIP_S = 140;
const FORMATS = ["video/mp4;codecs=avc1.640028,mp4a.40.2", "video/mp4;codecs=avc1.42E01F,opus", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm"];

export interface Look { title: string; background: string; round: boolean }

export const fileName = (title: string, extension: string) => `${title.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").toLowerCase() || "watch"}.${extension}`;

function compose(canvas: HTMLCanvasElement, screens: HTMLCanvasElement[], { background, round }: Look) {
  const g = canvas.getContext("2d")!, width = PICTURE_PX * (screens.length > 1 ? 16 / 9 : 1), cell = width / screens.length;
  if (canvas.width !== width || canvas.height !== PICTURE_PX) Object.assign(canvas, { width, height: PICTURE_PX });
  g.imageSmoothingQuality = "high";
  g.fillStyle = background;
  g.fillRect(0, 0, width, PICTURE_PX);
  for (const [i, screen] of screens.entries()) {
    const scale = (Math.min(cell, PICTURE_PX) * FILLS) / Math.max(screen.width, screen.height), w = screen.width * scale, h = screen.height * scale;
    const x = cell * (i + 0.5) - w / 2, y = (PICTURE_PX - h) / 2;
    const edge = (grow: number) => { g.beginPath(); g.roundRect(x - grow, y - grow, w + 2 * grow, h + 2 * grow, round ? w / 2 + grow : w * 0.06 + grow); };
    edge(RIM_PX);
    g.fillStyle = "#2a2d31";
    g.fill();
    g.save();
    edge(0);
    g.clip();
    g.drawImage(screen, x, y, w, h);
    g.restore();
  }
}

// A phone's share sheet reaches the X app. A computer gets the file.
async function hand(file: File): Promise<"shared" | "saved"> {
  if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return "shared";
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return "shared";
    }
  }
  download(file);
  return "saved";
}

export function download(file: File) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(file);
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

// iOS fills a see-through icon with black and blurs a small one.
export async function homeScreenIcon(icon: HTMLImageElement, background: string) {
  await icon.decode();
  const canvas = document.createElement("canvas"), g = canvas.getContext("2d")!, scale = (HOME_ICON_PX * 0.8) / Math.max(icon.naturalWidth, icon.naturalHeight), w = icon.naturalWidth * scale, h = icon.naturalHeight * scale;
  canvas.width = canvas.height = HOME_ICON_PX;
  g.imageSmoothingEnabled = false;
  g.fillStyle = background;
  g.fillRect(0, 0, HOME_ICON_PX, HOME_ICON_PX);
  g.drawImage(icon, (HOME_ICON_PX - w) / 2, (HOME_ICON_PX - h) / 2, w, h);
  document.head.append(Object.assign(document.createElement("link"), { rel: "apple-touch-icon", href: canvas.toDataURL() }));
}

export async function takePicture(screens: HTMLCanvasElement[], look: Look): Promise<string> {
  const canvas = document.createElement("canvas");
  compose(canvas, screens, look);
  const png = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/png"));
  if (!png) return "The browser couldn't make the picture.";
  const file = new File([png], fileName(look.title, "png"), { type: "image/png" });
  return (await hand(file)) === "saved" ? `Saved ${file.name}` : "";
}

export class Clip {
  static readonly supported = typeof MediaRecorder !== "undefined" && "captureStream" in HTMLCanvasElement.prototype;
  private canvas = document.createElement("canvas");
  private recorder: MediaRecorder;
  private parts: Blob[] = [];
  private startedAt = performance.now();

  constructor(private screens: () => HTMLCanvasElement[], private look: Look, sound: MediaStream) {
    this.frame();
    const type = FORMATS.find((f) => MediaRecorder.isTypeSupported(f));
    this.recorder = new MediaRecorder(new MediaStream([...this.canvas.captureStream(FPS).getVideoTracks(), ...sound.getAudioTracks()]), { ...(type && { mimeType: type }), videoBitsPerSecond: BITS_PER_S });
    this.recorder.addEventListener("dataavailable", (e) => { if (e.data.size) this.parts.push(e.data); });
    this.recorder.start(1000);
  }

  get seconds() { return (performance.now() - this.startedAt) / 1000; }

  frame() { compose(this.canvas, this.screens(), this.look); }

  async finish(): Promise<string> {
    await new Promise((done) => { this.recorder.addEventListener("stop", done, { once: true }); this.recorder.stop(); });
    for (const track of this.recorder.stream.getVideoTracks()) track.stop();
    const type = this.recorder.mimeType.split(";")[0]!, webm = type.includes("webm");
    const file = new File(this.parts, fileName(this.look.title, webm ? "webm" : "mp4"), { type });
    if ((await hand(file)) === "shared") return "";
    const problem = webm ? " X takes MP4, and this browser records WebM." : /opus/.test(this.recorder.mimeType) ? " X asks for AAC sound, and this browser records Opus, so check the sound after you post it." : "";
    return `Saved ${file.name}.${problem}`;
  }
}
