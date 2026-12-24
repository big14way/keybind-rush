/** Sound effects made in code: no audio files, so the game works offline and loads at once. */
export interface Sound {
  hit(streak: number): void;
  wrong(): void;
  hint(): void;
  tick(): void;
  over(): void;
  muted: boolean;
}

export function createSound(): Sound {
  let context: AudioContext | null = null;

  function tone(frequency: number, duration: number, type: OscillatorType, volume: number, delay = 0): void {
    if (api.muted) return;
    try {
      context ??= new AudioContext();
      if (context.state === 'suspended') void context.resume();
      const start = context.currentTime + delay;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(frequency, start);
      gain.gain.setValueAtTime(volume, start);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      oscillator.connect(gain).connect(context.destination);
      oscillator.start(start);
      oscillator.stop(start + duration + 0.02);
    } catch {
      // No audio device, or the browser refused: the game is fully playable without sound.
    }
  }

  const api: Sound = {
    muted: false,
    hit(streak) {
      const step = Math.min(streak, 10);
      tone(520 * 2 ** (step / 12), 0.09, 'triangle', 0.18);
      tone(780 * 2 ** (step / 12), 0.12, 'triangle', 0.12, 0.05);
    },
    wrong() {
      tone(150, 0.22, 'sawtooth', 0.14);
    },
    hint() {
      tone(330, 0.08, 'sine', 0.08);
    },
    tick() {
      tone(880, 0.05, 'square', 0.05);
    },
    over() {
      tone(392, 0.16, 'triangle', 0.16);
      tone(523, 0.16, 'triangle', 0.16, 0.14);
      tone(659, 0.3, 'triangle', 0.16, 0.28);
    },
  };
  return api;
}
