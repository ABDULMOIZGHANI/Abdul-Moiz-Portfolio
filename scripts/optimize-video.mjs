// Prepares a video for the portfolio: crops baked-in black bars, shrinks it for the web,
// and writes <slug>.mp4 + <slug>.jpg (poster) into public/videos/.
//
// Usage:  npm run video -- <input-file> <slug> [--max-mb 8] [--no-crop]
// Needs ffmpeg + ffprobe on your PATH (https://ffmpeg.org — on Windows: winget install Gyan.FFmpeg).
// Prints a JSON line with the values to paste into data/videos.json (duration, size, dimensions).
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, statSync } from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const input = args.find((a) => !a.startsWith("--"));
const slug = args.filter((a) => !a.startsWith("--") && a !== input && !/^\d+(\.\d+)?$/.test(a))[0];
const flag = (n) => args.includes(`--${n}`);
const maxMbArg = args.indexOf("--max-mb") >= 0 ? Number(args[args.indexOf("--max-mb") + 1]) : 0;

if (!input || !slug) {
  console.error("Usage: npm run video -- <input-file> <slug> [--max-mb 8] [--no-crop]");
  process.exit(1);
}

const outDir = path.resolve("public/videos");
mkdirSync(outDir, { recursive: true });
const outMp4 = path.join(outDir, `${slug}.mp4`);
const outJpg = path.join(outDir, `${slug}.jpg`);

const probe = JSON.parse(
  execFileSync("ffprobe", ["-v", "error", "-print_format", "json", "-show_format", "-show_streams", input], { encoding: "utf8" })
);
const v = probe.streams.find((s) => s.codec_type === "video");
const hasAudio = probe.streams.some((s) => s.codec_type === "audio");
const dur = Number(probe.format.duration);
const W = v.width, H = v.height;

/** Union of the content boxes found at a few points in the video — conservative, so dark scenes never get cut. */
function detectCrop() {
  let x1 = W, y1 = H, x2 = 0, y2 = 0, found = false;
  for (const p of [0.1, 0.4, 0.7]) {
    const r = spawnSync("ffmpeg", ["-hide_banner", "-ss", String(dur * p), "-t", "4", "-i", input, "-vf", "cropdetect=limit=24:round=2:reset=0", "-f", "null", "-"], { encoding: "utf8" });
    const m = [...(r.stderr || "").matchAll(/crop=(\d+):(\d+):(\d+):(\d+)/g)].pop();
    if (!m) continue;
    const [w, h, x, y] = m.slice(1).map(Number);
    x1 = Math.min(x1, x); y1 = Math.min(y1, y); x2 = Math.max(x2, x + w); y2 = Math.max(y2, y + h); found = true;
  }
  if (!found) return null;
  const even = (n) => n - (n % 2);
  const crop = { w: even(x2 - x1), h: even(y2 - y1), x: even(x1), y: even(y1) };
  // Ignore crops that remove less than 3% of the frame — not worth re-framing.
  return crop.w * crop.h >= W * H * 0.97 ? null : crop;
}

const crop = flag("no-crop") ? null : detectCrop();
const cw = crop ? crop.w : W, ch = crop ? crop.h : H;
const portrait = ch > cw * 1.2;
const maxW = portrait ? 720 : 1280;
const outW = Math.min(cw, maxW) - (Math.min(cw, maxW) % 2);

// Size budget by length: short clips stay small, long ones get a little more room.
const budgetMb = maxMbArg || (dur <= 45 ? 5 : dur <= 90 ? 8 : dur <= 150 ? 11 : 14);
const long = dur > 150;
const audioK = hasAudio ? (long ? 80 : 96) : 0;
// Quality floor: long videos are never squeezed below the bitrate that scored VMAF ~90 at 720p, even if that
// goes over the size budget. (--max-mb overrides it.)
const floorK = maxMbArg ? 300 : portrait ? 600 : 1100;
const videoK = Math.round(Math.max(floorK, Math.min(portrait ? 1500 : 2200, (budgetMb * 8192) / dur - audioK)));

const filter = [crop ? `crop=${crop.w}:${crop.h}:${crop.x}:${crop.y}` : null, `scale=${outW}:-2`].filter(Boolean).join(",");

console.error(`→ ${slug}: ${W}x${H}, ${dur.toFixed(1)}s${crop ? `, crop ${crop.w}x${crop.h} (bars removed)` : ""}, out ${outW}w @ ≤${videoK}k video`);

execFileSync("ffmpeg", [
  "-hide_banner", "-loglevel", "error", "-y", "-i", input,
  "-vf", filter,
  "-c:v", "libx264", "-preset", long ? "slow" : "medium", "-crf", long ? "28" : "27", "-maxrate", `${videoK}k`, "-bufsize", `${videoK * 3}k`,
  "-profile:v", "high", "-pix_fmt", "yuv420p", "-movflags", "+faststart",
  ...(hasAudio ? ["-c:a", "aac", "-b:a", `${audioK}k`, "-ac", "2"] : ["-an"]),
  outMp4,
], { stdio: "inherit" });

// Poster: a frame ~12% in (past any black fade-in), same crop and size as the video.
execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-ss", String(Math.min(dur * 0.12, 6)), "-i", input, "-frames:v", "1", "-vf", filter, "-q:v", "4", outJpg], { stdio: "inherit" });

const sec = Math.round(dur);
const iso = `PT${sec >= 60 ? `${Math.floor(sec / 60)}M` : ""}${sec % 60 || sec < 60 ? `${sec % 60}S` : ""}`;
const dim = JSON.parse(execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "json", outMp4], { encoding: "utf8" })).streams[0];

console.log(JSON.stringify({
  slug,
  src: `/videos/${slug}.mp4`,
  poster: `/videos/${slug}.jpg`,
  duration: iso,
  seconds: sec,
  width: dim.width,
  height: dim.height,
  vertical: dim.height > dim.width * 1.2,
  croppedBars: Boolean(crop),
  sizeMB: Number((statSync(outMp4).size / 1048576).toFixed(2)),
  posterKB: Math.round(statSync(outJpg).size / 1024),
}));
