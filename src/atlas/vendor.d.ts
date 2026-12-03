// Minimal declarations for the bundled map data and the one topojson-client function the Atlas uses.
declare module 'topojson-client' {
  export function feature(topology: unknown, object: unknown): unknown;
}
declare module 'world-atlas/countries-110m.json' {
  const topology: unknown;
  export default topology;
}
declare module '*/places.json' {
  const places: unknown;
  export default places;
}
