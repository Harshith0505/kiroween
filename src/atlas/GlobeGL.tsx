import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import type { GlobeInstance } from 'globe.gl';
import type { CountryFeature } from './gazetteer';
import type { GlobeHandle, GlobeProps } from './globeTypes';
import { circleAround, countryFill, dotDegrees, hexToRgba, PALETTE, ringDegrees } from './scene';
import type { Hotspot } from './scene';
import { clampLat } from './projection';

/** Can this browser make a WebGL context? The probe context is released straight away. */
export function hasWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    const gl = (c.getContext('webgl2') ?? c.getContext('webgl')) as WebGLRenderingContext | null;
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}

const HOME = { lat: 30, lng: 0, altitude: 2.1 };

/**
 * The WebGL globe, drawn with globe.gl (three.js) from bundled data only: no globe image, bump map, tiles or fonts
 * are loaded (globeImageUrl and bumpImageUrl stay unset). A dark sphere, country polygons from the bundled
 * Natural Earth topojson, an atmosphere glow, and hotspot points with rings scaled by the displayed amounts.
 * Disposed completely on unmount: animation stopped, layers emptied, renderer and controls disposed, the WebGL
 * context released and the canvas removed.
 */
export const GlobeGL = forwardRef<GlobeHandle, GlobeProps>(function GlobeGL(props, ref) {
  const host = useRef<HTMLDivElement>(null);
  const globe = useRef<GlobeInstance | null>(null);
  const latest = useRef(props);
  latest.current = props;
  const hidden = useRef(typeof document !== 'undefined' && document.visibilityState === 'hidden');

  useImperativeHandle(ref, () => ({
    rotateBy(dLng, dLat) {
      const g = globe.current;
      if (!g) return;
      const p = g.pointOfView();
      g.pointOfView({ lat: clampLat(p.lat + dLat), lng: p.lng + dLng }, latest.current.still ? 0 : 220);
    },
    zoomBy(f) {
      const g = globe.current;
      if (!g) return;
      const p = g.pointOfView();
      g.pointOfView({ altitude: Math.max(0.7, Math.min(4.5, p.altitude * f)) }, latest.current.still ? 0 : 220);
    },
    reset() {
      globe.current?.pointOfView(HOME, latest.current.still ? 0 : 600);
    },
    flyTo(lat, lng, ms) {
      const g = globe.current;
      if (!g) return;
      g.pointOfView({ lat, lng, altitude: Math.min(g.pointOfView().altitude, 1.45) }, ms);
    },
    center() {
      const p = globe.current?.pointOfView();
      return p ? { lat: p.lat, lng: p.lng } : { lat: HOME.lat, lng: HOME.lng };
    },
  }));

  // Create once; dispose on unmount.
  useEffect(() => {
    let disposed = false;
    let g: GlobeInstance | null = null;
    let ro: ResizeObserver | null = null;
    const el = host.current!;
    const onVisibility = () => {
      hidden.current = document.visibilityState === 'hidden';
      sync();
    };
    const sync = () => {
      if (!g) return;
      if (hidden.current || latest.current.paused) g.pauseAnimation();
      else g.resumeAnimation();
    };
    import('globe.gl')
      .then(({ default: Globe }) => {
        if (disposed) return;
        const p = latest.current;
        g = new Globe(el, { animateIn: !p.still, waitForGlobeReady: true, rendererConfig: { antialias: true, alpha: true, powerPreference: 'low-power' } });
        globe.current = g;
        const mat = g.globeMaterial() as unknown as { color?: { set(c: string): void }; emissive?: { set(c: string): void }; shininess?: number };
        mat.color?.set(PALETTE.sphere);
        mat.emissive?.set('#07040f');
        if (typeof mat.shininess === 'number') mat.shininess = 6;
        g.backgroundColor('rgba(0,0,0,0)')
          .showGraticules(false)
          .showAtmosphere(true)
          .atmosphereColor(PALETTE.atmosphere)
          .atmosphereAltitude(0.22)
          .polygonSideColor(() => 'rgba(16, 9, 32, 0.75)')
          .polygonStrokeColor(() => PALETTE.landStroke)
          .polygonCapCurvatureResolution(6)
          .pointLat((d) => (d as Hotspot).lat)
          .pointLng((d) => (d as Hotspot).lng)
          .pointResolution(16)
          .pointsMerge(false)
          .ringLat((d) => (d as Hotspot).lat)
          .ringLng((d) => (d as Hotspot).lng)
          .pathPointLat((d) => (d as { lat: number }).lat)
          .pathPointLng((d) => (d as { lng: number }).lng)
          .pathTransitionDuration(0)
          .onPointClick((d) => latest.current.onSelect((d as Hotspot).key))
          .onPolygonClick((f) => {
            const key = latest.current.countryKeyByShape.get((f as CountryFeature).properties.name);
            if (key) latest.current.onSelect(key);
          })
          .onGlobeReady(() => latest.current.onReady?.())
          .pointOfView(HOME, 0);
        const c = g.controls() as unknown as { autoRotate: boolean; autoRotateSpeed: number; enableDamping: boolean; minDistance: number; maxDistance: number; enablePan: boolean };
        c.autoRotateSpeed = 0.35;
        c.enableDamping = true;
        c.enablePan = false;
        c.minDistance = 160;
        c.maxDistance = 560;
        const size = () => {
          const r = el.getBoundingClientRect();
          if (r.width > 0 && r.height > 0) g?.width(Math.round(r.width)).height(Math.round(r.height));
        };
        size();
        if (typeof ResizeObserver !== 'undefined') {
          ro = new ResizeObserver(size);
          ro.observe(el);
        }
        document.addEventListener('visibilitychange', onVisibility);
        apply(g, latest.current);
        sync();
      })
      .catch((e) => !disposed && latest.current.onError?.(e));
    return () => {
      disposed = true;
      ro?.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      if (g) {
        const renderer = g.renderer() as unknown as { forceContextLoss?: () => void; domElement?: HTMLCanvasElement };
        const scene = g.scene();
        g._destructor();
        renderer.forceContextLoss?.();
        renderer.domElement?.remove();
        // three-render-objects publishes its scene on window.scene; do not keep a disposed scene reachable.
        const w = window as unknown as { scene?: unknown };
        if (w.scene === scene) delete w.scene;
      }
      globe.current = null;
      el.replaceChildren();
    };
  }, []);

  // Data and settings changes.
  useEffect(() => {
    if (globe.current) apply(globe.current, props);
  });
  useEffect(() => {
    const g = globe.current;
    if (!g) return;
    if (hidden.current || props.paused) g.pauseAnimation();
    else g.resumeAnimation();
  }, [props.paused]);

  return <div ref={host} className="globe-gl" />;
});

