// Renders the chosen sounds of the audition studio into public/assets/sounds/*.wav.
//   node tools/render_sounds.mjs [--studio <audition_studio directory>] [--browser <Chromium-based browser>]
// synth.js draws its sounds with the Web Audio API, so a headless browser runs it (OfflineAudioContext) and posts the
// samples back. The studio is only read. Run it again after tools/build_assets.py, which rewrites the asset lists.
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const TIMEOUT_MS = 60_000;
// The plane is heard for as long as it is seen, so its sound is rendered as a loop.
const LOOPED = "plane_flyby";
// Not Brave: its fingerprinting protection changes the samples a page reads, differently in every run.
const BROWSERS = [
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
];

const option = (name) => {
  const i = process.argv.indexOf(name);
  return i < 0 ? undefined : process.argv[i + 1];
};
const assets = fileURLToPath(new URL("../public/assets/", import.meta.url));
const studio = option("--studio") ?? fileURLToPath(new URL("../../audition_studio/", import.meta.url));
const browser = option("--browser") ?? BROWSERS.find((path) => existsSync(path));
if (!browser) throw new Error("Neither Edge nor Chrome was found; pass a Chromium-based browser other than Brave with --browser.");
const synth = readFileSync(join(studio, "synth.js"));
const chosen = JSON.parse(readFileSync(join(studio, "mcity_audition_selection.json"), "utf8")).sounds;

// Runs in the browser.
async function renderAll(chosen, looped) {
  const RATE = 44100;
  const { SOUND_CATALOG, renderBuffer, audioBufferToWav } = window.McitySynth;

  // The approved sound swells for 0.75 s and then falls to silence. For the loop it is held as it is at its fullest:
  // every automation stops at HOLD_S, the noise is played forwards and backwards with crossfades, and the tones are
  // rounded to whole cycles, so that the end meets the beginning.
  const HOLD_S = 0.75, NOISE_S = 2.3, FADE_S = 0.3;
  const LOOP_S = 2 * (NOISE_S - FADE_S);

  function heldParam(param, wholeCycles) {
    let from = null;
    const at = (value, when, ramp) => {
      const t = Math.min(1, (HOLD_S - from.when) / (when - from.when));
      const held = ramp === "exp" ? from.value * (value / from.value) ** t : from.value + (value - from.value) * t;
      return wholeCycles ? Math.round(held * LOOP_S) / LOOP_S : held;
    };
    const hold = (ramp) => (value, when) => {
      if (when <= HOLD_S) from = { value, when };
      else param.value = at(value, when, ramp);
    };
    return { setValueAtTime: (value, when) => { from = { value, when }; param.value = value; },
      linearRampToValueAtTime: hold("lin"), exponentialRampToValueAtTime: hold("exp") };
  }

  async function renderHeld(play, source, seconds) {
    const real = new OfflineAudioContext(1, Math.ceil(RATE * seconds), RATE);
    const master = real.createGain();
    master.gain.value = 0.9;
    master.connect(real.destination);
    const wrap = (node, params, audible = true) => {
      const held = { node, connect: (next) => audible && node.connect(next.node ?? next), start: () => node.start(0), stop() {} };
      for (const [name, wholeCycles] of params) held[name] = heldParam(node[name], wholeCycles);
      return new Proxy(held, {
        get: (o, key) => (key in o ? o[key] : node[key]),
        set: (_o, key, value) => { node[key] = value; return true; },
      });
    };
    play({
      currentTime: 0, sampleRate: RATE,
      createBuffer: (...a) => real.createBuffer(...a),
      createOscillator: () => wrap(real.createOscillator(), [["frequency", true], ["detune", false]], source === "tone"),
      createBufferSource: () => wrap(real.createBufferSource(), [], source === "noise"),
      createGain: () => wrap(real.createGain(), [["gain", false]]),
      createBiquadFilter: () => wrap(real.createBiquadFilter(), [["frequency", false], ["Q", false]]),
    }, master);
    return (await real.startRendering()).getChannelData(0);
  }

  async function renderLoop(play) {
    const SETTLE = Math.round(0.4 * RATE);
    const noise = (await renderHeld(play, "noise", 0.4 + NOISE_S)).slice(SETTLE);
    const tones = (await renderHeld(play, "tone", 0.4 + LOOP_S)).slice(SETTLE);
    const loop = new AudioBuffer({ length: Math.round(LOOP_S * RATE), sampleRate: RATE });
    const out = loop.getChannelData(0);
    const fade = Math.round(FADE_S * RATE), half = out.length / 2, taken = half + fade;
    for (const [offset, sample] of [[0, (i) => noise[i]], [half, (i) => noise[taken - 1 - i]]]) {
      for (let i = 0; i < taken; i++) {
        const edge = Math.min(1, i / fade, (taken - i) / fade);
        out[(offset + i) % out.length] += sample(i) * Math.sin((edge * Math.PI) / 2);
      }
    }
    for (let i = 0; i < out.length; i++) out[i] += tones[i];
    return loop;
  }

  for (const [id, { variant }] of Object.entries(chosen)) {
    const { play } = SOUND_CATALOG.find((s) => s.id === id).variants[variant - 1];
    const buffer = id === looped ? await renderLoop(play) : await renderBuffer(id, variant - 1);
    await fetch("/sound/" + id, { method: "POST", body: audioBufferToWav(buffer) });
  }
}

