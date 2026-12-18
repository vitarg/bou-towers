const art={
 book:'<path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14M6 9l2 .3M6 13l2 .3M16 9.3l2-.3M16 13.3l2-.3"/>',
 search:'<circle cx="10.5" cy="10.5" r="6.8"/><path d="m16 16 5 5"/>',
 tower:'<path d="M4 21h16M6 21l2-11-2-2V3h3v3h6V3h3v5l-2 2 2 11M8 10h8m-4 4v2"/>',
 compass:'<circle cx="12" cy="12" r="9.5"/><path d="m16 8-2.5 5.5L8 16l2.5-5.5z"/>',
 tools:'<path d="M4 20 3 17l9-9a5.5 5.5 0 0 1 7-6l-4 4 3 3 4-4a5.5 5.5 0 0 1-6 7l-9 9z"/>',
 crest:`<path fill="#183e3c" stroke="#cda661" d="M4 3h40v29L24 45 4 32z"/><path stroke="#b48b4b" stroke-width=".7" d="M7 6h34v24L24 41 7 30z"/>
 <path fill="#edc780" stroke="none" fill-rule="evenodd" d="M15 33h18l-2.8-17H17.8z M21.6 33v-5q2.4-4.6 4.8 0v5z M23 19h2v4h-2z M16 12h16v3H16z M24 5l-7 6h14z"/>
 <path stroke="#edc780" stroke-width="1" d="M11 22l1 2-1 2-1-2zM37 22l1 2-1 2-1-2z"/> `,
 heart:`<path fill="#972f2a" stroke="#ffc180" stroke-width="1" d="M12 21 3 12C-2 5 6 0 12 6 17 0 26 5 21 12z"/><path fill="#e85a43" stroke="none" d="M12 18 4 10Q2 3 9 5l3 3 3-3q7-2 5 5z"/><path stroke="#ffb28b" stroke-width="1.5" d="m5 9 1-2 2-.4"/> `,
 coin:`<ellipse cx="12" cy="12.8" rx="9" ry="9.7" fill="#94602b" stroke="#55381c" stroke-width=".6"/><circle cx="12" cy="11.5" r="9" fill="#e9a934" stroke="#ffe198" stroke-width="1.2"/><circle cx="12" cy="11.5" r="6.6" fill="#cc8228" stroke="#9e641e" stroke-width=".9"/><path fill="#ffdb6c" stroke="#ffe19c" stroke-width=".6" d="m12 6 3.8 5.5L12 17l-3.8-5.5z"/>`,
 flag:`<path d="M5 22V2" stroke-width="2"/><path d="M6 4q4-3 8 0t7 0l-2 5 2 4q-3 3-7 0t-8 0z" fill="currentColor" stroke-width=".6"/>`,
 start:`<path d="m5 3 15 9-15 9z" fill="currentColor" stroke="none"/>`,
 pause:'<path stroke-width="4.3" d="M8 5v14m8-14v14"/>',
 double:'<path fill="currentColor" stroke="none" d="m1 5 10 7-10 7zm10 0 10 7-10 7z"/>',
 dash:'<path d="m3 5 6 7-6 7m6-14 6 7-6 7m6-14 6 7-6 7" stroke-width="2.6"/>',
 trail:'<path d="M1 19 9 5l4 7 3-4 7 11H1zm5-9 3 2 3-2m-2 9 4-4"/>',
 watch:'<path d="M3 19V3l8 3.5L3 10m10 11V5l8 3.5-8 3.5M1 19h4m6 2h4"/>',
 block:'<path d="M5 21V3m14 18V3M2 7h20v3H2zM2 14h20v3H2z"/>',
 chime:'<path d="M5 17h14c0-3-2-3-2-7a5 5 0 0 0-10 0c0 4-2 4-2 7zm5 3q2 3 4 0M12 3v2M4 5q-3 3-2 7m18-7q3 3 2 7"/>',
 down:'<path d="m6 9 6 6 6-6"/>',
 sound:'<path fill="currentColor" d="M3 9h4l5-4v14l-5-4H3z"/><path d="M15 8q4 4 0 8m3-11q7 7 0 14"/>',
 muted:'<path fill="currentColor" d="M3 9h4l5-4v14l-5-4H3z"/><path d="m16 9 6 6m0-6-6 6"/>',
 help:'<circle r="9.5" cx="12" cy="12"/><path d="M9 9a3 3 0 1 1 4.5 2.6Q12 12 12 14m0 3h.01"/>',
 more:'<path d="M4 12h16M12 4v16"/>',
 less:'<path d="M4 12h16"/>',
 close:'<path d="m5 5 14 14m0-14L5 19"/>',
 home:'<path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/><path fill="currentColor" d="m12 8 4 4-4 4-4-4z"/>',
 swords:'<path fill="currentColor" stroke-width=".6" d="M2 2l4.3 1 12 13-2.4 2.5L3 6.3zm20 0-4.3 1L12 9l2.7 2.6L21 6.3zM9.8 12.2 12 15l-4.2 3.4-2.3-2.1z"/><path d="m14 19 5-5m-1 4 3 3m-11-2-5-5m1 4-3 3"/>',
 shield:'<path d="M12 2q4 3 9 3c0 11-2.2 13.2-9 17-6.8-3.8-9-6-9-17q5 0 9-3z"/><path fill="currentColor" stroke="none" d="m12 6 3.5 6-3.5 6-3.5-6z"/>',
 mouse:'<rect x="5" y="2" width="14" height="20" rx="7"/><path d="M5 10h14m-7 0V2"/><path fill="currentColor" d="M9 5.2 8 7.5h2V5z"/>',
 up:'<path d="m5 13 7-6 7 6m-14 5 7-6 7 6"/>',
 lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 1 1 8 0v3m-4 5v2"/>',
 check:'<path d="m4 12 5 5L20 6"/>',
 redo:'<path d="M3 5v6h6M3 11a9 9 0 1 1 2.5 7"/>',
 info:'<circle cx="12" cy="12" r="9"/><path d="M12 12v5m0-10v.1"/>',
 space:'<path d="M2 9v6h20V9"/>',
 eye:'<path d="M1.5 12q10.5-15 21 0-10.5 15-21 0z"/><circle r="3.1" cx="12" cy="12"/>',
}
export function icon(name) {
  const box=name==='crest'?48:24
  return `<svg aria-hidden="true" class="i i-${name}" viewBox="0 0 ${box} ${box}" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${art[name]}</svg>`
}
