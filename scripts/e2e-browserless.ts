/**
 * Run the checks in `scripts/e2e-web.ts` without a browser.
 *
 * `npm run e2e` needs Playwright's Chromium. Where that browser cannot launch,
 * `--harness browserless` serves the same build and runs the same check
 * functions against happy-dom instead: the production ES modules, the app's own
 * React tree, its DOM events and its lazy chunks, with no layout engine. Checks
 * that need rendered measurements report as skipped rather than passed.
 */
import * as esbuild from 'esbuild';
import { Window } from 'happy-dom';
import type { Browser, BrowserContext, Page } from 'playwright';

/** The platform URL constructor, before a page's wrapper replaces it. */
const NativeUrl = URL;

/** Pages with a window open: where a stray rejection should land. */
const livePages = new Set<BrowserlessPage>();

// A page's unhandled rejection must fail its check, the way Playwright's
// `pageerror` does. Page promises are the platform's own, so Node reports them
// here rather than through a window event.
process.on('unhandledRejection', (reason) => {
  const error = reason instanceof Error ? reason : new Error(String(reason));
  // Before a page exists there is nowhere to put it: that is a harness bug.
  if (livePages.size === 0) throw error;
  for (const page of livePages) page.reportError(error);
});

const ORIGIN = 'http://127.0.0.1:4173';

