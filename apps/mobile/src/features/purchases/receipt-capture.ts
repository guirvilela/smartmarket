/**
 * JavaScript injected into the UF portal WebView.
 *
 * The SEFAZ-MG page protects the receipt with a Cloudflare Turnstile challenge followed by a
 * "Visualizar" form submission. The challenge is theirs and is never bypassed: Cloudflare decides on its
 * own whether the device passes (usually without any interaction). Once it has issued its success token,
 * the script submits the form the same way the user would, then posts the page HTML back to the app when
 * the receipt table is present. If Cloudflare asks for an interactive check, the person must complete it.
 *
 * The script also restyles the page so only the Cloudflare widget is visible inside the app's own card:
 * portal menu, headings, notes, footer and the "Visualizar" button itself are hidden. The button is still
 * in the page and is clicked by the script once the token exists (a hidden element can be clicked
 * programmatically); the person never needs to find it. "Mostrar o portal completo" undoes the restyle.
 */
export const RECEIPT_CAPTURE_MESSAGE = 'receipt-html';
export const PAGE_STATE_MESSAGE = 'page-state';

/** Height, in CSS pixels, the isolated verification block needs (the 65px widget plus spacing). */
export const PORTAL_FRAME_HEIGHT = 130;
/** Where the pinned widget sits inside that frame: centred vertically ((130 - 65) / 2). */
const WIDGET_TOP_OFFSET = 32;

export const RECEIPT_CAPTURE_SCRIPT = `
(function () {
  if (window.__smartComprasCapture) { return; }
  window.__smartComprasCapture = true;
  var post = function (payload) {
    if (window.ReactNativeWebView) { window.ReactNativeWebView.postMessage(JSON.stringify(payload)); }
  };
  var widget = function () {
    return document.querySelector('.cf-turnstile, iframe[src*="challenges.cloudflare.com"], .g-recaptcha');
  };
  var challengeToken = function () {
    var field = document.querySelector('[name="cf-turnstile-response"], [name="g-recaptcha-response"]');
    return field && field.value ? field.value : '';
  };
  var viewButton = function () {
    var candidates = document.querySelectorAll('input[type="submit"], button, a.btn');
    for (var i = 0; i < candidates.length; i++) {
      var label = (candidates[i].value || candidates[i].textContent || '').trim();
      if (/visualizar/i.test(label)) { return candidates[i]; }
    }
    return null;
  };
  // Keeps only the ancestors of the challenge widget; everything else on the page is hidden, so the app
  // can frame the verification like one of its own cards. The submit button is hidden too: the script
  // clicks it as soon as Cloudflare issues the token.
  var restyle = function () {
    if (window.__smartComprasFullPage || window.__smartComprasStyled) { return; }
    var w = widget();
    if (!w) { return; }
    var keep = [];
    var node = w;
    while (node && node !== document.body) { keep.push(node); node = node.parentElement; }
    var button = viewButton();
    var isKept = function (el) { return keep.indexOf(el) !== -1; };
    var hideSiblings = function (el) {
      var parent = el.parentElement;
      if (!parent) { return; }
      for (var i = 0; i < parent.children.length; i++) {
        var child = parent.children[i];
        if (!isKept(child) && child.tagName !== 'SCRIPT' && child.tagName !== 'STYLE') {
          child.style.setProperty('display', 'none', 'important');
        }
      }
    };
    for (var k = 0; k < keep.length; k++) { hideSiblings(keep[k]); }
    var style = document.createElement('style');
    style.textContent = 'html, body { background: #ffffff !important; margin: 0 !important; padding: 0 !important; overflow: hidden !important; }'
      + ' body > * { box-shadow: none !important; border: 0 !important; margin: 0 !important; }'
      + ' .panel-heading, .card-header, legend, h1, h2, h3, h4, h5, label, p, small { display: none !important; }'
      + ' .panel, .panel-body, .card, .card-body, form, fieldset { margin: 0 !important; padding: 0 !important; border: 0 !important; background: transparent !important; }';
    document.head.appendChild(style);
    // Pin the widget to the top of the viewport at its native 300x65 size: whatever spacing the hidden
    // layout leaves behind (navbar offsets, container padding) no longer pushes it out of the app's
    // small frame. Its ancestors must stay displayed for the widget to render, so they are made
    // invisible instead of removed: no stray borders or rules show through.
    w.setAttribute('data-smart-compras-widget', '');
    style.textContent += ' body, body * { visibility: hidden !important; }'
      + ' [data-smart-compras-widget], [data-smart-compras-widget] * { visibility: visible !important; }';
    w.style.setProperty('position', 'fixed', 'important');
    w.style.setProperty('top', '${WIDGET_TOP_OFFSET}px', 'important');
    w.style.setProperty('left', '50%', 'important');
    w.style.setProperty('transform', 'translateX(-50%)', 'important');
    w.style.setProperty('margin', '0', 'important');
    w.style.setProperty('width', '300px', 'important');
    w.style.setProperty('min-height', '65px', 'important');
    w.style.setProperty('z-index', '2147483647', 'important');
    var frames = w.tagName === 'IFRAME' ? [w] : w.querySelectorAll('iframe');
    for (var f = 0; f < frames.length; f++) {
      frames[f].style.setProperty('width', '300px', 'important');
      frames[f].style.setProperty('height', '65px', 'important');
    }
    if (button) { button.style.setProperty('display', 'none', 'important'); }
    window.__smartComprasStyled = true;
  };
  var state = function () {
    return {
      type: '${PAGE_STATE_MESSAGE}',
      challenge: !!widget(),
      token: !!challengeToken(),
      submitted: !!window.__smartComprasSubmitted,
      styled: !!window.__smartComprasStyled
    };
  };
  var tick = function () {
    var table = document.querySelector('#myTable, #tabResult');
    if (table && table.querySelector('tr')) {
      post({ type: '${RECEIPT_CAPTURE_MESSAGE}', html: document.documentElement.outerHTML });
      return true;
    }
    restyle();
    var button = viewButton();
    if (!window.__smartComprasSubmitted && button && challengeToken()) {
      window.__smartComprasSubmitted = true;
      post(state());
      button.click();
      return false;
    }
    post(state());
    return false;
  };
  if (!tick()) {
    var attempts = 0;
    var timer = setInterval(function () {
      attempts += 1;
      if (tick() || attempts > 180) { clearInterval(timer); }
    }, 1000);
  }
})();
true;
`;

