import type { FiscalEnvironment } from './qr-code';
import type { Uf } from './uf';

/** Ways the app can turn a scanned NFC-e into a purchase, most convenient first. */
export type ImportMethod = 'ASSISTED_WEBVIEW' | 'XML_UPLOAD' | 'MANUAL';

export interface UfPortal {
  uf: Uf;
  productionUrl: string;
  homologationUrl: string | null;
  /** Other hosts the UF has printed in QR Codes (older or mirrored portals). */
  alternativeHosts: readonly string[];
  /** Whether the app has an HTML parser for this portal (assisted WebView import). */
  htmlImportSupported: boolean;
}

/**
 * Official NFC-e consultation portals per UF. The app only navigates to URLs built from this table;
 * the host printed in a QR Code is compared against it but never opened directly.
 *
 * Source: "URL por UF utilizada QR Code" on the Portal Nacional da NFC-e (nfce.encat.org), read on
 * 2026-12-05. AM and MA were not listed there and come from the respective SEFAZ documentation.
 */
const PORTALS: Record<Uf, Omit<UfPortal, 'uf'>> = {
  AC: p('http://www.sefaznet.ac.gov.br/nfce/qrcode', 'http://hml.sefaznet.ac.gov.br/nfce/qrcode', [
    'www.hml.sefaznet.ac.gov.br',
  ]),
  AL: p('http://nfce.sefaz.al.gov.br/QRCode/consultarNFCe.jsp'),
  AM: p(
    'http://sistemas.sefaz.am.gov.br/nfceweb/consultarNFCe.jsp',
    'http://homnfce.sefaz.am.gov.br/nfceweb/consultarNFCe.jsp'
  ),
  AP: p(
    'https://www.sefaz.ap.gov.br/nfce/nfcep.php',
    'https://www.sefaz.ap.gov.br/nfcehml/nfce.php'
  ),
  BA: p(
    'http://nfe.sefaz.ba.gov.br/servicos/nfce/qrcode.aspx',
    'http://hnfe.sefaz.ba.gov.br/servicos/nfce/qrcode.aspx'
  ),
  CE: p(
    'http://nfce.sefaz.ce.gov.br/pages/ShowNFCe.html',
    'http://nfceh.sefaz.ce.gov.br/pages/ShowNFCe.html'
  ),
  DF: p('http://www.fazenda.df.gov.br/nfce/qrcode', null, ['dec.fazenda.df.gov.br']),
  ES: p(
    'http://app.sefaz.es.gov.br/ConsultaNFCe/qrcode.aspx',
    'http://homologacao.sefaz.es.gov.br/ConsultaNFCe/qrcode.aspx'
  ),
  GO: p(
    'https://nfeweb.sefaz.go.gov.br/nfeweb/sites/nfce/danfeNFCe',
    'https://nfewebhomolog.sefaz.go.gov.br/nfeweb/sites/nfce/danfeNFCe',
    ['nfe.sefaz.go.gov.br', 'homolog.sefaz.go.gov.br']
  ),
  MA: p(
    'http://www.nfce.sefaz.ma.gov.br/portal/consultarNFCe.jsp',
    'http://www.hom.nfce.sefaz.ma.gov.br/portal/consultarNFCe.jsp'
  ),
  MG: {
    ...p('https://portalsped.fazenda.mg.gov.br/portalnfce/sistema/qrcode.xhtml', null, [
      'nfce.fazenda.mg.gov.br',
    ]),
    htmlImportSupported: true,
  },
  MS: p('http://www.dfe.ms.gov.br/nfce/qrcode'),
  MT: p(
    'http://www.sefaz.mt.gov.br/nfce/consultanfce',
    'http://homologacao.sefaz.mt.gov.br/nfce/consultanfce'
  ),
  PA: p(
    'https://appnfc.sefa.pa.gov.br/portal/view/consultas/nfce/nfceForm.seam',
    'https://appnfc.sefa.pa.gov.br/portal-homologacao/view/consultas/nfce/nfceForm.seam'
  ),
  PB: p('http://www.sefaz.pb.gov.br/nfce', 'http://www.sefaz.pb.gov.br/nfcehom', [
    'www.receita.pb.gov.br',
  ]),
  PE: p(
    'http://nfce.sefaz.pe.gov.br/nfce/consulta',
    'http://nfcehomolog.sefaz.pe.gov.br/nfce/consulta'
  ),
  PI: p('http://www.sefaz.pi.gov.br/nfce/qrcode'),
  PR: p('http://www.fazenda.pr.gov.br/nfce/qrcode'),
  RJ: p('https://consultadfe.fazenda.rj.gov.br/consultaNFCe/QRCode', null, [
    'www4.fazenda.rj.gov.br',
  ]),
  RN: p(
    'https://nfce.sefaz.rn.gov.br/consultarNFCe.aspx',
    'https://hom.nfce.sefaz.rn.gov.br/consultarNFCe.aspx',
    ['nfce.set.rn.gov.br', 'hom.nfce.set.rn.gov.br']
  ),
  RO: p('http://www.nfce.sefin.ro.gov.br/consultanfce/consulta.jsp'),
  RR: p('https://www.sefaz.rr.gov.br/nfce/servlet/qrcode'),
  RS: p('https://www.sefaz.rs.gov.br/NFCE/NFCE-COM.aspx'),
  SC: p('https://sat.sef.sc.gov.br/nfce/consulta', 'https://hom.sat.sef.sc.gov.br/nfce/consulta'),
  SE: p('http://www.nfce.se.gov.br/nfce/qrcode', 'http://www.hom.nfe.se.gov.br/nfce/qrcode'),
  // The QR Code printed on SP receipts opens this page directly, with no human verification.
  SP: {
    ...p(
      'https://www.nfce.fazenda.sp.gov.br/NFCeConsultaPublica/Paginas/ConsultaQRCode.aspx',
      'https://www.homologacao.nfce.fazenda.sp.gov.br/qrcode'
    ),
    htmlImportSupported: true,
  },
  TO: p('http://www.sefaz.to.gov.br/nfce/qrcode', 'http://homologacao.sefaz.to.gov.br/nfce/qrcode'),
};

