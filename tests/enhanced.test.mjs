import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { AudioEvents, MUSIC, SOUND_FILES, SoundId } from "../public/js/audio/AudioEvents.js";
import { PLANE_FADE_STEP, approach, visibleShare } from "../public/js/audio/planeSound.js";
import { windowSound } from "../public/js/ui/UiSounds.js";
import {
  DAY_CLAIMED, DOUBLE_RENT, INSTANT_BUILD, LANDING_DUST, contractCancelled, drawConfetti, drawTrophy, easeOutBack, goldExchanged, landUnlocked, landing,
} from "../public/js/ui/enhancedArt.js";

const soundFile = (id) => new URL("../public/assets/sounds/" + SOUND_FILES[id], import.meta.url);
const ORIGINAL = [SoundId.Build, SoundId.Destroy, SoundId.Contract, SoundId.Level, SoundId.Income];
const ADDED = Object.values(SoundId).filter((id) => !MUSIC.has(id) && !ORIGINAL.includes(id));

function recorder() {
  const log = [];
  const clock = { now: 1000 };
  const audio = new AudioEvents({
    play: (id, loop, options) => log.push(["play", id, ...(loop ? ["loop"] : []), ...(options?.delayMs ? [options.delayMs] : [])]),
    stop: (id) => log.push(["stop", id]),
    setVolume: (id, volume) => log.push(["volume", id, volume]),
  }, () => clock.now);
  return { log, clock, audio, take: () => log.splice(0) };
}

function wav(id) {
  const data = readFileSync(soundFile(id));
  assert.equal(data.toString("latin1", 0, 4) + data.toString("latin1", 8, 12), "RIFFWAVE", id);
  const rate = data.readUInt32LE(24);
  assert.deepEqual([data.readUInt16LE(22), data.readUInt16LE(34)], [1, 16], `${id} is 16-bit mono`);
  const samples = new Int16Array(data.buffer.slice(data.byteOffset + 44, data.byteOffset + data.length));
  return { rate, samples, seconds: samples.length / rate };
}

test("every sound has a file and 21 of them are added to the original ones", () => {
  assert.equal(ADDED.length, 21);
  for (const id of Object.values(SoundId)) assert.ok(existsSync(soundFile(id)), SOUND_FILES[id]);
});

test("the added sounds are audible, short and never clipped", () => {
  for (const id of ADDED) {
    const { samples, seconds } = wav(id);
    const peak = samples.reduce((max, s) => Math.max(max, Math.abs(s)), 0);
    assert.ok(peak > 2000 && peak < 32000, `${id} peak ${peak}`);
    if (id !== SoundId.Plane) assert.ok(seconds > 0.2 && seconds < 1.5, `${id} ${seconds} s`);
  }
});

test("the sound of the plane is an even loop without a click where it repeats", () => {
  const { samples, rate, seconds } = wav(SoundId.Plane);
  assert.equal(seconds, 4);
  const part = rate / 4;
  const loudness = Array.from({ length: 16 }, (_, i) => Math.sqrt(samples.slice(i * part, (i + 1) * part).reduce((sum, s) => sum + s * s, 0) / part));
  assert.ok(Math.min(...loudness) > 0.85 * Math.max(...loudness), "it never fades");
  let largestStep = 0;
  for (let i = 1; i < samples.length; i++) largestStep = Math.max(largestStep, Math.abs(samples[i] - samples[i - 1]));
  assert.ok(Math.abs(samples[0] - samples[samples.length - 1]) <= largestStep);
});

test("one click makes one sound of the interface, the most telling one", () => {
  const { audio, clock, take } = recorder();
  audio.interface(SoundId.Click);
  audio.interface(SoundId.WindowOpened);
  audio.interface(SoundId.WindowClosed);
  assert.deepEqual(take(), [], "it waits for the end of the frame");
  audio.flush();
  audio.flush();
  assert.deepEqual(take(), [["play", SoundId.WindowOpened]]);
  clock.now += 500;
  audio.interface(SoundId.Denied);
  audio.interface(SoundId.WindowOpened);
  audio.flush();
  assert.deepEqual(take(), [["play", SoundId.Denied]]);
});

test("an action with a sound of its own is not covered by the interface", () => {
  const { audio, clock, take } = recorder();
  audio.interface(SoundId.WindowClosed);
  audio.sfx(SoundId.Income);
  audio.flush();
  assert.deepEqual(take(), [["play", SoundId.Income]]);
  // A window that opens with a sound is only noticed after the frame.
  clock.now += 16;
  audio.interface(SoundId.WindowOpened);
  audio.flush();
  assert.deepEqual(take(), []);
  clock.now += 100;
  audio.interface(SoundId.Click);
  audio.flush();
  assert.deepEqual(take(), [["play", SoundId.Click]]);
});

test("the added sounds of one action follow each other, original ones start at once", () => {
  const { audio, clock, take } = recorder();
  audio.sfx(SoundId.GoldExchanged);
  audio.sfx(SoundId.Expansion);
  audio.sfx(SoundId.Build);
  assert.deepEqual(take(), [["play", SoundId.GoldExchanged], ["play", SoundId.Expansion, 350], ["play", SoundId.Build]]);
  clock.now += 40;
  audio.sfx(SoundId.InstantBuild);
  assert.deepEqual(take(), [["play", SoundId.InstantBuild]]);
});

test("painting tiles does not pile up sounds", () => {
  const { audio, clock } = recorder();
  const heard = [];
  for (; clock.now < 2000; clock.now += 20) if (audio.sfx(SoundId.Road)) heard.push(clock.now);
  assert.deepEqual(heard, [1000, 1160, 1320, 1480, 1640, 1800, 1960]);
});

