export function dist(a, b) {
  return (
    Math.hypot((a[0] - b[0]) * Math.cos((a[1] * Math.PI) / 180), a[1] - b[1]) *
    111195
  );
}
export function progress(p, r) {
  let delta = Infinity,
    index = 0,
    fraction = 0,
    remaining = 0,
    along = 0;
  for (let i = 1; i < r.path.length; i++) {
    const a = r.path[i - 1],
      b = r.path[i],
      dx = b[0] - a[0],
      dy = b[1] - a[1],
      t = Math.min(
        1,
        Math.max(
          0,
          ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1),
        ),
      );
    const d = dist(p, [a[0] + t * dx, a[1] + t * dy]);
    if (d < delta) {
      delta = d;
      index = i - 1;
      fraction = t;
    }
  }
  const next =
    r.steps?.find((s) => s.way_points?.[0] > index) || r.steps?.at(-1);
  for (let i = index + 1; i < r.path.length; i++) {
    const d =
      dist(r.path[i - 1], r.path[i]) * (i === index + 1 ? 1 - fraction : 1);
    remaining += d;
    if (next && i <= next.way_points?.[0]) along += d;
  }
  return {
    delta,
    remaining,
    along,
    next,
    seconds: Math.ceil(
      r.min * 60 * Math.min(1, remaining / (r.km * 1000 || 1)),
    ),
  };
}
export function offRoute(delta, accuracy) {
  return accuracy <= 65 && delta > Math.max(40, accuracy * 1.6);
}