/** `import("…")`, `import('…')` or `import(`…`)` with no substitution. */
const DYNAMIC_IMPORT = /\bimport\s*\(\s*(["'`])([^"'`$]+)\1\s*\)/g;

/** An Error inside what was logged: a Window or Node error class is not one. */
function findError(value: unknown, depth = 0): Error | null {
  if (depth > 3 || value === null || typeof value !== 'object') return null;
  if (Object.prototype.toString.call(value) === '[object Error]' && 'message' in value) return value as Error;
  for (const key of ['error', 'reason', 'detail', 'cause']) {
    if (key in (value as object)) {
      const found = findError((value as Record<string, unknown>)[key], depth + 1);
      if (found) return found;
    }
  }
  return null;
}

/** Accessible name, close enough to Playwright's: aria-label, aria-labelledby, text, alt. */
function accessibleName(element: Element): string {
  const labelledBy = element.getAttribute('aria-labelledby');
  const labelled = element.getAttribute('aria-label')
    ?? (labelledBy ? element.ownerDocument.getElementById(labelledBy)?.textContent : null);
  const text = (labelled ?? element.textContent ?? '').replace(/\s+/g, ' ').trim();
  if (text) return text;
  const img = element.querySelector('img[alt]');
  return img ? (img.getAttribute('alt') ?? '').trim() : '';
}

function matchesString(actual: string, expected: string, exact?: boolean): boolean {
  return exact ? actual === expected : actual.toLowerCase().includes(expected.toLowerCase());
}

function matchesName(actual: string, expected: string | RegExp, exact?: boolean): boolean {
  if (expected instanceof RegExp) return new RegExp(expected.source, expected.flags.replace('g', '')).test(actual);
  return matchesString(actual, expected, exact);
}

/**
 * Selectors from a page: the whole document, shadow roots included, because
 * react-native-web draws every view as a shadow root.
 */
function query(root: ParentNode, selector: string): HTMLElement[] {
  const found: HTMLElement[] = [];
  const walk = (node: ParentNode): void => {
    found.push(...([...node.querySelectorAll(selector)] as HTMLElement[]));
    for (const element of node.querySelectorAll('*')) {
      const shadow = (element as HTMLElement).shadowRoot;
      if (shadow) walk(shadow);
    }
  };
  walk(root);
  return found;
}

/** Elements with an accessibility role, optionally filtered by accessible name. */
function elementsByRole(root: ParentNode, role: string, options?: { name?: string | RegExp; exact?: boolean }): HTMLElement[] {
  const candidates = query(root, `[role="${role}"]`);
  // react-native-web puts the role on the element; a plain HTML button is a
  // button even without the attribute.
  if (role === 'button') candidates.push(...query(root, 'button'));
  const unique = [...new Set(candidates)];
  if (options?.name === undefined) return unique;
  return unique.filter((element) => matchesName(accessibleName(element), options.name!, options.exact));
}

function elementsByText(root: ParentNode, text: string, options?: { exact?: boolean }): HTMLElement[] {
  return query(root, 'div,span,p,li,button,a,h1,h2,h3,h4,h5,h6,strong,label,td,th').filter((element) => {
    const own = [...element.childNodes]
      .filter((node) => node.nodeType === 3)
      .map((node) => node.textContent ?? '')
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    const value = own || (element.children.length === 0 ? accessibleName(element) : '');
    return matchesString(value, text, options?.exact);
  });
}

function elementsByLabel(
  root: ParentNode,
  text: string | RegExp,
  options?: { exact?: boolean },
): HTMLElement[] {
  const labels = query(root, 'label').filter((label) => matchesName(accessibleName(label), text, options?.exact));
  const labelled = labels.flatMap((label) => {
    const control = label.control as HTMLElement | null;
    if (control) return [control];
    return query(label, 'input,textarea,select');
  });
  const direct = query(root, 'input,textarea,select').filter((control) => {
    const label = control.getAttribute('aria-label') ?? control.getAttribute('placeholder') ?? '';
    return matchesName(label, text, options?.exact);
  });
  return [...new Set([...labelled, ...direct])];
}

/**
 * Whether an element is shown, as far as a layout-less DOM can tell: not
 * hidden, not `display:none` or `visibility:hidden` on itself or an ancestor.
 * Class-based hiding from the build's stylesheet is not computed, and geometry,
 * occlusion and painted pixels need a layout engine, which only the Chromium
 * run has.
 */
function isVisible(element: HTMLElement): boolean {
  let node: HTMLElement | null = element;
  while (node) {
    if (node.hidden) return false;
    if (node.getAttribute('aria-hidden') === 'true') return false;
    if (node.style?.display === 'none' || node.style?.visibility === 'hidden') return false;
    // Nodes inside a shadow root have no parentElement; continue at its host.
    const root = node.getRootNode() as ShadowRoot | Document;
    node = node.parentElement ?? ('host' in root ? (root.host as HTMLElement) : null);
  }
  return true;
}

function delay(ms: number): Promise<void> {
  return new Promise((done) => setTimeout(done, ms));
}

class BrowserlessLocator {
  constructor(
    private readonly page: BrowserlessPage,
    private readonly find: (root: ParentNode) => HTMLElement[],
  ) {}

  private elements(): HTMLElement[] {
    return this.find(this.page.document);
  }

  first(): BrowserlessLocator {
    return new BrowserlessLocator(this.page, (root) => this.find(root).slice(0, 1));
  }

  async count(): Promise<number> {
    return this.elements().length;
  }

  getByRole(role: string, options?: { name?: string | RegExp; exact?: boolean }): BrowserlessLocator {
    return new BrowserlessLocator(this.page, () => {
      const found = this.elements().flatMap((element) => [
        ...(element.getAttribute('role') === role ? [element] : []),
        ...elementsByRole(element, role),
      ]);
      const unique = [...new Set(found)];
      if (options?.name === undefined) return unique;
      return unique.filter((element) => matchesName(accessibleName(element), options.name!, options.exact));
    });
  }

  getByText(text: string, options?: { exact?: boolean }): BrowserlessLocator {
    return new BrowserlessLocator(this.page, () =>
      this.elements().flatMap((element) => elementsByText(element, text, options)),
    );
  }

  getByLabel(text: string | RegExp, options?: { exact?: boolean }): BrowserlessLocator {
    return new BrowserlessLocator(this.page, () =>
      this.elements().flatMap((element) => elementsByLabel(element, text, options)),
    );
  }

  async waitFor(options?: { state?: 'attached' | 'visible' | 'detached' | 'hidden'; timeout?: number }): Promise<void> {
    const state = options?.state ?? 'visible';
    const timeout = options?.timeout ?? 30_000;
    const started = Date.now();
    for (;;) {
      const elements = this.elements();
      const attached = elements.length > 0;
      const visible = elements.some(isVisible);
      const satisfied =
        state === 'attached' ? attached
          : state === 'detached' ? !attached
            : state === 'hidden' ? !visible
              : visible;
      if (satisfied) return;
      if (Date.now() - started > timeout) {
        const page = this.page;
        const body = (page.document.body.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 200);
        throw new Error(`locator.waitFor: ${state} not reached in ${timeout}ms; at ${page.url()}; page says ${JSON.stringify(body)}`);
      }
      await this.page.settle(1);
    }
  }

  async click(): Promise<void> {
    const [element] = this.elements();
    if (!element) throw new Error('locator.click: no element matches');
    if (element.getAttribute('aria-disabled') === 'true' || (element as HTMLButtonElement).disabled) {
      throw new Error(`locator.click: element is disabled (${accessibleName(element)})`);
    }
    if (!isVisible(element)) throw new Error(`locator.click: element is not visible (${accessibleName(element)})`);
    await this.page.fire(element, 'click');
  }

  async fill(value: string): Promise<void> {
    const [element] = this.elements();
    if (!element) throw new Error('locator.fill: no element matches');
    if (!isVisible(element)) throw new Error('locator.fill: element is not visible');
    await this.page.fillValue(element, value);
  }

  async getAttribute(name: string): Promise<string | null> {
    const [element] = this.elements();
    return element ? element.getAttribute(name) : null;
  }

}

class BrowserlessFrame {
  constructor(private readonly page: BrowserlessPage) {}

  getByRole(role: string, options?: { name?: string | RegExp; exact?: boolean }): BrowserlessLocator {
    return new BrowserlessLocator(this.page, (root) => elementsByRole(root, role, options));
  }

  getByText(text: string, options?: { exact?: boolean }): BrowserlessLocator {
    return new BrowserlessLocator(this.page, (root) => elementsByText(root, text, options));
  }

  getByLabel(text: string | RegExp, options?: { exact?: boolean }): BrowserlessLocator {
    return new BrowserlessLocator(this.page, (root) => elementsByLabel(root, text, options));
  }

  locator(selector: string): BrowserlessLocator {
    return new BrowserlessLocator(this.page, (root) => query(root, selector));
  }
}

/** One console argument as text, errors with their stack. */
function describeLog(arg: unknown): string {
  const error = findError(arg);
  if (error) return `${error.name}: ${error.message}\n${error.stack ?? ''}`;
  if (typeof arg === 'string') return arg;
  try {
    return JSON.stringify(arg) ?? String(arg);
  } catch {
    return String(arg);
  }
}

/** The globals a page script sees unqualified (plus anything else the window has). */
const PAGE_GLOBALS = [
  'window', 'self', 'document', 'navigator', 'location', 'history', 'localStorage', 'sessionStorage',
  'customElements', 'CustomEvent', 'Event', 'MutationObserver', 'HTMLElement', 'Element', 'Node', 'Text',
  'DocumentFragment', 'DOMParser', 'XMLSerializer', 'AbortController', 'AbortSignal', 'Blob', 'File',
  'FileReader', 'FormData', 'getComputedStyle', 'matchMedia', 'screen', 'Image', 'EventTarget',
  'ErrorEvent', 'HTMLIFrameElement', 'performance', 'setTimeout', 'clearTimeout', 'setInterval',
  'clearInterval', 'queueMicrotask', 'requestAnimationFrame', 'cancelAnimationFrame', 'fetch',
  'Headers', 'Request', 'Response', 'structuredClone', 'IntersectionObserver', 'ResizeObserver',
  // Browser globals React's DOM runtime reads while it renders.
  'ShadowRoot', 'NodeFilter', 'MutationRecord', 'KeyboardEvent', 'MouseEvent', 'PointerEvent',
  'TouchEvent', 'FocusEvent', 'InputEvent', 'WheelEvent', 'DragEvent', 'ClipboardEvent',
  'UIEvent', 'DOMRectReadOnly', 'Range', 'Selection', 'HTMLInputElement', 'HTMLTextAreaElement',
  'HTMLCanvasElement', 'HTMLAnchorElement', 'HTMLButtonElement', 'HTMLImageElement',
  'HTMLDivElement', 'HTMLSpanElement', 'HTMLDocument', 'DOMException', 'DOMPoint',
];

/**
 * The page's own global object. The app's script is evaluated against this, so
 * a page in one check (or one navigation) cannot see another's changes, and the
 * harness's own Node globals stay out of the app's reach.
 */
function pageGlobal(window: Window): Record<string, unknown> {
  const source = window as unknown as Record<string, unknown>;
  const scope: Record<string, unknown> = {};
  for (const name of [...PAGE_GLOBALS, ...Object.getOwnPropertyNames(window)]) {
    if (name in scope) continue;
    // Node's network classes stay Node's: undici asserts on a replaced signal.
    const fromNode = name in globalThis && !PAGE_GLOBALS.includes(name);
    const value = fromNode ? undefined : source[name];
    if (value === undefined) continue;
    scope[name] = value;
  }
  return scope;
}

/**
 * Stands in for `browser.newContext()`: every page starts with empty storage
 * and its own global object, and `addInitScript` is a no-op (there is no
 * service worker to unregister).
 */
export function createBrowserlessContext() {
  const pages: BrowserlessPage[] = [];
  return {
    addInitScript: async () => undefined,
    newPage: async () => {
      const page = new BrowserlessPage();
      pages.push(page);
      return page;
    },
    /** Abort every page's window: its timers would otherwise keep Node alive. */
    close: async () => {
      await Promise.all(pages.splice(0).map((page) => page.close()));
    },
  };
}

export class BrowserlessPage {
  readonly view: BrowserlessFrame;
  /** The platform's `Promise`, kept before the page replaces its global. */
  private readonly NativePromise = globalThis.Promise as unknown as PromiseConstructor;
  /** Node's console, kept before the page's globals are installed. */
  private readonly NativeConsole = globalThis.console;
  /** Every module path the build serves, for esbuild's resolution. */
  private readonly modulePaths = new Set<string>();
  private readonly moduleBasenames = new Map<string, string>();
  private swaps = 0;
  private browserWindow: Window | null = null;
  private pageErrors: Array<(error: Error) => void> = [];
  private consoleListeners: Array<(message: { type(): string; text(): string }) => void> = [];
  private pageScope: Record<string, unknown> | null = null;
  /** Web storage, kept across navigations the way a browser profile keeps it. */
  private readonly storage = new Map<string, Map<string, string>>();

  constructor(private readonly origin: string = ORIGIN) {
    this.view = new BrowserlessFrame(this);
  }

  get document(): Document {
    if (!this.browserWindow) throw new Error('page has not navigated yet');
    return this.browserWindow.document;
  }

  /** The live page window, for instrumenting app internals from a probe. */
  get window(): Window {
    return this.requireWindow();
  }

  url(): string {
    return this.document.location.href;
  }

  /** Install everything the page's scripts need after `globalScope` is set. */
  private preparePage(): void {
    const scope = this.pageScope;
    if (!scope) return;
    this.installPageImport(scope);
    this.installPageConsole(scope);
  }

  /**
   * The page's `console`. The app reports what it catches here, and Node's own
   * console is patched for it too: console state survives between pages, so a
   * fresh wrapper per page is what keeps a check's messages its own.
   */
  private installPageConsole(scope: Record<string, unknown>): void {
    const reporter = this;
    const pageConsole = Object.create(this.NativeConsole) as Console;
    for (const type of ['error', 'warn', 'log', 'info'] as const) {
      pageConsole[type] = (...args: unknown[]) => {
        const text = args.map(describeLog).join(' ');
        if (type === 'error' || type === 'warn') {
          for (const listener of reporter.consoleListeners) listener({ type: () => type, text: () => text });
        }
        reporter.NativeConsole[type](...args);
      };
    }
    scope.console = pageConsole;
  }

  /** Evaluate page code in the page's own global object, and return its value. */
  run(code: string): unknown {
    const scope = this.pageScope ?? (globalThis as unknown as Record<string, unknown>);
    return new Function('globalThis', code).call(scope, scope);
  }

  on(event: 'pageerror' | 'console', handler: (value: never) => void): void {
    if (event === 'pageerror') this.pageErrors.push(handler as (error: Error) => void);
    else this.consoleListeners.push(handler as never);
  }

  async goto(url: string): Promise<void> {
    // Each navigation starts from the platform's own URL, then the page's
    // relative-resolution wrapper is installed for it.
    const href = new NativeUrl(url, this.origin).href;
    this.snapshotStorage();
    this.resetWindow();
    const browserWindow = new Window({ url: href, width: 320, height: 720 });
    this.browserWindow = browserWindow;
    browserWindow.addEventListener('error', (event) => {
      const message = (event as ErrorEvent).message || 'page error';
      this.reportError(new Error(message));
    });
    livePages.add(this);
    this.restoreStorage(browserWindow);
    this.modulePaths.clear();
    this.moduleBasenames.clear();
    this.installGlobals(browserWindow);
    this.installRelativeUrl(browserWindow, href);
    this.installPagePromise(browserWindow);
    const html = await (await fetch(href)).text();
    // The shell's DOM only: the body scripts wait for the module graph, which
    // runs once the page's globals are the ones the app reads.
    browserWindow.document.documentElement.innerHTML = new browserWindow.DOMParser()
      .parseFromString(html, 'text/html')
      .documentElement.innerHTML;
    this.preparePage();
    const entry = query(browserWindow.document, 'script[type="module"][src]').map(
      (script) => new NativeUrl(script.getAttribute('src')!, href).href,
    );
    await this.importGraph(entry);
    await this.settle();
  }

  async reload(): Promise<void> {
    await this.goto(this.url());
  }

  /** Report a failure the page caused, as Playwright's `pageerror` would. */
  reportError(error: Error): void {
    for (const report of this.pageErrors) report(error);
  }

  /** Release the window and its timers; a context close does this for its pages. */
  async close(): Promise<void> {
    livePages.delete(this);
    this.resetWindow();
  }

  /**
   * Drop the current window. happy-dom's `close()` leaves top-level timers
   * running, and the app keeps intervals (chat polling, clocks), so aborting is
   * what stops a previous navigation from reporting errors into this page.
   */
  private resetWindow(): void {
    const window = this.browserWindow;
    this.browserWindow = null;
    this.pageScope = null;
    if (!window) return;
    try {
      window.happyDOM.abort();
    } catch {
      // Already torn down.
    }
    window.close();
  }

  /**
   * Remember the page's web storage. Each navigation gets a new Window, and a
   * browser would keep localStorage and sessionStorage across it; losing them
   * would make every link look like a fresh install.
   */
  private snapshotStorage(): void {
    for (const kind of ['localStorage', 'sessionStorage'] as const) {
      // Rebuilt, not merged: an app that removes a key or clears storage must
      // not have the old value resurrected on the next navigation.
      const store = new Map<string, string>();
      const storage = this.browserWindow?.[kind];
      if (storage) {
        for (let index = 0; index < storage.length; index += 1) {
          const key = storage.key(index);
          if (key) store.set(key, storage.getItem(key) ?? '');
        }
      }
      this.storage.set(kind, store);
    }
  }

  private restoreStorage(window: Window): void {
    for (const kind of ['localStorage', 'sessionStorage'] as const) {
      for (const [key, value] of this.storage.get(kind) ?? []) window[kind].setItem(key, value);
    }
  }

  getByRole(role: string, options?: { name?: string | RegExp; exact?: boolean }): BrowserlessLocator {
    return this.view.getByRole(role, options);
  }

  getByText(text: string, options?: { exact?: boolean }): BrowserlessLocator {
    return this.view.getByText(text, options);
  }

  getByLabel(text: string | RegExp, options?: { exact?: boolean }): BrowserlessLocator {
    return this.view.getByLabel(text, options);
  }

  locator(selector: string): BrowserlessLocator {
    return this.view.locator(selector);
  }

  async waitForSelector(selector: string, options?: { timeout?: number }): Promise<void> {
    await this.locator(selector).waitFor({ timeout: options?.timeout });
  }

  async waitForFunction(fn: (...args: never[]) => unknown, argument?: unknown, options?: { timeout?: number }): Promise<void> {
    const timeout = options?.timeout ?? 30_000;
    const started = Date.now();
    for (;;) {
      if (this.evaluateFunction(fn, argument)) return;
      if (Date.now() - started > timeout) throw new Error('waitForFunction timed out');
      await this.settle();
    }
  }

  async waitForTimeout(ms: number): Promise<void> {
    await delay(ms);
  }

  async evaluate<R>(fn: (...args: never[]) => R, argument?: unknown): Promise<R> {
    return this.evaluateFunction(fn, argument);
  }

  /** Settle the DOM and microtasks, then dispatch clicks the way a frame would. */
  async settle(passes = 12): Promise<void> {
    // Several short turns: React's scheduler works on tasks, and the app's
    // route chunks resolve a few tasks after the first frame.
    for (let i = 0; i < passes; i += 1) await delay(50);
  }

  private evaluateFunction<R>(fn: (...args: never[]) => R, argument?: unknown): R {
    // A page function closes over whatever its check imported, so run it in
    // place and point the bare DOM names at this page for the duration.
    const restore = this.swapGlobals();
    try {
      return fn(argument as never);
    } finally {
      restore();
    }
  }

  /**
   * Point the bare DOM names at this page for the duration of a callback.
   * Nesting is reference counted: React's scheduler may run another callback
   * inside a `then` that is already mid-flight.
   */
  private swapGlobals(): () => void {
    this.swaps += 1;
    const window = this.requireWindow();
    const names = ['document', 'location', 'localStorage', 'navigator', 'window', 'history'];
    const values = names.map((name) => (name === 'window' ? window : (window as unknown as Record<string, unknown>)[name]));
    const saved = names.map((name) => ({
      own: Object.prototype.hasOwnProperty.call(globalThis, name),
      descriptor: Object.getOwnPropertyDescriptor(globalThis, name),
    }));
    names.forEach((name, index) => {
      Object.defineProperty(globalThis, name, { value: values[index], writable: true, configurable: true });
    });
    return () => {
      this.swaps -= 1;
      if (this.swaps > 0) return;
      names.forEach((name, index) => {
        const previous = saved[index]!;
        if (!previous.own || !previous.descriptor) delete (globalThis as Record<string, unknown>)[name];
        else Object.defineProperty(globalThis, name, previous.descriptor);
      });
    };
  }

  requireWindow(): Window {
    if (!this.browserWindow) throw new Error('page has not navigated yet');
    return this.browserWindow;
  }

  /**
   * The whole build, with its lazy chunks, is one page script: a chunk shares
   * React, react-native-web and every other module with the shell, exactly as
   * an ES module import would. `import()` is rewritten to read the namespaces
   * this script registered.
   */
  private installPageImport(scope: Record<string, unknown>): void {
    Object.defineProperty(scope, '__e2eImport', {
      enumerable: true,
      configurable: true,
      writable: true,
      value: (specifier: string): Promise<Record<string, unknown>> => {
        const chunks = this.pageScope?.__e2eChunks as Record<string, Record<string, unknown>> | undefined;
        const module = chunks?.[basename(specifier)];
        return module
          ? Promise.resolve(module)
          : Promise.reject(new Error(`browserless: no lazy chunk named ${specifier}`));
      },
    });
  }

  /**
   * The page's globals. Every name the app reaches without a qualifier comes
   * from its own window: `document`, `HTMLElement`, and the classes React's
   * runtime tests for (`getOwnerDocumentFromRootContainer` checks the window).
   */
  private installGlobals(window: Window): void {
    const scope = pageGlobal(window);
    const navigator = scope.navigator as unknown as Record<string, unknown>;
    if (!navigator.serviceWorker) {
      navigator.serviceWorker = {
        controller: null,
        register: async () => ({ addEventListener() {}, update: async () => {} }),
        getRegistrations: async () => [],
        addEventListener() {},
        ready: Promise.resolve(undefined),
      };
    }
    this.pageScope = scope;
  }

  /**
   * A page resolves `new URL(path)` against its own address; Node refuses a
   * relative one. Lazy chunk URLs are written that way in the build.
   */
  private installRelativeUrl(window: Window, href: string): void {
    const base = new NativeUrl(href);
    const RelativeUrl = class extends NativeUrl {
      constructor(input: string | URL, relativeTo?: string | URL) {
        super(input, relativeTo ?? base);
      }
      static parse(input: string, relativeTo?: string): URL | null {
        try {
          return new RelativeUrl(input, relativeTo);
        } catch {
          return null;
        }
      }
    };
    Object.defineProperty(this.pageScope ?? window, 'URL', {
      value: RelativeUrl,
      writable: true,
      configurable: true,
    });
  }

  /**
   * The page's own `Promise`. React reads `status`/`value` off a thenable with
   * its own internals, and a Promise from another realm hands it foreign
   * objects; keeping every promise in one constructor is what keeps this close
   * to a real page. A rejection reaches the app, never the harness.
   */
  private installPagePromise(window: Window): void {
    const scope = this.pageScope;
    if (!scope) return;
    const Base = this.NativePromise;
    const frame = this;
    class PagePromise<R> extends (Base as unknown as new (
      executor: (resolve: (value: R) => void, reject: (reason?: unknown) => void) => void,
    ) => Promise<R>) {
      then<TResult1 = R, TResult2 = never>(
        this: Promise<R>,
        onFulfilled?: ((value: R) => TResult1 | PromiseLike<TResult1>) | null,
        onRejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
      ): Promise<TResult1 | TResult2> {
        const self: Promise<R> = this;
        const restore = frame.swapGlobals();
        return new Base((resolve, reject) => {
          Base.prototype.then.call(
            self,
            (value: unknown) => {
              restore();
              resolve(value);
            },
            (error: unknown) => {
              restore();
              reject(error);
            },
          );
        }).then(onFulfilled ?? undefined, onRejected ?? undefined) as never;
      }
    }
    scope.Promise = PagePromise;
  }

  /**
   * Run the build the way a page would: fetch the module graph from the check's
   * server, bundle it into one script, and evaluate it with the page's own
   * globals. Every dynamic import the graph reaches is included, so a lazy
   * screen shares the shell's React instead of loading a second copy.
   */
  private async importGraph(entry: string[]): Promise<void> {
    const shell = await this.fetchModules(entry);
    const sources = [...shell];
    const chunks: Array<{ name: string; path: string }> = [];
    const queued = new Set<string>();
    const pending = dynamicTargets(shell);
    while (pending.length > 0) {
      const url = pending.shift()!;
      if (queued.has(url)) continue;
      queued.add(url);
      const graph = await this.fetchModules([url]);
      for (const source of graph) {
        if (!sources.some((known) => known.url === source.url)) sources.push(source);
      }
      const path = new NativeUrl(graph[graph.length - 1]!.url).pathname;
      chunks.push({ name: basename(path), path });
      pending.push(...dynamicTargets(graph));
    }
    const entryPath = new NativeUrl(shell[shell.length - 1]!.url).pathname;
    const source = await bundleModules(sources, (path) => this.resolveModule(path), { entry: entryPath, chunks });
    try {
      this.run(this.prelude() + rewriteDynamicImports(source));
    } catch (error) {
      const message = `bundle: ${(error as Error).message}`;
      this.pageErrors.forEach((report) => report(new Error(message)));
      throw new Error(message);
    }
  }

  /** One module scope, like a script tag's: the page's globals are lexical bindings. */
  private prelude(): string {
    const names = Object.keys(this.pageScope ?? {});
    return `const { ${names.join(', ')} } = globalThis;\n`;
  }

  /** The graph path behind an import, if the page loaded it. */
  private resolveModule(path: string): string | null {
    if (this.modulePaths.has(path)) return path;
    return this.moduleBasenames.get(basename(path)) ?? null;
  }

  /** The files behind a module and its static imports, from the check's server. */
  private async fetchModules(entry: string[]): Promise<Array<{ url: string; code: string }>> {
    const sources: Array<{ url: string; code: string }> = [];
    const seen = new Set<string>();
    const visit = async (url: string): Promise<void> => {
      if (seen.has(url)) return;
      seen.add(url);
      const { href, code } = await this.loadText(url);
      const path = new NativeUrl(href).pathname;
      this.modulePaths.add(path);
      this.moduleBasenames.set(basename(path), path);
      const imports = [...code.matchAll(/(?:\bfrom\s*|\bimport\s+(?!\())(["'])([^"']+)\1/g)];
      await Promise.all(
        imports
          .filter((match) => match[2]!.startsWith('.') || match[2]!.startsWith('/'))
          .map((match) => visit(new NativeUrl(match[2]!, href).href)),
      );
      sources.push({ url: href, code });
    };
    for (const url of entry) await visit(url);
    return sources;
  }

  /**
   * A build file's text. The build writes a chunk's own import as
   * `/name-<hash>.js`, while a static host keeps it under `/assets/`, so a
   * missing file is retried there before it is called missing.
   */
  private async loadText(url: string): Promise<{ href: string; code: string }> {
    const response = await fetch(url);
    // A static host answers a missing file with the SPA's HTML, not a module.
    const isHtml = (response.headers.get('content-type') ?? '').includes('text/html');
    if (response.ok && !isHtml) return { href: url, code: await response.text() };
    const sibling = new NativeUrl(`/assets/${basename(url)}`, url).href;
    if (sibling !== url) {
      const retry = await fetch(sibling);
      if (retry.ok) return { href: sibling, code: await retry.text() };
    }
    throw new Error(`could not load ${url}: HTTP ${response.status}`);
  }

  /**
   * Type into a controlled input the way a browser does. React's value tracker
   * wraps the element's own setter, so assigning through the instance would
   * update the tracker too and the input event would look like no change; the
   * prototype setter keeps the tracker stale, which is what makes React see
   * the edit and re-render.
   */
  async fillValue(element: HTMLElement, value: string): Promise<void> {
    const window = this.requireWindow();
    const prototype = element.tagName === 'TEXTAREA'
      ? window.HTMLTextAreaElement.prototype
      : window.HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(prototype, 'value')?.set;
    if (setter) setter.call(element, value);
    else (element as HTMLInputElement).value = value;
    element.dispatchEvent(new window.Event('input', { bubbles: true }));
    await this.settle();
  }

  /**
   * Dispatch a click the way a browser does: a bubbling MouseEvent whose
   * `currentTarget` follows dispatch (React reads it inside every handler on
   * the path). The app's own click handlers run, so onPress, links and
   * stopPropagation all behave as they do in Chromium.
   */
  async fire(element: HTMLElement, type: 'click'): Promise<void> {
    const restore = this.swapGlobals();
    try {
      const window = this.requireWindow();
      const event = new window.MouseEvent(type, { bubbles: true, cancelable: true, detail: 1 });
      let current: HTMLElement | null = null;
      Object.defineProperty(event, 'currentTarget', { get: () => current, configurable: true });
      Object.defineProperty(event, 'target', { get: () => element, configurable: true });
      for (let node: HTMLElement | null = element; node; node = node.parentElement) {
        current = node;
        node.dispatchEvent(event);
        if (event.cancelBubble) break;
      }
      // React's queue reads the native event after dispatch; happy-dom leaves
      // the path live, so the target is cleared the way a browser clears it.
      current = null;
      await this.settle();
    } finally {
      restore();
    }
  }
}

interface BundleOptions {
  /** The module whose side effects are the page. */
  entry: string;
  /** Dynamic-import targets, registered by file name for the app's loader. */
  chunks: Array<{ name: string; path: string }>;
}

/** Bundle the build's modules into the one script a page evaluates. */
async function bundleModules(
  sources: Array<{ url: string; code: string }>,
  resolve: (path: string) => string | null,
  options: BundleOptions,
): Promise<string> {
  const files: Record<string, { contents: string; loader: 'js' }> = {};
  for (const { url, code } of sources) {
    // A production build reads `import.meta.env.PROD` when its code runs, and
    // the classic script that is evaluated has no import.meta at all.
    const ready = code.replace(/`import\.meta\.env`|import\.meta\.env/g, JSON.stringify({ PROD: true, DEV: false, MODE: 'production' }));
    files[new NativeUrl(url).pathname] = { contents: ready, loader: 'js' };
  }
  const lines = [`import ${JSON.stringify(options.entry)};`];
  options.chunks.forEach((chunk, index) => {
    lines.push(`import * as chunk${index} from ${JSON.stringify(chunk.path)};`);
  });
  if (options.chunks.length > 0) {
    const registry = options.chunks.map((chunk, index) => `${JSON.stringify(chunk.name)}: chunk${index}`).join(', ');
    lines.push(`globalThis.__e2eChunks = { ${registry} };`);
  }
  const output = await esbuild.build({
    logLevel: 'silent',
    stdin: { contents: lines.join('\n'), resolveDir: '/', loader: 'js' },
    bundle: true,
    write: false,
    format: 'iife',
    loader: { '.js': 'js' },
    plugins: [
      {
        name: 'e2e-memory',
        setup(build) {
          // Every module in the deploy is served from memory; a module the
          // graph did not name is not this page's code, so keep it a browser
          // import for the page loader to answer.
          build.onResolve({ filter: /.*/ }, (args: { kind: string; path: string; importer: string }) => {
            if (args.kind === 'dynamic-import') return { external: true };
            const direct = resolve(args.path);
            if (direct) return { path: direct, namespace: 'e2e-memory' };
            const resolved = resolveImport(args.path, args.importer || '/', resolve);
            if (resolved) return { path: resolved, namespace: 'e2e-memory' };
            return { external: true };
          });
          build.onLoad({ filter: /.*/, namespace: 'e2e-memory' }, (args: { path: string }) => {
            const file = files[args.path];
            if (!file) return { errors: [{ text: `unbundled ${args.path}` }] };
            // The module's own address: it resolves its imports against
            // `import.meta.url`, which the bundle itself does not carry.
            const contents = file.contents.replace(
              /\bimport\s*\.\s*meta\s*\.\s*url\b/g,
              JSON.stringify(`http://page${args.path}`),
            );
            return { contents, loader: 'js', resolveDir: '/' };
          });
        },
      },
    ],
  });
  return output.outputFiles[0]!.text;
}

/** An import's path in the module graph: absolute, then with `.js` appended. */
function resolveImport(specifier: string, importer: string, resolve: (path: string) => string | null): string | null {
  let path: string;
  try {
    path = new NativeUrl(specifier, `http://e2e.invalid${importer}`).pathname;
  } catch {
    return null;
  }
  return resolve(path) ?? resolve(`${path}.js`);
}

/** The app's lazy imports, pointed at the namespaces the page registered. */
function rewriteDynamicImports(code: string): string {
  return code.replace(DYNAMIC_IMPORT, (_match, _quote: string, specifier: string) =>
    `globalThis.__e2eImport(${JSON.stringify(specifier)})`,
  );
}

/** The dynamic-import targets a module graph reaches. */
function dynamicTargets(sources: Array<{ url: string; code: string }>): string[] {
  const urls: string[] = [];
  for (const source of sources) {
    for (const match of source.code.matchAll(DYNAMIC_IMPORT)) {
      const specifier = match[2]!;
      if (!specifier.startsWith('.') || !specifier.endsWith('.js')) continue;
      urls.push(new NativeUrl(specifier, source.url).href);
    }
  }
  return urls;
}

function basename(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1);
}
