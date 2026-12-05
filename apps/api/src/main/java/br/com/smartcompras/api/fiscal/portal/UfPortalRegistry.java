package br.com.smartcompras.api.fiscal.portal;

import java.net.URI;
import java.util.Collection;
import java.util.EnumMap;
import java.util.Map;
import java.util.Set;

import br.com.smartcompras.api.fiscal.Uf;

import org.springframework.stereotype.Component;

/**
 * Allowlist of official NFC-e consultation portals per UF. The app only ever navigates to URLs built from
 * this registry; the host printed in a QR Code is compared against it but never opened directly.
 *
 * <p>Source: "URL por UF utilizada QR Code" on the Portal Nacional da NFC-e (nfce.encat.org), read on
 * 2026-12-05. AM and MA were not listed there and come from the respective SEFAZ documentation. Only MG has
 * an HTML parser so far (validated against a real document); other UFs import through XML or manually.
 */
@Component
public class UfPortalRegistry {

	private final Map<Uf, UfPortal> portals = new EnumMap<>(Uf.class);

	public UfPortalRegistry() {
		register(Uf.AC, "http://www.sefaznet.ac.gov.br/nfce/qrcode", "http://hml.sefaznet.ac.gov.br/nfce/qrcode",
				Set.of("www.hml.sefaznet.ac.gov.br"), false);
		register(Uf.AL, "http://nfce.sefaz.al.gov.br/QRCode/consultarNFCe.jsp", null, Set.of(), false);
		register(Uf.AM, "http://sistemas.sefaz.am.gov.br/nfceweb/consultarNFCe.jsp",
				"http://homnfce.sefaz.am.gov.br/nfceweb/consultarNFCe.jsp", Set.of(), false);
		register(Uf.AP, "https://www.sefaz.ap.gov.br/nfce/nfcep.php", "https://www.sefaz.ap.gov.br/nfcehml/nfce.php",
				Set.of(), false);
		register(Uf.BA, "http://nfe.sefaz.ba.gov.br/servicos/nfce/qrcode.aspx",
				"http://hnfe.sefaz.ba.gov.br/servicos/nfce/qrcode.aspx", Set.of(), false);
		register(Uf.CE, "http://nfce.sefaz.ce.gov.br/pages/ShowNFCe.html", "http://nfceh.sefaz.ce.gov.br/pages/ShowNFCe.html",
				Set.of(), false);
		register(Uf.DF, "http://www.fazenda.df.gov.br/nfce/qrcode", null, Set.of("dec.fazenda.df.gov.br"), false);
		register(Uf.ES, "http://app.sefaz.es.gov.br/ConsultaNFCe/qrcode.aspx",
				"http://homologacao.sefaz.es.gov.br/ConsultaNFCe/qrcode.aspx", Set.of(), false);
		register(Uf.GO, "https://nfeweb.sefaz.go.gov.br/nfeweb/sites/nfce/danfeNFCe",
				"https://nfewebhomolog.sefaz.go.gov.br/nfeweb/sites/nfce/danfeNFCe",
				Set.of("nfe.sefaz.go.gov.br", "homolog.sefaz.go.gov.br"), false);
		register(Uf.MA, "http://www.nfce.sefaz.ma.gov.br/portal/consultarNFCe.jsp",
				"http://www.hom.nfce.sefaz.ma.gov.br/portal/consultarNFCe.jsp", Set.of(), false);
		register(Uf.MG, "https://portalsped.fazenda.mg.gov.br/portalnfce/sistema/qrcode.xhtml", null,
				Set.of("nfce.fazenda.mg.gov.br"), true);
		register(Uf.MS, "http://www.dfe.ms.gov.br/nfce/qrcode", null, Set.of(), false);
		register(Uf.MT, "http://www.sefaz.mt.gov.br/nfce/consultanfce", "http://homologacao.sefaz.mt.gov.br/nfce/consultanfce",
				Set.of(), false);
		register(Uf.PA, "https://appnfc.sefa.pa.gov.br/portal/view/consultas/nfce/nfceForm.seam",
				"https://appnfc.sefa.pa.gov.br/portal-homologacao/view/consultas/nfce/nfceForm.seam", Set.of(), false);
		register(Uf.PB, "http://www.sefaz.pb.gov.br/nfce", "http://www.sefaz.pb.gov.br/nfcehom",
				Set.of("www.receita.pb.gov.br"), false);
		register(Uf.PE, "http://nfce.sefaz.pe.gov.br/nfce/consulta", "http://nfcehomolog.sefaz.pe.gov.br/nfce/consulta",
				Set.of(), false);
		register(Uf.PI, "http://www.sefaz.pi.gov.br/nfce/qrcode", null, Set.of(), false);
		register(Uf.PR, "http://www.fazenda.pr.gov.br/nfce/qrcode", null, Set.of(), false);
		register(Uf.RJ, "https://consultadfe.fazenda.rj.gov.br/consultaNFCe/QRCode", null, Set.of("www4.fazenda.rj.gov.br"),
				false);
		register(Uf.RN, "https://nfce.sefaz.rn.gov.br/consultarNFCe.aspx", "https://hom.nfce.sefaz.rn.gov.br/consultarNFCe.aspx",
				Set.of("nfce.set.rn.gov.br", "hom.nfce.set.rn.gov.br"), false);
		register(Uf.RO, "http://www.nfce.sefin.ro.gov.br/consultanfce/consulta.jsp", null, Set.of(), false);
		register(Uf.RR, "https://www.sefaz.rr.gov.br/nfce/servlet/qrcode", null, Set.of(), false);
		register(Uf.RS, "https://www.sefaz.rs.gov.br/NFCE/NFCE-COM.aspx", null, Set.of(), false);
		register(Uf.SC, "https://sat.sef.sc.gov.br/nfce/consulta", "https://hom.sat.sef.sc.gov.br/nfce/consulta", Set.of(),
				false);
		register(Uf.SE, "http://www.nfce.se.gov.br/nfce/qrcode", "http://www.hom.nfe.se.gov.br/nfce/qrcode", Set.of(), false);
		register(Uf.SP, "https://www.nfce.fazenda.sp.gov.br/qrcode", "https://www.homologacao.nfce.fazenda.sp.gov.br/qrcode",
				Set.of(), false);
		register(Uf.TO, "http://www.sefaz.to.gov.br/nfce/qrcode", "http://homologacao.sefaz.to.gov.br/nfce/qrcode", Set.of(),
				false);
	}

	private void register(Uf uf, String productionUrl, String homologationUrl, Set<String> alternativeHosts,
			boolean htmlImportSupported) {
		this.portals.put(uf, new UfPortal(uf, URI.create(productionUrl),
				(homologationUrl != null) ? URI.create(homologationUrl) : null, alternativeHosts, htmlImportSupported));
	}

	public UfPortal portalOf(Uf uf) {
		UfPortal portal = this.portals.get(uf);
		if (portal == null) {
			throw new IllegalStateException("No NFC-e portal registered for " + uf);
		}
		return portal;
	}

	public Collection<UfPortal> all() {
		return this.portals.values();
	}

}