/** Push the current data and gating onto the globe. Only effects derived from the displayed amounts are drawn. */
function apply(g: GlobeInstance, p: GlobeProps) {
  const sel = p.selected;
  const c = g.controls() as unknown as { autoRotate: boolean };
  c.autoRotate = p.spin && !p.still && !p.paused;
  g.polygonsData(p.features)
    .polygonCapColor((f) => {
      const name = (f as CountryFeature).properties.name;
      return countryFill(p.countryShare.get(name) ?? 0, !!sel && p.countryKeyByShape.get(name) === sel);
    })
    .polygonAltitude((f) => (sel && p.countryKeyByShape.get((f as CountryFeature).properties.name) === sel ? 0.014 : 0.006));
  g.pointsData(p.hotspots)
    .pointColor((d) => (d as Hotspot).color)
    .pointAltitude((d) => ((d as Hotspot).key === sel ? 0.03 : 0.012) + 0.14 * (d as Hotspot).share)
    .pointRadius((d) => dotDegrees((d as Hotspot).share));
  if (p.still) {
    // Static rings: one circle per hotspot, no pulsing.
    g.ringsData([]);
    g.pathsData(p.hotspots.map((h) => Object.assign(circleAround(h.lat, h.lng, ringDegrees(h.share)), { color: hexToRgba(h.color, 0.8) })))
      .pathColor((d: object) => (d as { color: string }).color);
  } else {
    g.pathsData([]);
    g.ringsData(p.hotspots)
      .ringColor((d: object) => {
        const h = d as Hotspot;
        return (t: number) => hexToRgba(h.key === sel ? PALETTE.selected : h.color, 0.9 * (1 - t));
      })
      .ringMaxRadius((d) => ringDegrees((d as Hotspot).share))
      .ringPropagationSpeed((d) => 1.2 + 2.2 * (d as Hotspot).share)
      .ringRepeatPeriod((d) => 1700 - 700 * (d as Hotspot).share);
  }
}
