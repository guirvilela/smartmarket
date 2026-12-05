package br.com.smartcompras.api.fiscal.web;

import br.com.smartcompras.api.support.ApiIntegrationTest;
import br.com.smartcompras.api.support.FirebaseJwksStub;
import org.junit.jupiter.api.Test;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

import static org.assertj.core.api.Assertions.assertThat;

@ApiIntegrationTest
class FiscalControllerIntegrationTest {

	private static final String INSPECT = "/api/v1/fiscal/qr-codes/inspect";

	private static final String MG_QR = "https://portalsped.fazenda.mg.gov.br/portalnfce/sistema/qrcode.xhtml?p="
			+ "31261221414958002061650050005379711951134300%7C3%7C1";

	private static final FirebaseJwksStub JWKS = FirebaseJwksStub.shared();

	@Autowired
	private MockMvcTester mvc;

	@Test
	void inspectsARealMinasGeraisQrCode() {
		MvcTestResult result = post("{\"content\":\"" + MG_QR + "\"}");

		assertThat(result).hasStatusOk().hasContentTypeCompatibleWith(MediaType.APPLICATION_JSON);
		assertThat(result).bodyJson().extractingPath("$.document.accessKey").isEqualTo("31261221414958002061650050005379711951134300");
		assertThat(result).bodyJson().extractingPath("$.document.uf").isEqualTo("MG");
		assertThat(result).bodyJson().extractingPath("$.document.issuedIn").isEqualTo("2026-12");
		assertThat(result).bodyJson().extractingPath("$.document.issuerDocument").isEqualTo("21414958002061");
		assertThat(result).bodyJson().extractingPath("$.document.qrCodeVersion").isEqualTo(3);
		assertThat(result).bodyJson().extractingPath("$.document.environment").isEqualTo("PRODUCTION");
		assertThat(result).bodyJson().extractingPath("$.document.emissionMode").isEqualTo("ONLINE");
		assertThat(result).bodyJson().doesNotHavePath("$.document.totalAmount");
		assertThat(result).bodyJson().extractingPath("$.consultation.portalUrl").isEqualTo(MG_QR);
		assertThat(result).bodyJson().extractingPath("$.consultation.qrCodeHostRecognized").isEqualTo(true);
		assertThat(result).bodyJson().extractingPath("$.consultation.importMethods").asArray()
			.containsExactly("ASSISTED_WEBVIEW", "XML_UPLOAD", "MANUAL");
	}

	@Test
	void unknownHostIsReportedButTheOfficialPortalIsStillReturned() {
		String qr = "https://evil.example/qrcode?p=31261221414958002061650050005379711951134300%7C3%7C1";

		MvcTestResult result = post("{\"content\":\"" + qr + "\"}");

		assertThat(result).hasStatusOk();
		assertThat(result).bodyJson().extractingPath("$.consultation.qrCodeHostRecognized").isEqualTo(false);
		assertThat(result).bodyJson().extractingPath("$.consultation.portalUrl").asString().startsWith("https://portalsped.fazenda.mg.gov.br/");
	}

	@Test
	void invalidQrCodeIsABadRequestProblemWithACode() {
		MvcTestResult result = post("{\"content\":\"https://example.com/produto?id=42\"}");

		assertThat(result).hasStatus(HttpStatus.BAD_REQUEST).hasContentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON);
		assertThat(result).bodyJson().extractingPath("$.code").isEqualTo("QR_CODE_LAYOUT");
		assertThat(result).bodyJson().extractingPath("$.detail").isEqualTo("Este QR Code não parece ser de uma NFC-e.");
		assertThat(result).bodyJson().extractingPath("$.requestId").asString().isNotBlank();
	}

	@Test
	void wrongCheckDigitIsReportedWithTheAccessKeyCode() {
		MvcTestResult result = post("{\"content\":\"31261221414958002061650050005379711951134307|3|1\"}");

		assertThat(result).hasStatus(HttpStatus.BAD_REQUEST);
		assertThat(result).bodyJson().extractingPath("$.code").isEqualTo("ACCESS_KEY_CHECK_DIGIT");
	}

	@Test
	void blankContentFailsBeanValidationInPortuguese() {
		MvcTestResult result = post("{\"content\":\"   \"}");

		assertThat(result).hasStatus(HttpStatus.BAD_REQUEST).hasContentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON);
		assertThat(result).bodyJson().extractingPath("$.code").isEqualTo("VALIDATION_FAILED");
		assertThat(result).bodyJson().extractingPath("$.detail").isEqualTo("Alguns campos estão inválidos. Verifique os dados e tente de novo.");
		assertThat(result).bodyJson().extractingPath("$.errors[0].field").isEqualTo("content");
		assertThat(result).bodyJson().extractingPath("$.errors[0].message").isEqualTo("informe o conteúdo do QR Code");
	}

	@Test
	void malformedJsonIsReportedWithoutParserDetails() {
		MvcTestResult result = post("{\"content\": ");

		assertThat(result).hasStatus(HttpStatus.BAD_REQUEST);
		assertThat(result).bodyJson().extractingPath("$.code").isEqualTo("MALFORMED_REQUEST");
		assertThat(result).bodyJson().extractingPath("$.detail").isEqualTo("Não foi possível ler o conteúdo enviado.");
	}

	@Test
	void requiresAuthentication() {
		assertThat(this.mvc.post().uri(INSPECT).contentType(MediaType.APPLICATION_JSON).content("{\"content\":\"x\"}"))
			.hasStatus(HttpStatus.UNAUTHORIZED);
	}

	private MvcTestResult post(String body) {
		return this.mvc.post()
			.uri(INSPECT)
			.header(HttpHeaders.AUTHORIZATION, "Bearer " + JWKS.validToken())
			.contentType(MediaType.APPLICATION_JSON)
			.content(body)
			.exchange();
	}

}
