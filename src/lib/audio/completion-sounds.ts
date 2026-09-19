/**
 * Countdown completion sounds — generated via the Web Audio API, not audio
 * assets. No files to license, no bundle-size cost, and no third-party
 * fetch at runtime. Deliberately separate from src/lib/timing/: this is
 * browser audio-synthesis concern, not countdown domain logic, and
 * countdown.ts has (and must keep) no dependency on it.
 *
 * Each preset is short (well under 2.5s), plays once, and is not a
 * continuous siren — a handful of discrete tones/beeps with a decay
 * envelope, not a rising/falling sweep.
 */

export type CompletionSoundId = "alarm" | "bell" | "chime" | "digital" | "gentle" | "none";

export const DEFAULT_COMPLETION_SOUND: CompletionSoundId = "alarm";

export const COMPLETION_SOUNDS: ReadonlyArray<{ id: CompletionSoundId; label: string }> = [
  { id: "alarm", label: "Alarm" },
  { id: "bell", label: "Bell" },
  { id: "chime", label: "Chime" },
  { id: "digital", label: "Digital" },
  { id: "gentle", label: "Gentle" },
  { id: "none", label: "Sound off" },
];

type ToneSpec = {
  frequency: number;
  type?: OscillatorType;
  /** Seconds from "now" this tone begins — lets a preset schedule several tones in sequence. */
  startOffset: number;
  /** Seconds this tone lasts. */
  duration: number;
  peakGain: number;
  /** Seconds to ramp up to peakGain — a fast but non-zero attack avoids an audible click. */
  attack?: number;
};

function scheduleTone(context: AudioContext, spec: ToneSpec): void {
  const { frequency, type = "sine", startOffset, duration, peakGain, attack = 0.008 } = spec;
  const start = context.currentTime + startOffset;

  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = type;
  oscillator.frequency.value = frequency;

  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(peakGain, start + attack);
  // Exponential ramps can't target exactly 0 — a tiny epsilon reads as silence.
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.start(start);
  oscillator.stop(start + duration + 0.02);
}

// A clear, professional attention pattern — two pairs of short beeps, not a
// continuous emergency-siren sweep. This is the default.
function playAlarm(context: AudioContext): void {
  [
    { startOffset: 0, frequency: 880 },
    { startOffset: 0.16, frequency: 880 },
    { startOffset: 0.46, frequency: 659.25 },
    { startOffset: 0.62, frequency: 659.25 },
  ].forEach((beep) =>
    scheduleTone(context, { ...beep, type: "triangle", duration: 0.13, peakGain: 0.22, attack: 0.005 }),
  );
}

// A struck-bell character: a fundamental plus a quieter, shorter higher
// partial, both decaying — not a repeating tone.
function playBell(context: AudioContext): void {
  scheduleTone(context, { frequency: 660, type: "sine", startOffset: 0, duration: 1.1, peakGain: 0.26 });
  scheduleTone(context, { frequency: 660 * 2.4, type: "sine", startOffset: 0, duration: 0.9, peakGain: 0.08 });
}

// A gentle two-note ascending chime.
function playChime(context: AudioContext): void {
  scheduleTone(context, { frequency: 880, type: "sine", startOffset: 0, duration: 0.2, peakGain: 0.18, attack: 0.02 });
  scheduleTone(context, {
    frequency: 1108.73,
    type: "sine",
    startOffset: 0.18,
    duration: 0.2,
    peakGain: 0.18,
    attack: 0.02,
  });
}

// A crisp, higher-pitched double-beep — deliberately the most "digital
// watch alarm"-like option, kept short so the square wave's harsher
// harmonic content doesn't overstay.
function playDigital(context: AudioContext): void {
  scheduleTone(context, { frequency: 1200, type: "square", startOffset: 0, duration: 0.08, peakGain: 0.13, attack: 0.003 });
  scheduleTone(context, { frequency: 1200, type: "square", startOffset: 0.14, duration: 0.08, peakGain: 0.13, attack: 0.003 });
}

// A single soft, low-volume sine tone with a slow attack — the quietest,
// calmest option.
function playGentle(context: AudioContext): void {
  scheduleTone(context, { frequency: 587.33, type: "sine", startOffset: 0, duration: 1.3, peakGain: 0.12, attack: 0.08 });
}

export function playCompletionSound(context: AudioContext, id: CompletionSoundId): void {
  switch (id) {
    case "alarm":
      playAlarm(context);
      return;
    case "bell":
      playBell(context);
      return;
    case "chime":
      playChime(context);
      return;
    case "digital":
      playDigital(context);
      return;
    case "gentle":
      playGentle(context);
      return;
    case "none":
      return;
  }
}

const VALID_SOUND_IDS = new Set<string>(COMPLETION_SOUNDS.map((sound) => sound.id));

/**
 * Migrates the original boolean-ish "on"/"off" completion-sound preference
 * (the only option before this multi-sound picker existed) to the new
 * format, so existing users don't lose their preference or end up with an
 * invalid stored value. "on" maps to the new default sound (a fuller alarm)
 * rather than the old single tiny beep it used to mean — that beep is now
 * the "chime" option, still available, just no longer nameless/default.
 */
export function resolveStoredSoundPreference(raw: string | null): CompletionSoundId {
  if (raw === "on") return DEFAULT_COMPLETION_SOUND;
  if (raw === "off") return "none";
  if (raw !== null && VALID_SOUND_IDS.has(raw)) return raw as CompletionSoundId;
  return DEFAULT_COMPLETION_SOUND;
}
