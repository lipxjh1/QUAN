// "Cạch!" — a short chime via WebAudio (no asset file needed), plus device vibrate.
let ctx: AudioContext | null = null;

export function chaChing(): void {
  try {
    ctx = ctx ?? new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    const now = ctx.currentTime;
    // Two quick rising notes = a friendly "cash register" cue.
    const notes = [
      { f: 880, t: 0.0 },
      { f: 1320, t: 0.09 },
    ];
    for (const n of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(n.f, now + n.t);
      gain.gain.setValueAtTime(0.0001, now + n.t);
      gain.gain.exponentialRampToValueAtTime(0.25, now + n.t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + n.t + 0.22);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + n.t);
      osc.stop(now + n.t + 0.25);
    }
  } catch {
    /* audio not available — ignore */
  }
  try {
    navigator.vibrate?.(120);
  } catch {
    /* no vibrate — ignore */
  }
}