/** Runs before the page scripts: opts out of restyling when the person asked for the full portal. */
export const FULL_PAGE_SCRIPT = `window.__smartComprasFullPage = true; true;`;

/** Explicit capture requested by the user ("Já estou vendo a nota"). */
export const RECEIPT_CAPTURE_NOW_SCRIPT = `
(function () {
  if (window.ReactNativeWebView) {
    window.ReactNativeWebView.postMessage(JSON.stringify({ type: '${RECEIPT_CAPTURE_MESSAGE}', html: document.documentElement.outerHTML }));
  }
})();
true;
`;

export interface CaptureMessage {
  type: typeof RECEIPT_CAPTURE_MESSAGE;
  html: string;
}

export interface PageStateMessage {
  type: typeof PAGE_STATE_MESSAGE;
  /** A challenge widget is on the page. */
  challenge: boolean;
  /** Cloudflare has issued its success token. */
  token: boolean;
  /** The script already pressed "Visualizar". */
  submitted: boolean;
  /** The page chrome has been hidden and only the verification block is visible. */
  styled: boolean;
}

export function parseWebViewMessage(raw: string): CaptureMessage | PageStateMessage | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return null;
    const message = parsed as {
      type?: unknown;
      html?: unknown;
      challenge?: unknown;
      token?: unknown;
      submitted?: unknown;
      styled?: unknown;
    };
    if (message.type === RECEIPT_CAPTURE_MESSAGE && typeof message.html === 'string') {
      return { type: RECEIPT_CAPTURE_MESSAGE, html: message.html };
    }
    if (message.type === PAGE_STATE_MESSAGE) {
      return {
        type: PAGE_STATE_MESSAGE,
        challenge: message.challenge === true,
        token: message.token === true,
        submitted: message.submitted === true,
        styled: message.styled === true,
      };
    }
    return null;
  } catch {
    return null;
  }
}

/** How long to wait for Cloudflare's silent check before telling the person to act. */
export const CHALLENGE_PATIENCE_MS = 8_000;

export type PortalPhase = 'loading' | 'reading' | 'needs-person';

/**
 * Turns page state into what the header should say: silent while Cloudflare and the form do their work,
 * explicit instructions only when the page has been waiting on a human for a while.
 */
export function portalPhase(state: PageStateMessage | null, elapsedMs: number): PortalPhase {
  if (!state) return 'loading';
  if (state.submitted || state.token) return 'reading';
  if (state.challenge && elapsedMs >= CHALLENGE_PATIENCE_MS) return 'needs-person';
  return 'loading';
}
