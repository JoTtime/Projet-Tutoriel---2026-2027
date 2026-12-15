/**
 * Liquid glass (the real one, not a blur): an SVG filter that bends what is behind an element
 * near its edges, with a slight RGB split, used through `backdrop-filter: url(#id)`.
 * Works in Chromium (Chrome, Edge, the Android WebView of the app). Other browsers keep the CSS fallback.
 *
 * How: a displacement map is drawn on a canvas. In a band along the rounded edge, each pixel stores in R and G
 * an offset towards the inside, strong at the edge and zero in the middle. One feDisplacementMap pass bends
 * the page; with `dispersion`, three passes with slightly different scales (R, G, B) split the colours.
 * One pass is three times cheaper, which matters on phones: the filter is redrawn on every scroll frame.
 */

const SVG_NS = 'http://www.w3.org/2000/svg';
const made = new Map<string, string>();
let counter = 0;
/** Above this many filters, the ones no element uses any more are removed (one per size seen while resizing). */
const KEEP = 12;

/** Adds the filter to the page and forgets the ones no element refers to any more. */
function register(key: string, svg: SVGSVGElement, id: string): void {
  document.body.appendChild(svg);
  made.set(key, id);
  if (made.size <= KEEP) {
    return;
  }
  for (const [k, old] of made) {
    if (old !== id && !document.querySelector(`[style*='#${old}"'],[style*='#${old})']`)) {
      document.getElementById(old)?.closest('svg')?.remove();
      made.delete(k);
    }
  }
}

/**
 * Calls `apply` when the element changes size, at most once per frame. With `settleMs`, waits until the size
 * has stopped changing (a window being resized): the map is drawn for the final size only.
 */
export function onSizeChange(el: Element, apply: () => void, settleMs = 0): () => void {
  let frame = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let first = true;
  const run = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(apply);
  };
  const observer = new ResizeObserver(() => {
    if (first || settleMs === 0) {
      first = false;
      run();
      return;
    }
    clearTimeout(timer);
    timer = setTimeout(run, settleMs);
  });
  observer.observe(el);
  return () => {
    observer.disconnect();
    cancelAnimationFrame(frame);
    clearTimeout(timer);
  };
}

export interface GlassOptions {
  /** Width of the bending band along the edge, in px. */
  bezel?: number;
  /** Strength of the displacement, in px. */
  scale?: number;
  /** RGB split at the rim (three passes instead of one). Off by default: it costs three times more. */
  dispersion?: boolean;
}

/** Returns the id of a filter for an element of this size (created once per size and radius). */
export function glassFilter(width: number, height: number, radius: number, options: GlassOptions = {}): string | null {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const r = Math.min(Math.round(radius), Math.floor(Math.min(w, h) / 2));
  const bezel = options.bezel ?? 12;
  const scale = options.scale ?? 26;
  const dispersion = options.dispersion ?? false;
  const key = `${w}x${h}r${r}b${bezel}s${scale}d${dispersion}`;
  const known = made.get(key);
  if (known) {
    return known;
  }
  if (typeof document === 'undefined') {
    return null;
  }
  const map = displacementMap(w, h, r, bezel);
  if (!map) {
    return null;
  }
  const id = `lg-${++counter}`;
  register(key, buildFilter(id, w, h, map, scale, dispersion), id);
  return id;
}

/**
 * Same glass for a shape whose top edge is a curve (the bottom bar): `topPath` is the top edge, drawn left to right
 * in a `viewWidth` x `viewHeight` box stretched to the element (like a mask with preserveAspectRatio="none").
 * The page bends along that curve, where the glass actually starts, not along the element's box.
 */
export function curvedGlassFilter(
  width: number,
  height: number,
  topPath: string,
  viewWidth: number,
  viewHeight: number,
  options: GlassOptions = {}
): string | null {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const bezel = options.bezel ?? 14;
  const scale = options.scale ?? 30;
  const dispersion = options.dispersion ?? false;
  const key = `${w}x${h}p${topPath}b${bezel}s${scale}d${dispersion}`;
  const known = made.get(key);
  if (known) {
    return known;
  }
  if (typeof document === 'undefined') {
    return null;
  }
  const top = topEdge(topPath, w, h / viewHeight, w / viewWidth);
  const map = top && curvedMap(w, h, top, bezel);
  if (!map) {
    return null;
  }
  const id = `lg-${++counter}`;
  register(key, buildFilter(id, w, h, map, scale, dispersion), id);
  return id;
}

