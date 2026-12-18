const shapes={
 play:'M6 4L20 12 6 20Z',pause:'M6 4H9V20H6ZM15 4H18V20H15Z',next:'M5 5L16 12 5 19ZM19 5V19',
 layers:'M2 7L12 2 22 7 12 12ZM2 12L12 17 22 12M2 17L12 22 22 17',
 expand:'M3 9V4H9M15 4H21V9M3 15V20H9M15 20H21V15',mic:'M9 5A3 3 0 0 1 15 5V11A3 3 0 0 1 9 11ZM5 11A7 7 0 0 0 19 11M12 18V22M8 22H16',
 wave:'M3 10V14M7 7V17M12 3V21M17 7V17M21 10V14',rec:'M12 3A9 9 0 1 1 11.99 3ZM12 9A3 3 0 1 1 11.99 9Z',
 camera:'M2 6H15V18H2ZM15 10L22 6V18L15 14Z',add:'M3 6H10L12 9H21V20H3ZM9 14H15M12 11V17',
 up:'M5 15L12 8 19 15',down:'M5 9L12 16 19 9',remove:'M6 6L18 18M18 6L6 18'
};
export function glyph(key){
 const solid=['play','pause','next'].includes(key);
 return '<svg viewBox="0 0 24 24" aria-hidden="true" stroke-linejoin="round" stroke-linecap="round" stroke="currentColor" stroke-width="1.8" fill="'+(solid?'currentColor':'none')+'"><path d="'+shapes[key]+'"/></svg>'
}
