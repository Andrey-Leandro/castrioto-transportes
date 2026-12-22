let audio: AudioContext | undefined;
let clip: AudioBuffer | undefined;
let loading = false;
const playing = new Set<AudioScheduledSourceNode>();
export async function enableDriverAlerts() {
  if (!("Notification" in window) || !navigator.serviceWorker) return;
  try {
    if (localStorage.getItem("castrioto.driver.push") === "off") return;
  } catch {}
  if (Notification.permission === "default") {
    try {
      await Notification.requestPermission();
    } catch {}
  }
  window.dispatchEvent(new Event("castrioto-online"));
}
export function unlock() {
  try {
    if (!audio || audio.state === "closed") audio = new AudioContext();
    const ctx = audio;
    if (!clip && !loading) {
      loading = true;
      void fetch("/Castrioto.mp3")
        .then((r) => r.arrayBuffer())
        .then((b) => ctx.decodeAudioData(b))
        .then((v) => {
          clip = v;
        })
        .catch(() => {})
        .finally(() => {
          loading = false;
        });
    }
    if (audio.state !== "running") void audio.resume().catch(() => {});
  } catch {}
}
export function stopChime() {
  for (const tone of playing)
    try {
      tone.stop();
    } catch {}
  playing.clear();
  navigator.vibrate?.(0);
}
export function chime() {
  if (document.hidden) return;
  stopChime();
  navigator.vibrate?.([500, 130, 500, 180, 500]);
  unlock();
  const ctx = audio;
  if (!ctx) return;
  if (clip) {
    const source = ctx.createBufferSource();
    source.buffer = clip;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -5;
    limiter.knee.value = 0;
    limiter.ratio.value = 16;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.12;
    const volume = ctx.createGain();
    volume.gain.value = 1.15;
    source.connect(volume).connect(limiter).connect(ctx.destination);
    playing.add(source);
    source.onended = () => { playing.delete(source); source.disconnect(); volume.disconnect(); limiter.disconnect(); };
    source.start(0, 0, 1.84);
    return;
  }
  for (const [i, f] of [784, 988, 1318.51, 988, 784, 988, 1318.51].entries()) {
    const o = ctx.createOscillator(),
      g = ctx.createGain();
    const t = ctx.currentTime + i * 0.24 + (i >= 4 ? 0.15 : 0);
    o.type = "triangle";
    o.frequency.value = f;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.53, t + 0.018);
    g.gain.linearRampToValueAtTime(0.39, t + 0.125);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.228);
    o.connect(g);
    g.connect(ctx.destination);
    playing.add(o);
    o.onended = () => playing.delete(o);
    o.start(t);
    o.stop(t + 0.23);
  }
}
