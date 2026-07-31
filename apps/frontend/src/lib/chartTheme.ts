// shared styling helpers for the Chart.js-based analytics charts —
// canvas rendering can't reach CSS custom properties via Tailwind classes,
// so colors have to be read out as real values instead of hardcoded a
// second time in JS. Dark mode is scaffolded in style.css but never
// applied anywhere in the app, so a plain read (no watcher) is sufficient.

export function getCssVar(name: string): string {
  return getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .trim();
}

function hexToChannels(hex: string): [number, number, number] {
  let h = hex.replace("#", "");
  if (h.length === 3) {
    h = h
      .split("")
      .map((c) => c + c)
      .join("");
  }
  const num = parseInt(h, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export function hexToRgba(hex: string, alpha: number): string {
  const [r, g, b] = hexToChannels(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

// per-channel linear interpolation between two hex colors — a simple sRGB
// lerp is enough for a 5-step UI severity ramp, no need for perceptual
// (OKLab) interpolation here.
export function lerpColor(from: string, to: string, t: number): string {
  const clamped = Math.max(0, Math.min(1, t));
  const [r1, g1, b1] = hexToChannels(from);
  const [r2, g2, b2] = hexToChannels(to);
  const r = Math.round(r1 + (r2 - r1) * clamped);
  const g = Math.round(g1 + (g2 - g1) * clamped);
  const b = Math.round(b1 + (b2 - b1) * clamped);
  return `rgb(${r}, ${g}, ${b})`;
}

export function getAxisOptions() {
  return {
    ticks: { color: getCssVar("--muted-foreground") },
    grid: { color: getCssVar("--border") },
  };
}

export function getTooltipOptions() {
  return {
    backgroundColor: getCssVar("--popover"),
    titleColor: getCssVar("--foreground"),
    bodyColor: getCssVar("--foreground"),
    borderColor: getCssVar("--border"),
    borderWidth: 1,
  };
}
