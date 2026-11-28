"use client";

/**
 * Call tones generated with Web Audio (no sound files to ship).
 * - "incoming": a chime that repeats while someone is calling me
 * - "outgoing": the classic ringback while my call rings on their side
 */
export type RingKind = "incoming" | "outgoing";

type Tone = { freqs: number[]; at: number; dur: number };
type Pattern = { period: number; gain: number; tones: Tone[] };

const PATTERNS: Record<RingKind, Pattern> = {
  incoming: {
    period: 2.4,
    gain: 0.18,
    tones: [
      { freqs: [659.25], at: 0, dur: 0.14 },
      { freqs: [880], at: 0.16, dur: 0.14 },
      { freqs: [1046.5], at: 0.32, dur: 0.3 },
      { freqs: [659.25], at: 0.8, dur: 0.14 },
      { freqs: [880], at: 0.96, dur: 0.14 },
      { freqs: [1046.5], at: 1.12, dur: 0.3 },
    ],
  },
  outgoing: {
    period: 4,
    gain: 0.06,
    tones: [{ freqs: [440, 480], at: 0, dur: 1.6 }],
  },
};

let ctx: AudioContext | null = null;

function audio() {
  if (typeof window === "undefined") return null;
  const AC =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AC) return null;
  ctx ??= new AC();
  if (ctx.state === "suspended") ctx.resume().catch(() => {});
  return ctx;
}

// Browsers only allow sound once the user has interacted with the page.
// Unlock audio on the first tap/key so a later incoming call can ring.
if (typeof window !== "undefined") {
  const unlock = () => {
    audio();
    window.removeEventListener("pointerdown", unlock);
    window.removeEventListener("keydown", unlock);
  };
  window.addEventListener("pointerdown", unlock);
  window.addEventListener("keydown", unlock);
}

/** Starts ringing; returns a function that stops it */
export function startRing(kind: RingKind): () => void {
  const c = audio();
  const p = PATTERNS[kind];
  const vibrate = kind === "incoming" && "vibrate" in navigator;
  if (vibrate) navigator.vibrate([400, 200, 400]);
  const buzz = vibrate
    ? setInterval(() => navigator.vibrate([400, 200, 400]), p.period * 1000)
    : undefined;
  if (!c) return () => {
    clearInterval(buzz);
    if (vibrate) navigator.vibrate(0);
  };

  const playing = new Set<OscillatorNode>();
  const playOnce = (start: number) => {
    for (const t of p.tones) {
      const at = start + t.at;
      const gain = c.createGain();
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(p.gain, at + 0.02);
      gain.gain.setValueAtTime(p.gain, at + t.dur - 0.04);
      gain.gain.linearRampToValueAtTime(0, at + t.dur);
      gain.connect(c.destination);
      for (const f of t.freqs) {
        const osc = c.createOscillator();
        osc.type = "sine";
        osc.frequency.value = f;
        osc.connect(gain);
        osc.start(at);
        osc.stop(at + t.dur + 0.01);
        playing.add(osc);
        osc.onended = () => playing.delete(osc);
      }
    }
  };

  // Schedule a couple of seconds ahead (timers slow down in background tabs)
  let next = c.currentTime + 0.05;
  const schedule = () => {
    while (next < c.currentTime + 2.5) {
      playOnce(next);
      next += p.period;
    }
  };
  schedule();
  const timer = setInterval(schedule, 500);

  return () => {
    clearInterval(timer);
    clearInterval(buzz);
    if (vibrate) navigator.vibrate(0);
    playing.forEach((o) => {
      try {
        o.stop();
      } catch {}
    });
    playing.clear();
  };
}
