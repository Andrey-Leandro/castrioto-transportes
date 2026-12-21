let audio: AudioContext | undefined;
export function unlock() {
  try {
    audio ??= new AudioContext();
    void audio.resume().catch(() => {});
  } catch {}
}
export function chime() {
  if (document.hidden) return;
  try {
    navigator.vibrate?.([420, 140, 420, 140, 420]);
  } catch {}
  const c = audio;
  if (!c) return;
  if (c.state === "suspended") void c.resume().catch(() => {});
  for (const [i, f] of [740, 988, 740].entries()) {
    const o = c.createOscillator(),
      g = c.createGain(),
      start = c.currentTime + i * 0.25;
    o.frequency.value = f;
    g.gain.setValueAtTime(0.001, start);
    g.gain.linearRampToValueAtTime(0.16, start + 0.025);
    g.gain.exponentialRampToValueAtTime(0.001, start + 0.22);
    o.connect(g);
    g.connect(c.destination);
    o.start(start);
    o.stop(start + 0.23);
  }
}
