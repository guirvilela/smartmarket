package br.com.smartcompras.api.fiscal.portal;

import java.net.URI;

import br.com.smartcompras.api.fiscal.FiscalEnvironment;
import br.com.smartcompras.api.fiscal.Uf;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;

import static org.assertj.core.api.Assertions.assertThat;

class UfPortalRegistryTest {

	private final UfPortalRegistry registry = new UfPortalRegistry();

	@ParameterizedTest
	@EnumSource(Uf.class)
	void everyUfHasAnOfficialGovBrPortal(Uf uf) {
		UfPortal portal = this.registry.portalOf(uf);

		assertThat(portal.uf()).isEqualTo(uf);
		assertThat(portal.productionUrl().getHost()).endsWith(".gov.br");
		assertThat(portal.productionUrl().getQuery()).as("base URL must not carry parameters").isNull();
		assertThat(portal.knownHosts()).allSatisfy((host) -> assertThat(host).endsWith(".gov.br").isLowerCase());
		if (portal.homologationUrl() != null) {
			assertThat(portal.homologationUrl().getHost()).endsWith(".gov.br");
		}
	}

	@Test
	void registersAllTwentySevenUfs() {
		assertThat(this.registry.all()).hasSize(Uf.values().length);
	}

	@Test
	void minasGeraisSupportsAssistedHtmlImportAndRecognizesBothPortalHosts() {
		UfPortal mg = this.registry.portalOf(Uf.MG);

		assertThat(mg.htmlImportSupported()).isTrue();
		assertThat(mg.importMethods()).containsExactly(ImportMethod.ASSISTED_WEBVIEW, ImportMethod.XML_UPLOAD,
				ImportMethod.MANUAL);
		assertThat(mg.recognizes("portalsped.fazenda.mg.gov.br")).isTrue();
		assertThat(mg.recognizes("NFCE.FAZENDA.MG.GOV.BR")).isTrue();
		assertThat(mg.recognizes("portalsped.fazenda.mg.gov.br.evil.example")).isFalse();
		assertThat(mg.recognizes(null)).isFalse();
	}

	@Test
	void ufsWithoutHtmlParserOfferXmlAndManualImport() {
		assertThat(this.registry.portalOf(Uf.SP).importMethods()).containsExactly(ImportMethod.XML_UPLOAD,
				ImportMethod.MANUAL);
	}

	@Test
	void buildsConsultationUrlOnTheOfficialHostWithEncodedPayload() {
		UfPortal mg = this.registry.portalOf(Uf.MG);

		URI url = mg.consultationUrl(FiscalEnvironment.PRODUCTION, "31261221414958002061650050005379711951134300|3|1");

		assertThat(url).hasToString("https://portalsped.fazenda.mg.gov.br/portalnfce/sistema/qrcode.xhtml?p="
				+ "31261221414958002061650050005379711951134300%7C3%7C1");
	}

	@Test
	void usesHomologationUrlForHomologationDocumentsWhenAvailable() {
		UfPortal sp = this.registry.portalOf(Uf.SP);

		assertThat(sp.consultationUrl(FiscalEnvironment.HOMOLOGATION, "k|3|2").getHost())
			.isEqualTo("www.homologacao.nfce.fazenda.sp.gov.br");
		assertThat(this.registry.portalOf(Uf.MG).consultationUrl(FiscalEnvironment.HOMOLOGATION, "k|3|2").getHost())
			.as("falls back to production when the UF has no separate homologation portal")
			.isEqualTo("portalsped.fazenda.mg.gov.br");
	}

	@Test
	void encodesPayloadCharactersThatCouldBreakOutOfTheQuery() {
		URI url = this.registry.portalOf(Uf.MG).consultationUrl(FiscalEnvironment.PRODUCTION, "k|3|1&evil=1#frag");

		assertThat(url.getRawQuery()).isEqualTo("p=k%7C3%7C1%26evil%3D1%23frag");
		assertThat(url.getFragment()).isNull();
	}

}