const page = `<!doctype html><script src="/synth.js"></script><script>
(${renderAll})(${JSON.stringify(chosen)}, ${JSON.stringify(LOOPED)}).then(() => "", (e) => String(e.stack ?? e)).then((error) => fetch("/done", { method: "POST", body: error }));
</script>`;

const profile = mkdtempSync(join(tmpdir(), "mcity-sounds-"));
const rendered = new Map();
let child;
try {
  await new Promise((resolve, reject) => {
    const server = createServer((req, res) => {
      const parts = [];
      req.on("data", (part) => parts.push(part));
      req.on("end", () => {
        const body = Buffer.concat(parts);
        if (req.url === "/synth.js") res.setHeader("Content-Type", "text/javascript; charset=utf-8").end(synth);
        else if (req.method === "GET") res.setHeader("Content-Type", "text/html; charset=utf-8").end(req.url === "/" ? page : "");
        else {
          res.end();
          if (req.url === "/done") finish(body.length ? new Error(body.toString()) : null);
          else rendered.set(req.url.split("/").pop(), body);
        }
      });
    });
    const timer = setTimeout(() => finish(new Error("The browser did not finish in time.")), TIMEOUT_MS);
    const finish = (error) => {
      clearTimeout(timer);
      server.close();
      server.closeAllConnections();
      if (error) reject(error);
      else resolve();
    };
    server.listen(0, "127.0.0.1", () => {
      child = spawn(browser, ["--headless=new", `--user-data-dir=${profile}`, "--no-first-run", "--disable-extensions", "--disable-sync", "--mute-audio",
        `http://127.0.0.1:${server.address().port}/`], { stdio: "ignore" });
      child.on("error", finish);
    });
  });
} finally {
  if (child?.pid && child.exitCode === null) {
    const closed = new Promise((r) => child.once("exit", r));
    child.kill();
    await closed;
  }
  rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}

// Only the entries of these sounds are replaced: written out again, the numbers in the lists would look different
// (-114.0 becomes -114).
function editList(name, key, change) {
  const path = join(assets, name);
  const text = readFileSync(path, "utf8");
  const nl = text.includes("\r\n") ? "\r\n" : "\n";
  const value = change(JSON.parse(text));
  const list = JSON.stringify(value, null, 1).replace(/\n/g, nl + (key ? " " : ""));
  writeFileSync(path, key ? text.replace(new RegExp(`"${key}": \\[[^\\]]*\\]`), () => `"${key}": ${list}`) : list);
}
const source_sha256 = createHash("sha256").update(synth).digest("hex");
const origins = {};
for (const [id, wav] of rendered) {
  const file = `${id}.wav`;
  writeFileSync(join(assets, "sounds", file), wav);
  const { variant, name } = chosen[id];
  origins[`sounds/${file}`] = { source: "audition_studio/synth.js", source_sha256,
    method: `rendered by tools/render_sounds.mjs: ${id} #${variant} ${name.replace(" ★", "")}${id === LOOPED ? ", held as a loop" : ""}` };
}
editList("manifest.json", "sounds", ({ sounds }) => [...new Set([...sounds, ...[...rendered.keys()].map((id) => `${id}.wav`)])].sort());
editList("provenance.json", null, (provenance) => ({ ...provenance, ...origins }));
console.log(`${rendered.size} sounds rendered to ${join(assets, "sounds")}`);
