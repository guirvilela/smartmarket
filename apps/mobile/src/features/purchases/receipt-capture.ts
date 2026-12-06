/**
 * JavaScript injected into the UF portal WebView.
 *
 * The SEFAZ-MG page protects the receipt with a Cloudflare Turnstile challenge followed by a
 * "Visualizar" form submission. The challenge is theirs and is never bypassed: Cloudflare decides on its
 * own whether the device passes (usually without any interaction). Once it has issued its success token,
 * the script submits the form the same way the user would, then posts the page HTML back to the app when
 * the receipt table is present. If Cloudflare asks for an interactive check, the person must complete it.
 */
export const RECEIPT_CAPTURE_MESSAGE = 'receipt-html';
export const PAGE_STATE_MESSAGE = 'page-state';

export const RECEIPT_CAPTURE_SCRIPT = `
(function () {
  if (window.__smartComprasCapture) { return; }
  window.__smartComprasCapture = true;
  var post = function (payload) {
    if (window.ReactNativeWebView) { window.ReactNativeWebView.postMessage(JSON.stringify(payload)); }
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
  var state = function () {
    var widget = document.querySelector('.cf-turnstile, iframe[src*="challenges.cloudflare.com"], .g-recaptcha');
    return { type: '${PAGE_STATE_MESSAGE}', challenge: !!widget, token: !!challengeToken(), submitted: !!window.__smartComprasSubmitted };
  };
  var tick = function () {
    var table = document.querySelector('#myTable');
    if (table && table.querySelector('tr')) {
      post({ type: '${RECEIPT_CAPTURE_MESSAGE}', html: document.documentElement.outerHTML });
      return true;
    }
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
