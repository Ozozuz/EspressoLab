export const esc = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const paths = {
  brew: '<path d="M4 8h13v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z"/><path d="M17 10h1a3 3 0 0 1 0 6h-1M3 21h16M8 3v2m4-2v2"/>',
  history:
    '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5m4-1v5l3 2"/>',
  coffee:
    '<path d="M19 5C14 0 6 5 5 11s2 9 6 8 12-9 8-14Z"/><path d="M7 17c7-1 3-8 10-11"/>',
  tools:
    '<path d="M4 3v7m0 4v7m8-18v12m0 4v2m8-18v3m0 4v11"/><circle cx="4" cy="12" r="2"/><circle cx="12" cy="17" r="2"/><circle cx="20" cy="8" r="2"/>',
  settings:
    '<circle cx="12" cy="12" r="3"/><path d="M19 13.5v-3l-2-.6-.8-1.8 1-1.8-2.1-2.1-1.8 1-1.8-.8-.6-2h-3l-.6 2-1.8.8-1.8-1-2.1 2.1 1 1.8-.8 1.8-2 .6v3l2 .6.8 1.8-1 1.8 2.1 2.1 1.8-1 1.8.8.6 2h3l.6-2 1.8-.8 1.8 1 2.1-2.1-1-1.8.8-1.8z" transform="translate(1 1) scale(.92)"/>',
  chevron: '<path d="m9 18 6-6-6-6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  grinder: '<path d="M8 3h8l-1 5H9zM8 8h8l1 12H7zM10 15h4M10 3V1h4"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  scale:
    '<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M8 15h8M12 8v3"/>',
  cup: '<path d="M4 8h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM17 9h1a3 3 0 0 1 0 6h-1M3 21h16"/>',
  sour: '<path d="M2 12a10 10 0 0 0 20 0zM5 12a7 7 0 0 0 14 0M12 12v7m0-7 5 5m-5-5-5 5M6 4l2 4m5-5-1 4m6-2-2 3"/>',
  bitter:
    '<path d="m3 14 6-12 12 6-6 12zM6 8l12 6M15 5 9 17M3 14v3l12 6 6-12V8"/>',
  balanced: '<circle cx="8" cy="12" r="6.5"/><circle cx="16" cy="12" r="6.5"/>',
  watery:
    '<path d="M2 9q2-3 5 0t5 0 5 0 5 0M2 14q2-3 5 0t5 0 5 0 5 0M2 19q2-3 5 0t5 0 5 0 5 0"/>',
  astringent:
    '<path d="m12 2 2 6 6-4-4 6 6 2-6 2 4 6-6-4-2 6-2-6-6 4 4-6-6-2 6-2-4-6 6 4Z"/>',
  perfect:
    '<path d="M12 21C9 19 2 14 2 8a5.5 5.5 0 0 1 10-3 5.5 5.5 0 0 1 10 3c0 6-7 11-10 13z"/>',
  note: '<path d="M5 4h14v16H5zM8 8h8M8 12h8M8 16h5"/>',
  arrow: '<path d="M5 12h14m-5-5 5 5-5 5"/>',
  star: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9z"/>',
};
export const icon = (name) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.coffee}</svg>`;
