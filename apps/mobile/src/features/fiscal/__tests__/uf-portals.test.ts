import {
  consultationUrl,
  importMethods,
  isAllowedNavigation,
  knownHosts,
  portalOf,
  recognizesHost,
  UF_BY_IBGE_CODE,
} from '@/features/fiscal';

describe('UF portals', () => {
  it.each(Object.values(UF_BY_IBGE_CODE))(
    '%s has an official gov.br portal without query parameters',
    (uf) => {
      const portal = portalOf(uf);
      expect(portal.uf).toBe(uf);
      expect(portal.productionUrl).toMatch(/^https?:\/\/[a-z0-9.-]+\.gov\.br\/[^?]*$/);
      for (const host of knownHosts(portal)) {
        expect(host).toMatch(/\.gov\.br$/);
        expect(host).toBe(host.toLowerCase());
      }
      if (portal.homologationUrl) {
        expect(portal.homologationUrl).toMatch(/\.gov\.br/);
      }
    }
  );

  it('covers all 27 federative units', () => {
    expect(new Set(Object.values(UF_BY_IBGE_CODE)).size).toBe(27);
  });

  it('Minas Gerais supports assisted HTML import and recognizes both portal hosts', () => {
    const mg = portalOf('MG');
    expect(mg.htmlImportSupported).toBe(true);
    expect(importMethods(mg)).toEqual(['ASSISTED_WEBVIEW', 'XML_UPLOAD', 'MANUAL']);
    expect(recognizesHost(mg, 'portalsped.fazenda.mg.gov.br')).toBe(true);
    expect(recognizesHost(mg, 'NFCE.FAZENDA.MG.GOV.BR')).toBe(true);
    expect(recognizesHost(mg, 'portalsped.fazenda.mg.gov.br.evil.example')).toBe(false);
    expect(recognizesHost(mg, null)).toBe(false);
  });

  it('São Paulo supports assisted HTML import on the page the QR Code opens', () => {
    const sp = portalOf('SP');
    expect(sp.htmlImportSupported).toBe(true);
    expect(importMethods(sp)).toEqual(['ASSISTED_WEBVIEW', 'XML_UPLOAD', 'MANUAL']);
    expect(recognizesHost(sp, 'www.nfce.fazenda.sp.gov.br')).toBe(true);
    expect(
      consultationUrl(sp, 'PRODUCTION', '35261261412110029641650530000550101747047628|2|1|1|ab')
    ).toMatch(
      /^https:\/\/www\.nfce\.fazenda\.sp\.gov\.br\/NFCeConsultaPublica\/Paginas\/ConsultaQRCode\.aspx\?p=3526/
    );
  });

  it('UFs without an HTML parser offer XML and manual import', () => {
    expect(importMethods(portalOf('RJ'))).toEqual(['XML_UPLOAD', 'MANUAL']);
  });

  it('builds the consultation URL on the official host with an encoded payload', () => {
    expect(
      consultationUrl(
        portalOf('MG'),
        'PRODUCTION',
        '31261221414958002061650050005379711951134300|3|1'
      )
    ).toBe(
      'https://portalsped.fazenda.mg.gov.br/portalnfce/sistema/qrcode.xhtml?p=31261221414958002061650050005379711951134300%7C3%7C1'
    );
    expect(consultationUrl(portalOf('MG'), 'PRODUCTION', 'k|3|1&evil=1#frag')).toBe(
      'https://portalsped.fazenda.mg.gov.br/portalnfce/sistema/qrcode.xhtml?p=k%7C3%7C1%26evil%3D1%23frag'
    );
  });

  it('uses the homologation URL for homologation documents when available', () => {
    expect(consultationUrl(portalOf('SP'), 'HOMOLOGATION', 'k|3|2')).toContain(
      'www.homologacao.nfce.fazenda.sp.gov.br'
    );
    expect(consultationUrl(portalOf('MG'), 'HOMOLOGATION', 'k|3|2')).toContain(
      'portalsped.fazenda.mg.gov.br'
    );
  });

  it('allows WebView navigation only to the UF portal and the challenge provider', () => {
    const mg = portalOf('MG');
    // Turnstile builds sandboxed frames with internal schemes; they are allowed in sub-frames only.
    expect(isAllowedNavigation(mg, 'about:srcdoc', false)).toBe(true);
    expect(isAllowedNavigation(mg, 'blob:https://challenges.cloudflare.com/3f2a', false)).toBe(
      true
    );
    expect(isAllowedNavigation(mg, 'data:text/html,<p>x</p>', false)).toBe(true);
    expect(isAllowedNavigation(mg, 'blob:https://challenges.cloudflare.com/3f2a', true)).toBe(
      false
    );
    expect(isAllowedNavigation(mg, 'data:text/html,<p>x</p>', true)).toBe(false);
    expect(isAllowedNavigation(mg, 'https://evil.example/?p=x', false)).toBe(false);
    expect(
      isAllowedNavigation(
        mg,
        'https://portalsped.fazenda.mg.gov.br/portalnfce/sistema/qrcode.xhtml?p=x'
      )
    ).toBe(true);
    expect(
      isAllowedNavigation(
        mg,
        'https://challenges.cloudflare.com/cdn-cgi/challenge-platform/h/b/turnstile/if/ov2/av0/rcv/abc'
      )
    ).toBe(true);
    expect(isAllowedNavigation(mg, 'about:blank')).toBe(true);
    expect(isAllowedNavigation(mg, 'https://www.nfce.fazenda.sp.gov.br/qrcode')).toBe(false);
    expect(isAllowedNavigation(mg, 'https://evil.example/?p=x')).toBe(false);
    expect(isAllowedNavigation(mg, 'javascript:alert(1)')).toBe(false);
    expect(isAllowedNavigation(mg, 'intent://scan/#Intent;scheme=zxing;end')).toBe(false);
  });
});
