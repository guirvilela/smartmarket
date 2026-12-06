/**
 * JavaScript injected into the UF portal WebView. Once the receipt table is present it posts the page
 * HTML back to the app; until then it keeps polling (the user still has to pass the human verification
 * and press "Visualizar", which the app never does on their behalf).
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
  var tryCapture = function () {
    var table = document.querySelector('#myTable');
    if (table && table.querySelector('tr')) {
      post({ type: '${RECEIPT_CAPTURE_MESSAGE}', html: document.documentElement.outerHTML });
      return true;
    }
    post({ type: '${PAGE_STATE_MESSAGE}', challenge: !!document.querySelector('.cf-turnstile, iframe[src*="challenges.cloudflare.com"]') });
    return false;
  };
  if (!tryCapture()) {
    var attempts = 0;
    var timer = setInterval(function () {
      attempts += 1;
      if (tryCapture() || attempts > 180) { clearInterval(timer); }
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
  challenge: boolean;
}

export function parseWebViewMessage(raw: string): CaptureMessage | PageStateMessage | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return null;
    const message = parsed as { type?: unknown; html?: unknown; challenge?: unknown };
    if (message.type === RECEIPT_CAPTURE_MESSAGE && typeof message.html === 'string') {
      return { type: RECEIPT_CAPTURE_MESSAGE, html: message.html };
    }
    if (message.type === PAGE_STATE_MESSAGE) {
      return { type: PAGE_STATE_MESSAGE, challenge: message.challenge === true };
    }
    return null;
  } catch {
    return null;
  }
}