function p(
  productionUrl: string,
  homologationUrl: string | null = null,
  alternativeHosts: string[] = []
): Omit<UfPortal, 'uf'> {
  return { productionUrl, homologationUrl, alternativeHosts, htmlImportSupported: false };
}

/** Hosts the Cloudflare Turnstile challenge needs; the WebView allows them next to the UF portal. */
export const CHALLENGE_HOSTS: readonly string[] = ['challenges.cloudflare.com'];

export function portalOf(uf: Uf): UfPortal {
  return { uf, ...PORTALS[uf] };
}

export function hostOf(url: string): string | null {
  const match = /^[a-z][a-z0-9+.-]*:\/\/(?:[^/?#@]*@)?([^/?#:]+)/i.exec(url);
  return match?.[1]?.toLowerCase() ?? null;
}

/** Every host this UF is known to use, lower-case: the allowlist for WebView navigation. */
export function knownHosts(portal: UfPortal): string[] {
  const hosts = new Set<string>(portal.alternativeHosts.map((h) => h.toLowerCase()));
  const production = hostOf(portal.productionUrl);
  if (production) hosts.add(production);
  const homologation = portal.homologationUrl ? hostOf(portal.homologationUrl) : null;
  if (homologation) hosts.add(homologation);
  return [...hosts];
}

export function recognizesHost(portal: UfPortal, host: string | null): boolean {
  return host !== null && knownHosts(portal).includes(host.toLowerCase());
}

/** Builds the consultation URL for a QR Code payload, always on an official host. */
export function consultationUrl(
  portal: UfPortal,
  environment: FiscalEnvironment,
  payload: string
): string {
  const base =
    environment === 'HOMOLOGATION' && portal.homologationUrl
      ? portal.homologationUrl
      : portal.productionUrl;
  return `${base}?p=${encodeURIComponent(payload)}`;
}

export function importMethods(portal: UfPortal): ImportMethod[] {
  return portal.htmlImportSupported
    ? ['ASSISTED_WEBVIEW', 'XML_UPLOAD', 'MANUAL']
    : ['XML_UPLOAD', 'MANUAL'];
}

/**
 * Schemes the WebView must accept so Turnstile can build its internal frames (Cloudflare lists
 * about:blank and about:srcdoc as requirements; blob: and data: appear in the same flow). Passed to
 * react-native-webview's originWhitelist, which otherwise cancels them and hands the URL to the system
 * browser, leaving the challenge stuck at "Verifying…".
 */
export const WEBVIEW_ORIGIN_WHITELIST: readonly string[] = [
  'https://*',
  'http://*',
  'about:*',
  'blob:*',
  'data:*',
];

/**
 * Whether the WebView may load `url` while importing a document of this UF.
 *
 * The top frame may only show the UF portal (or the challenge provider); sub-frames may additionally
 * use the internal schemes the challenge needs. Any other host, in any frame, is refused.
 */
export function isAllowedNavigation(portal: UfPortal, url: string, isTopFrame = true): boolean {
  if (url === 'about:blank' || url.startsWith('about:srcdoc')) return true;
  if (!isTopFrame && /^(about|blob|data):/i.test(url)) return true;
  if (!/^https?:\/\//i.test(url)) return false;
  const host = hostOf(url);
  if (!host) return false;
  return recognizesHost(portal, host) || CHALLENGE_HOSTS.includes(host);
}
