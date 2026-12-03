import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import type { CountryFeature } from './gazetteer';
import type { GlobeHandle, GlobeProps } from './globeTypes';
import { clampLat, invert, project, projectClamped, wrapLng } from './projection';
import type { View } from './projection';
import { circleAround, countryFill, dotDegrees, hexToRgba, PALETTE, ringDegrees } from './scene';

const HOME: View & { zoom: number } = { lng0: 0, lat0: 30, zoom: 1 };

/** Point-in-ring test on lng/lat (even-odd), for clicking a country on the Lite map. */
function inRing(lng: number, lat: number, ring: number[][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
const polygonsOf = (f: CountryFeature): number[][][][] => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates as number[][][]] : f.geometry.type === 'MultiPolygon' ? (f.geometry.coordinates as number[][][][]) : []);

/**
 * The Lite map: a canvas 2D orthographic globe with its own projection, used when WebGL is unavailable or the
 * user picks Lite map. Drag to rotate, wheel or the zoom buttons to zoom, click a hotspot or a country. It draws
 * only when something changes, plus a slow loop for idle rotation and ring pulses when motion is allowed. Every
 * listener and the loop stop on unmount, when paused, and while the tab is hidden.
 */
export const LiteGlobe = forwardRef<GlobeHandle, GlobeProps>(function LiteGlobe(props, ref) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef({ ...HOME });
  const latest = useRef(props);
  latest.current = props;
  const redraw = useRef<() => void>(() => undefined);
  const tween = useRef<{ from: View; to: View; t0: number; ms: number } | null>(null);

  useImperativeHandle(ref, () => ({
    rotateBy(dLng, dLat) {
      view.current.lng0 = wrapLng(view.current.lng0 + dLng);
      view.current.lat0 = clampLat(view.current.lat0 + dLat);
      redraw.current();
    },
    zoomBy(f) {
      view.current.zoom = Math.max(0.6, Math.min(3.2, view.current.zoom / f));
      redraw.current();
    },
    reset() {
      Object.assign(view.current, HOME);
      redraw.current();
    },
    flyTo(lat, lng, ms) {
      const to = { lng0: lng, lat0: clampLat(lat) };
      if (ms <= 0) {
        Object.assign(view.current, to);
        tween.current = null;
      } else tween.current = { from: { lng0: view.current.lng0, lat0: view.current.lat0 }, to, t0: performance.now(), ms };
      redraw.current();
    },
    center: () => ({ lat: view.current.lat0, lng: view.current.lng0 }),
  }));

  useEffect(() => {
    const cv = canvas.current!;
    const ctx = cv.getContext('2d');
    let raf = 0;
    let last = 0;
    let lastDraw = 0;
    let hidden = document.visibilityState === 'hidden';
    let dragging: { x: number; y: number; moved: boolean } | null = null;
    const geom = () => {
      const r = cv.getBoundingClientRect();
      const R = (Math.min(r.width, r.height) / 2) * 0.86 * view.current.zoom;
      return { w: r.width, h: r.height, R, cx: r.width / 2, cy: r.height / 2 };
    };
    const animating = () => {
      const p = latest.current;
      return !p.paused && !hidden && (!!tween.current || (!p.still && (p.spin || p.hotspots.length > 0)));
    };
    const draw = (now: number) => {
      if (!ctx) return;
      const p = latest.current;
      const { w, h, R, cx, cy } = geom();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
        cv.width = Math.round(w * dpr);
        cv.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const v = view.current;
      const sx = (x: number) => cx + x * R;
      const sy = (y: number) => cy - y * R;
      // Atmosphere glow and the dark sphere.
      const glow = ctx.createRadialGradient(cx, cy, R * 0.95, cx, cy, R * 1.22);
      glow.addColorStop(0, hexToRgba(PALETTE.atmosphere, 0.45));
      glow.addColorStop(1, hexToRgba(PALETTE.atmosphere, 0));
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, R * 1.22, 0, Math.PI * 2);
      ctx.fill();
      const sea = ctx.createRadialGradient(cx - R * 0.35, cy - R * 0.4, R * 0.1, cx, cy, R);
      sea.addColorStop(0, '#24163f');
      sea.addColorStop(1, PALETTE.midnight);
      ctx.fillStyle = sea;
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.fill();
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.clip();
      // Countries. Far-side vertices are pushed to the rim so shapes hug the horizon.
      ctx.lineWidth = 0.6;
      ctx.strokeStyle = PALETTE.landStroke;
      for (const f of p.features) {
        const name = f.properties.name;
        const selected = !!p.selected && p.countryKeyByShape.get(name) === p.selected;
        let any = false;
        ctx.beginPath();
        for (const poly of polygonsOf(f)) {
          for (const ring of poly) {
            let vis = false;
            ring.forEach(([lng, lat], i) => {
              const q = projectClamped(lng, lat, v);
              if (project(lng, lat, v).visible) vis = true;
              if (i === 0) ctx.moveTo(sx(q.x), sy(q.y));
              else ctx.lineTo(sx(q.x), sy(q.y));
            });
            ctx.closePath();
            any ||= vis;
          }
        }
        if (!any) continue;
        ctx.fillStyle = countryFill(p.countryShare.get(name) ?? 0, selected);
        ctx.fill('evenodd');
        ctx.stroke();
      }
      // Hotspots: rings (pulsing unless still) and dots, sized and coloured by the displayed amounts.
      const t = now / 1000;
      for (const hs of p.hotspots) {
        const c = project(hs.lng, hs.lat, v);
        if (!c.visible) continue;
        const sel = hs.key === p.selected;
        const color = hs.color;
        const phases = p.still ? [1] : [((t * (0.35 + 0.5 * hs.share)) % 1), ((t * (0.35 + 0.5 * hs.share) + 0.5) % 1)];
        for (const ph of phases) {
          ctx.beginPath();
          circleAround(hs.lat, hs.lng, (ringDegrees(hs.share) * ph) || 0.01, 36).forEach((pt, i) => {
            const q = project(pt.lng, pt.lat, v);
            if (i === 0) ctx.moveTo(sx(q.x), sy(q.y));
            else ctx.lineTo(sx(q.x), sy(q.y));
          });
          ctx.strokeStyle = hexToRgba(sel ? PALETTE.selected : color, p.still ? 0.75 : 0.9 * (1 - ph));
          ctx.lineWidth = sel ? 2.2 : 1.5;
          ctx.stroke();
        }
        const dot = Math.max(3, ((dotDegrees(hs.share) * Math.PI) / 180) * R * 1.4);
        const g = ctx.createRadialGradient(sx(c.x), sy(c.y), 0, sx(c.x), sy(c.y), dot * 2.4);
        g.addColorStop(0, hexToRgba(color, 0.95));
        g.addColorStop(0.4, hexToRgba(color, 0.55));
        g.addColorStop(1, hexToRgba(color, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(sx(c.x), sy(c.y), dot * 2.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(sx(c.x), sy(c.y), dot * 0.7, 0, Math.PI * 2);
        ctx.fill();
        if (sel) {
          ctx.strokeStyle = PALETTE.selected;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(sx(c.x), sy(c.y), dot * 1.25, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      ctx.restore();
      // Rim light.
      ctx.strokeStyle = hexToRgba(PALETTE.atmosphere, 0.55);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.stroke();
    };
    const step = (now: number) => {
      raf = 0;
      const dt = last ? Math.min(100, now - last) : 16;
      last = now;
      const p = latest.current;
      const tw = tween.current;
      if (tw) {
        const k = Math.min(1, (now - tw.t0) / tw.ms);
        const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
        let dl = tw.to.lng0 - tw.from.lng0;
        if (dl > 180) dl -= 360;
        if (dl < -180) dl += 360;
        view.current.lng0 = wrapLng(tw.from.lng0 + dl * e);
        view.current.lat0 = tw.from.lat0 + (tw.to.lat0 - tw.from.lat0) * e;
        if (k >= 1) tween.current = null;
      } else if (p.spin && !p.still && !dragging) view.current.lng0 = wrapLng(view.current.lng0 + dt * 0.004);
      // About 30 frames a second is plenty for slow rings and rotation.
      if (now - lastDraw >= 32 || tw) {
        lastDraw = now;
        draw(now);
      }
      if (animating()) raf = requestAnimationFrame(step);
    };
    const kick = () => {
      if (!raf && !hidden) raf = requestAnimationFrame(step);
    };
    redraw.current = () => {
      if (animating()) kick();
      else draw(performance.now());
    };
    const local = (e: PointerEvent | WheelEvent | MouseEvent) => {
      const r = cv.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const onDown = (e: PointerEvent) => {
      dragging = { ...local(e), moved: false };
      cv.setPointerCapture?.(e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      const q = local(e);
      const { R } = geom();
      const dx = q.x - dragging.x;
      const dy = q.y - dragging.y;
      if (Math.abs(dx) + Math.abs(dy) > 3) dragging.moved = true;
      view.current.lng0 = wrapLng(view.current.lng0 - (dx / R) * 57.3);
      view.current.lat0 = clampLat(view.current.lat0 + (dy / R) * 57.3);
      dragging.x = q.x;
      dragging.y = q.y;
      tween.current = null;
      redraw.current();
    };
    const onUp = (e: PointerEvent) => {
      const d = dragging;
      dragging = null;
      cv.releasePointerCapture?.(e.pointerId);
      if (!d || d.moved) return;
      // A click: the nearest visible hotspot within 16 px, else the country under the pointer.
      const p = latest.current;
      const q = local(e);
      const { R, cx, cy } = geom();
      let best: { key: string; d: number } | null = null;
      for (const hs of p.hotspots) {
        const c = project(hs.lng, hs.lat, view.current);
        if (!c.visible) continue;
        const dist = Math.hypot(cx + c.x * R - q.x, cy - c.y * R - q.y);
        if (dist <= 16 && (!best || dist < best.d)) best = { key: hs.key, d: dist };
      }
      if (best) return p.onSelect(best.key);
      const ll = invert((q.x - cx) / R, (cy - q.y) / R, view.current);
      if (!ll) return;
      for (const f of p.features) {
        if (!polygonsOf(f).some((poly) => inRing(ll[0], ll[1], poly[0]))) continue;
        const key = p.countryKeyByShape.get(f.properties.name);
        if (key) p.onSelect(key);
        return;
      }
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      view.current.zoom = Math.max(0.6, Math.min(3.2, view.current.zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1)));
      redraw.current();
    };
    const onVisibility = () => {
      hidden = document.visibilityState === 'hidden';
      if (hidden && raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      } else redraw.current();
    };
    cv.addEventListener('pointerdown', onDown);
    cv.addEventListener('pointermove', onMove);
    cv.addEventListener('pointerup', onUp);
    cv.addEventListener('pointercancel', onUp);
    cv.addEventListener('wheel', onWheel, { passive: false });
    document.addEventListener('visibilitychange', onVisibility);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => redraw.current()) : null;
    ro?.observe(cv);
    redraw.current();
    latest.current.onReady?.();
    return () => {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      redraw.current = () => undefined;
      ro?.disconnect();
      cv.removeEventListener('pointerdown', onDown);
      cv.removeEventListener('pointermove', onMove);
      cv.removeEventListener('pointerup', onUp);
      cv.removeEventListener('pointercancel', onUp);
      cv.removeEventListener('wheel', onWheel);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  // Redraw on any data or gating change; start or stop the loop accordingly.
  useEffect(() => {
    redraw.current();
  });

  return <canvas ref={canvas} className="globe-lite" aria-hidden />;
});