/** Height of the top edge for each column of pixels. */
function topEdge(path: string, w: number, sy: number, sx: number): Float32Array | null {
  const svg = document.createElementNS(SVG_NS, 'svg');
  const el = document.createElementNS(SVG_NS, 'path');
  el.setAttribute('d', path);
  svg.appendChild(el);
  svg.style.position = 'absolute';
  svg.style.width = '0';
  svg.style.height = '0';
  document.body.appendChild(svg);
  const length = el.getTotalLength?.() ?? 0;
  if (!length) {
    svg.remove();
    return null;
  }
  const y = new Float32Array(w).fill(Number.NaN);
  const steps = w * 3;
  for (let i = 0; i <= steps; i++) {
    const p = el.getPointAtLength((length * i) / steps);
    const x = Math.min(w - 1, Math.max(0, Math.round(p.x * sx)));
    const py = p.y * sy;
    y[x] = Number.isNaN(y[x]) ? py : Math.min(y[x], py);
  }
  svg.remove();
  // fill the columns the samples missed
  let last = y.find((v) => !Number.isNaN(v)) ?? 0;
  for (let x = 0; x < w; x++) {
    if (Number.isNaN(y[x])) {
      y[x] = last;
    }
    last = y[x];
  }
  return y;
}

function curvedMap(w: number, h: number, top: Float32Array, bezel: number): string | null {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return null;
  }
  const img = ctx.createImageData(w, h);
  for (let x = 0; x < w; x++) {
    const slope = (top[Math.min(w - 1, x + 2)] - top[Math.max(0, x - 2)]) / (Math.min(w - 1, x + 2) - Math.max(0, x - 2) || 1);
    const norm = Math.hypot(slope, 1);
    // outward normal of the top edge (the glass is below the curve)
    const nx = slope / norm;
    const ny = -1 / norm;
    for (let y = 0; y < h; y++) {
      const depth = (y + 0.5 - top[x]) / norm;
      let dx = 0;
      let dy = 0;
      if (depth > 0 && depth < bezel) {
        const t = 1 - depth / bezel;
        const strength = t * t;
        dx = -nx * strength;
        dy = -ny * strength;
      }
      const i = (y * w + x) * 4;
      img.data[i] = Math.round(128 + dx * 127);
      img.data[i + 1] = Math.round(128 + dy * 127);
      img.data[i + 2] = 128;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas.toDataURL();
}

function displacementMap(w: number, h: number, r: number, bezel: number): string | null {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return null;
  }
  const img = ctx.createImageData(w, h);
  const cx = w / 2;
  const cy = h / 2;
  const hx = w / 2 - r;
  const hy = h / 2 - r;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const px = x + 0.5 - cx;
      const py = y + 0.5 - cy;
      const qx = Math.abs(px) - hx;
      const qy = Math.abs(py) - hy;
      // Signed distance to the rounded rectangle (negative inside).
      const outside = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
      const sdf = outside + Math.min(Math.max(qx, qy), 0) - r;
      const depth = -sdf;
      let dx = 0;
      let dy = 0;
      if (depth > 0 && depth < bezel) {
        // Outward normal of the nearest edge.
        let nx: number;
        let ny: number;
        if (qx > 0 && qy > 0) {
          const len = Math.hypot(qx, qy) || 1;
          nx = (qx / len) * Math.sign(px);
          ny = (qy / len) * Math.sign(py);
        } else if (qx > qy) {
          nx = Math.sign(px);
          ny = 0;
        } else {
          nx = 0;
          ny = Math.sign(py);
        }
        const t = 1 - depth / bezel;
        const strength = t * t;
        // Take the colour from further inside: the background looks bent and magnified at the rim.
        dx = -nx * strength;
        dy = -ny * strength;
      }
      const i = (y * w + x) * 4;
      img.data[i] = Math.round(128 + dx * 127);
      img.data[i + 1] = Math.round(128 + dy * 127);
      img.data[i + 2] = 128;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas.toDataURL();
}

function buildFilter(id: string, w: number, h: number, href: string, scale: number, dispersion: boolean): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('width', '0');
  svg.setAttribute('height', '0');
  svg.setAttribute('aria-hidden', 'true');
  svg.style.position = 'absolute';
  const head = `
      <feImage href="${href}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" result="map" />
      <feGaussianBlur in="map" stdDeviation="0.7" result="m" />`;
  const body = dispersion
    ? `
      <feDisplacementMap in="SourceGraphic" in2="m" scale="${scale}" xChannelSelector="R" yChannelSelector="G" result="dr" />
      <feColorMatrix in="dr" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="r" />
      <feDisplacementMap in="SourceGraphic" in2="m" scale="${(scale * 0.965).toFixed(2)}" xChannelSelector="R" yChannelSelector="G" result="dg" />
      <feColorMatrix in="dg" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" result="g" />
      <feDisplacementMap in="SourceGraphic" in2="m" scale="${(scale * 0.93).toFixed(2)}" xChannelSelector="R" yChannelSelector="G" result="db" />
      <feColorMatrix in="db" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" result="b" />
      <feBlend in="r" in2="g" mode="screen" result="rg" />
      <feBlend in="rg" in2="b" mode="screen" />`
    : `
      <feDisplacementMap in="SourceGraphic" in2="m" scale="${scale}" xChannelSelector="R" yChannelSelector="G" />`;
  svg.innerHTML = `
    <filter id="${id}" x="0" y="0" width="${w}" height="${h}" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">${head}${body}
    </filter>`;
  return svg;
}
