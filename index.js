// Aurral download source: SoundCloud search and pasted links, both through the yt-dlp that ships in the Aurral image.
import { execFile } from "node:child_process";
import { readdir, rename, rm, stat } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);
const AUDIO = new Set([".mp3", ".m4a", ".opus", ".ogg", ".flac", ".wav", ".aac"]);
// SoundCloud's own progressive MP3 first (needs no ffmpeg), then the best audio it has.
const FORMAT = "http_mp3_1_0/bestaudio[ext=mp3]/bestaudio[ext=m4a]/bestaudio";

const text = (value) => String(value ?? "").trim();
const norm = (value) =>
  text(value)
    .toLowerCase()
    .replace(/[\(\[][^)\]]*[\)\]]/g, " ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

function maxResults(settings) {
  const n = Number(settings?.maxResults);
  return Number.isFinite(n) && n >= 1 ? Math.min(25, Math.floor(n)) : 10;
}

async function ytdlp(args, { timeout = 55_000 } = {}) {
  try {
    const { stdout } = await run("yt-dlp", ["--no-warnings", "--no-cache-dir", "--ignore-config", ...args], {
      timeout,
      maxBuffer: 64 * 1024 * 1024,
    });
    return stdout;
  } catch (error) {
    const detail = text(error.stderr).split("\n").filter(Boolean).pop() || error.message;
    throw new Error(`yt-dlp: ${detail.slice(0, 200)}`);
  }
}

// "Artist - Title (Official Audio)" is common on SoundCloud; otherwise the uploader is the artist.
function split(entry) {
  const raw = text(entry.track || entry.title);
  const cleaned = raw.replace(/\s*[\(\[](official|lyrics?|audio|video|music video|hd|hq|visuali[sz]er)[^)\]]*[\)\]]/gi, "").trim();
  const dash = cleaned.match(/^(.{1,80}?)\s+[-–—]\s+(.+)$/);
  const artist = text(entry.artist || entry.creator || entry.uploader);
  if (dash && !entry.artist) return { artist: dash[1].trim(), title: dash[2].trim() };
  return { artist, title: cleaned || raw };
}

function toResult(entry) {
  const url = text(entry.webpage_url || entry.url);
  if (!url) return null;
  const { artist, title } = split(entry);
  if (!title) return null;
  return {
    id: text(entry.id) || url,
    title,
    artist: artist || "Unknown",
    album: text(entry.album) || undefined,
    durationMs: entry.duration ? Math.round(entry.duration * 1000) : undefined,
    format: "mp3",
    bitrate: 128,
    data: { url, title, artist: artist || "Unknown", album: text(entry.album) },
  };
}

function score(result, track) {
  let s = 0;
  const want = norm(track?.title);
  const have = norm(`${result.title} ${result.artist}`);
  if (want && have.includes(want)) s += 3;
  const artist = norm(track?.artist);
  if (artist && have.includes(artist)) s += 2;
  if (track?.durationMs && result.durationMs) {
    const gap = Math.abs(track.durationMs - result.durationMs) / track.durationMs;
    if (gap < 0.08) s += 3;
    else if (gap < 0.25) s += 1;
    else s -= 3;
  }
  return s;
}

async function fromLink(link) {
  const out = JSON.parse(await ytdlp(["--flat-playlist", "-J", link], { timeout: 55_000 }));
  const entries = out.entries ? out.entries.filter(Boolean) : [out];
  return entries
    .map((entry) => toResult({ ...entry, webpage_url: entry.webpage_url || entry.url || link }))
    .filter(Boolean)
    .slice(0, 50);
}

async function fromSearch(settings, track) {
  const query = [track?.artist, track?.title].filter(Boolean).join(" ").trim();
  if (!query) return [];
  const out = JSON.parse(await ytdlp(["--flat-playlist", "-J", `scsearch${maxResults(settings)}:${query}`]));
  return (out.entries ?? [])
    .map(toResult)
    .filter(Boolean)
    .map((result) => ({ result, s: score(result, track) }))
    .filter(({ s }) => s > 0)
    .sort((a, b) => b.s - a.s)
    .map(({ result }) => result);
}

export default {
  async test() {
    const version = text(await ytdlp(["--version"], { timeout: 15_000 }));
    const out = JSON.parse(await ytdlp(["--flat-playlist", "-J", "scsearch1:test"], { timeout: 25_000 }));
    if (!out.entries?.length) throw new Error("SoundCloud answered, but returned no results");
    return { message: `yt-dlp ${version} can search SoundCloud` };
  },

  downloadSource: {
    async search({ settings, track, input }) {
      const link = text(input);
      if (link) return fromLink(link);
      if (settings?.manualOnly === true) return [];
      return fromSearch(settings, track);
    },

    async download({ result, directory }) {
      const url = text(result?.data?.url);
      if (!url) throw new Error("This result has no link");
      await ytdlp(
        ["--no-playlist", "-f", FORMAT, "-o", path.join(directory, "download.%(ext)s"), url],
        { timeout: 25 * 60_000 },
      );
      const files = (await readdir(directory)).filter((name) => AUDIO.has(path.extname(name).toLowerCase()));
      if (!files.length) throw new Error("yt-dlp finished without an audio file");
      const file = files[0];
      const ext = path.extname(file).toLowerCase();
      const final = `${text(result.data.artist)} - ${text(result.data.title)}${ext}`.replace(/[\\/:*?"<>|]+/g, "_");
      const tagged = path.join(directory, `tagged${ext}`);
      try {
        const meta = ["-metadata", `title=${result.data.title}`, "-metadata", `artist=${result.data.artist}`];
        if (result.data.album) meta.push("-metadata", `album=${result.data.album}`);
        await run("ffmpeg", ["-y", "-v", "error", "-i", path.join(directory, file), "-map", "0:a", "-c", "copy", ...meta, tagged], {
          timeout: 120_000,
        });
        if ((await stat(tagged)).size > 1024) {
          await rm(path.join(directory, file), { force: true });
          await rename(tagged, path.join(directory, final));
          return { path: final };
        }
      } catch {
        await rm(tagged, { force: true });
      }
      await rename(path.join(directory, file), path.join(directory, final));
      return { path: final };
    },
  },
};
