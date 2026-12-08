// This module must stay the first import in `main.web.tsx`. A statement at the
// top of that file runs after all static imports, so it cannot mark entry
// evaluation; a side-effect import executes in graph order before App/react-dom.
globalThis.performance?.mark?.('tc:entry-eval');
export {};