test("without the added effects only the original sounds are left", () => {
  const { audio, clock, take } = recorder();
  audio.addedEnabled = false;
  for (const id of ADDED) assert.equal(audio.sfx(id), false, id);
  audio.interface(SoundId.Click);
  audio.flush();
  audio.sustain(SoundId.Plane, 1);
  assert.deepEqual(take(), []);
  for (const id of ORIGINAL) assert.equal(audio.sfx(id), true, id);
  audio.addedEnabled = true;
  audio.sfxEnabled = false;
  clock.now += 1000;
  for (const id of [...ORIGINAL, ...ADDED]) assert.equal(audio.sfx(id), false, id);
});

test("a sustained sound starts once, follows its volume and ends with it, the setting or the city", () => {
  const { audio, take } = recorder();
  const plane = SoundId.Plane;
  audio.sustain(plane, 0);
  audio.sustain(plane, 0.5);
  audio.sustain(plane, 1);
  audio.sustain(plane, 0);
  audio.sustain(plane, 0);
  assert.deepEqual(take(), [["play", plane, "loop"], ["volume", plane, 0.5], ["volume", plane, 1], ["stop", plane]]);
  audio.sustain(plane, 1);
  audio.sfxEnabled = false;
  audio.sustain(plane, 1);
  assert.deepEqual(take().at(-1), ["stop", plane]);
  audio.sfxEnabled = true;
  audio.sustain(plane, 1);
  audio.endSustained();
  audio.endSustained();
  assert.deepEqual(take(), [["play", plane, "loop"], ["volume", plane, 1], ["stop", plane]]);
});

test("the plane is as loud as it is visible", () => {
  const view = { x: 1000, y: 500, w: 800, h: 600 };
  const plane = (x, y = 700, w = 400) => ({ x, y, w, h: 80 });
  assert.equal(visibleShare(plane(1800), view), 0);
  assert.equal(visibleShare(plane(1700), view), 0.25);
  assert.equal(visibleShare(plane(1200), view), 1);
  assert.equal(visibleShare(plane(800), view), 0.5);
  assert.equal(visibleShare(plane(600), view), 0);
  assert.equal(visibleShare(plane(1200, 1200), view), 0, "below the view");
  assert.equal(visibleShare(plane(900, 700, 2000), view), 1, "wider than the view");
  let volume = 0, steps = 0;
  for (; volume < 1; steps++) volume = approach(volume, 1, PLANE_FADE_STEP);
  assert.ok(steps >= 25 && steps <= 26, "a second at 40 ms a step");
  assert.equal(approach(0.02, 0, PLANE_FADE_STEP), 0);
});

test("windows sound when they open, close or show something new", () => {
  assert.equal(windowSound(false, true, false), SoundId.WindowOpened);
  assert.equal(windowSound(true, false, false), SoundId.WindowClosed);
  assert.equal(windowSound(true, true, true), SoundId.WindowOpened);
  assert.equal(windowSound(true, true, false), null);
  assert.equal(windowSound(false, false, true), null);
});

function fakeContext() {
  const texts = [];
  const state = { globalAlpha: 1, texts };
  return new Proxy(state, {
    get: (o, key) => (key in o ? o[key] : key === "measureText" ? (text) => ({ width: text.length * 9 })
      : key === "fillText" ? (text, x) => texts.push([text, x]) : () => undefined),
    set: (o, key, value) => { if (key === "globalAlpha") assert.ok(value >= 0 && value <= 1, `alpha ${value}`); o[key] = value; return true; },
  });
}

test("the animations draw from start to end and say what happened", () => {
  const texts = (art) => {
    const ctx = fakeContext();
    for (let p = 0; p <= 1; p += 0.05) art.draw(ctx, p);
    art.draw(ctx, 1);
    return [...new Set(ctx.texts.map(([text]) => text))];
  };
  assert.deepEqual(texts(INSTANT_BUILD), []);
  assert.deepEqual(texts(LANDING_DUST), []);
  assert.deepEqual(texts(DOUBLE_RENT), ["DOUBLE RENT!"]);
  assert.deepEqual(texts(contractCancelled(50)), ["+50% REFUND"]);
  assert.deepEqual(texts(landUnlocked(320 / 480)), ["NEW LAND UNLOCKED"]);
  assert.deepEqual(texts(goldExchanged(3, 180_000)), ["-3 GOLD", "+$180,000"]);
  assert.deepEqual(texts(DAY_CLAIMED), ["DAY CLAIMED"]);
  const ctx = fakeContext();
  for (const seconds of [0, 1, 20]) drawConfetti(ctx, 1600, 900, seconds);
  drawTrophy(ctx, 1);
  assert.deepEqual(ctx.texts.map(([text]) => text), ["SET COMPLETE!"]);
});

test("large exchanges keep the two amounts apart", () => {
  const ctx = fakeContext();
  goldExchanged(1250, 75_000_000).draw(ctx, 0.5);
  const [[paid, paidX], [received, receivedX]] = ctx.texts;
  assert.ok(receivedX - paidX >= ((paid.length + received.length) * 9) / 2 + 20);
});

test("a moved building comes down, gives a little and ends exactly where it stands", () => {
  assert.deepEqual(landing(0), { lift: 26, scale: 1 });
  assert.equal(landing(0.25).lift, 0);
  assert.ok(Math.abs(landing(0.4).scale - 1.08) < 1e-9);
  assert.deepEqual(landing(1), { lift: 0, scale: 1 });
  assert.ok(Math.abs(easeOutBack(0)) < 1e-9);
  assert.ok(easeOutBack(0.6) > 1);
  assert.equal(easeOutBack(5), 1);
});
