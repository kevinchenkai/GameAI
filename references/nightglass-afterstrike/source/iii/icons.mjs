const icons = {
  scene: '<path d="M2 17 9 6l6.5 10M11.5 11 15 6l7 11H2M6.6 10l2.4 2 2-1.8"/>',
  cube: '<path d="m12 2 9 5v10l-9 5-9-5V7l9-5ZM3 7l9 5 9-5m-9 5v10"/>',
  reset: '<path d="M4 11a8 8 0 1 1 2 6M3.7 5.5V11h5.6"/><circle cx="12" cy="12" r="2.25"/>',
  full: '<path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/>',
  shrink: '<path d="M9 4v5H4m16 0h-5V4M4 15h5v5m6 0v-5h5"/>',
  hide: '<path d="M3 3 21 21M9.7 5.9a10.6 10.6 0 0 1 2.3-.3c6.4 0 10 6.4 10 6.4a17.7 17.7 0 0 1-2.3 3m-3.1 2.4a10.6 10.6 0 0 1-4.6 1C5.6 18.4 2 12 2 12a17.1 17.1 0 0 1 4.1-4.5m3.8 2.4a3 3 0 0 0 4.2 4.2"/>',
  show: '<path d="M2 12s3.6-6.4 10-6.4S22 12 22 12s-3.6 6.4-10 6.4S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  reel: '<path d="M3 5h17M3 10h10M3 15h7M3 20h6"/><path fill="currentColor" stroke="none" d="m14 12 8 4.5-8 4.5Z"/>',
  prev: '<path fill="currentColor" stroke="none" d="M4.7 4.8h2v14.4h-2Zm14.4.71v13c0 .73-.64 1.09-1.25.67L8.2 12.73c-.62-.44-.62-1.02 0-1.46l9.65-6.44c.61-.41 1.25-.07 1.25.68Z"/>',
  next: '<path fill="currentColor" stroke="none" d="M17.3 4.8h2v14.4h-2ZM4.9 5.51v13c0 .73.64 1.09 1.25.67l9.65-6.45c.62-.44.62-1.02 0-1.46L6.15 4.83c-.61-.41-1.25-.07-1.25.68Z"/>',
  play: '<path fill="currentColor" stroke="none" d="M6.4 4.38c0-1.24.95-1.66 1.93-1.03l12.03 7.65c.92.6.92 1.42 0 2.01L8.33 20.65c-.98.62-1.93.21-1.93-1.03Z"/>',
  pause: '<path fill="currentColor" stroke="none" d="M5.5 4.5h4.4v15H5.5Zm8.6 0h4.4v15h-4.4Z"/>',
  loop: '<path d="m15 2 3.5 3.5L15 9M4 12V9.5a4 4 0 0 1 4-4h10.5m-9.5 16L5.5 18 9 14.5m11-3V14a4 4 0 0 1-4 4H5.5"/>',
  sound: '<path d="M3 9h4l5-4v14l-5-4H3zm13-1a5.6 5.6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
  muted: '<path d="M3 9h4l5-4v14l-5-4H3zm13 .5 5 5m0-5-5 5"/>',
  settings:
    '<path d="M3 6h3m5 0h10M3 12h10m5 0h3M3 18h3m5 0h10"/><circle cx="8.5" cy="6" r="2.15"/><circle cx="15.5" cy="12" r="2.15"/><circle cx="8.5" cy="18" r="2.15"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>'
}
export function mark(el, id) {
  el.innerHTML =
    `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.63" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">` +
    icons[id] +
    '</svg>'
}
