package br.com.smartcompras.api.fiscal;

import java.math.BigDecimal;

import br.com.smartcompras.api.fiscal.NfceQrCode.RecipientIdType;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.params.provider.ValueSource;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class NfceQrCodeParserTest {

	static final String MG_V3_URL = "https://portalsped.fazenda.mg.gov.br/portalnfce/sistema/qrcode.xhtml?p="
			+ "31261221414958002061650050005379711951134300%7C3%7C1";

	static final String MANUAL_KEY = AccessKeyTest.MANUAL_KEY;

	static final String HASH = "4615A93BB0D7C4E780F8D30EE77EDD5BA55C7D66";

	static final String DIGEST_HEX = "797a4759685578312f5859597a6b7357422b6650523351633530633d";

	private final NfceQrCodeParser parser = new NfceQrCodeParser();

	@Test
	void parsesVersion3OnlineFromTheRealMinasGeraisQrCode() {
		NfceQrCode qrCode = this.parser.parse(MG_V3_URL);

		assertThat(qrCode.accessKey().value()).isEqualTo(AccessKeyTest.REAL_KEY);
		assertThat(qrCode.version()).isEqualTo(3);
		assertThat(qrCode.environment()).isEqualTo(FiscalEnvironment.PRODUCTION);
		assertThat(qrCode.emissionMode()).isEqualTo(EmissionMode.ONLINE);
		assertThat(qrCode.sourceHost()).isEqualTo("portalsped.fazenda.mg.gov.br");
		assertThat(qrCode.payload()).isEqualTo("31261221414958002061650050005379711951134300|3|1");
		assertThat(qrCode.contingency()).isNull();
	}

	@Test
	void acceptsRawPipesAndBarePayload() {
		String url = "http://www.sefazexemplo.gov.br/nfce/qrcode?p=" + AccessKeyTest.REAL_KEY + "|3|1";
		assertThat(this.parser.parse(url).payload()).isEqualTo(AccessKeyTest.REAL_KEY + "|3|1");

		NfceQrCode bare = this.parser.parse("  " + AccessKeyTest.REAL_KEY + "|3|2 ");
		assertThat(bare.sourceHost()).isNull();
		assertThat(bare.environment()).isEqualTo(FiscalEnvironment.HOMOLOGATION);
	}

	@Test
	void parsesVersion2OnlineFromTheManualExample() {
		String url = "http://www.sefazexemplo.gov.br/nfce/qrcode?p=" + MANUAL_KEY + "|2|1|1|" + HASH;

		NfceQrCode qrCode = this.parser.parse(url);

		assertThat(qrCode.version()).isEqualTo(2);
		assertThat(qrCode.emissionMode()).isEqualTo(EmissionMode.ONLINE);
		assertThat(qrCode.sourceHost()).isEqualTo("www.sefazexemplo.gov.br");
		assertThat(qrCode.contingency()).isNull();
	}

	@Test
	void parsesVersion2OfflineContingencyFromTheManualExample() {
		String url = "http://www.sefazexemplo.gov.br/nfce/qrcode?p=" + MANUAL_KEY + "|2|1|02|60.90|" + DIGEST_HEX + "|1|" + HASH;

		NfceQrCode qrCode = this.parser.parse(url);

		assertThat(qrCode.emissionMode()).isEqualTo(EmissionMode.OFFLINE_CONTINGENCY);
		assertThat(qrCode.contingency()).isNotNull();
		assertThat(qrCode.contingency().emissionDay()).isEqualTo(2);
		assertThat(qrCode.contingency().totalAmount()).isEqualByComparingTo(new BigDecimal("60.90"));
		assertThat(qrCode.contingency().digestValueHex()).isEqualTo(DIGEST_HEX);
		assertThat(qrCode.contingency().cscId()).isEqualTo("1");
		assertThat(qrCode.contingency().hash()).isEqualTo(HASH);
		assertThat(qrCode.contingency().signature()).isNull();
	}

	@Test
	void parsesVersion3OfflineContingencyWithRecipient() {
		String signature = "ZZSKiypy7fkg22MUv6TUh71EI+wLYWr/fUHJy3PyWnL7d5mzEqtxu6bVbhE7AeNiDTirh1u9gVfC2Hw+Lsno2XNL5FRUc5NcuMTT2hA6E9HY=";
		String url = "https://www.sefazexemplo.gov.br/nfce/qrcode?p=" + MANUAL_KEY + "|3|1|02|60.90|2|12345678909|" + signature;

		NfceQrCode qrCode = this.parser.parse(url);

		assertThat(qrCode.version()).isEqualTo(3);
		assertThat(qrCode.emissionMode()).isEqualTo(EmissionMode.OFFLINE_CONTINGENCY);
		assertThat(qrCode.contingency()).isNotNull();
		assertThat(qrCode.contingency().recipientIdType()).isEqualTo(RecipientIdType.CPF);
		assertThat(qrCode.contingency().recipientId()).isEqualTo("12345678909");
		assertThat(qrCode.contingency().signature()).isEqualTo(signature);
		assertThat(qrCode.contingency().digestValueHex()).isNull();
	}

	@Test
	void parsesVersion3OfflineContingencyWithoutRecipient() {
		String url = "https://www.sefazexemplo.gov.br/nfce/qrcode?p=" + MANUAL_KEY + "|3|1|02|60.90|||QUJDREVGR0hJSktMTU5PUFFSU1RVVldYWVo=";

		NfceQrCode qrCode = this.parser.parse(url);

		assertThat(qrCode.contingency()).isNotNull();
		assertThat(qrCode.contingency().recipientIdType()).isNull();
		assertThat(qrCode.contingency().recipientId()).isNull();
	}

	@Test
	void rejectsLegacyVersion1Layout() {
		String url = "http://www.sefazexemplo.gov.br/nfce/qrcode?chNFe=" + MANUAL_KEY + "&nVersao=100&tpAmb=1&cDest=&dhEmi=3230&vNF=60.90";
		assertThatThrownBy(() -> this.parser.parse(url)).isInstanceOf(InvalidQrCodeException.class)
			.extracting("code")
			.isEqualTo(FiscalErrorCodes.QR_CODE_VERSION_UNSUPPORTED);
	}

	@Test
	void rejectsNfeModel55() {
		String nfeKey = "3126122141495800206155005000537971195113430";
		String key = nfeKey + AccessKey.checkDigitFor(nfeKey);
		assertThatThrownBy(() -> this.parser.parse(key + "|3|1")).isInstanceOf(InvalidQrCodeException.class)
			.extracting("code")
			.isEqualTo(FiscalErrorCodes.QR_CODE_NOT_NFCE);
	}

	@ParameterizedTest
	@NullAndEmptySource
	@ValueSource(strings = { "   " })
	void rejectsEmptyContent(String content) {
		assertThatThrownBy(() -> this.parser.parse(content)).isInstanceOf(InvalidQrCodeException.class)
			.extracting("code")
			.isEqualTo(FiscalErrorCodes.QR_CODE_EMPTY);
	}

	@ParameterizedTest
	@CsvSource(delimiter = '~', value = {
			"https://example.com/produto?id=42~ QR_CODE_LAYOUT",
			"WIFI:T:WPA;S:mercado;P:senha;;~ QR_CODE_LAYOUT",
			"31261221414958002061650050005379711951134300|4|1~ QR_CODE_VERSION_UNSUPPORTED",
			"31261221414958002061650050005379711951134300|3|9~ QR_CODE_ENVIRONMENT",
			"31261221414958002061650050005379711951134300|3|1|02~ QR_CODE_LAYOUT",
			"31261221414958002061650050005379711951134300|2|1|1~ QR_CODE_LAYOUT",
			"31261221414958002061650050005379711951134300|2|1|1|nothex~ QR_CODE_FIELD",
			"31261221414958002061650050005379711951134300|3|1|32|60.90|||QUJDREVGR0hJSktMTU5PUFFSU1RVVldYWVo=~ QR_CODE_FIELD",
			"31261221414958002061650050005379711951134300|3|1|02|60,90|||QUJDREVGR0hJSktMTU5PUFFSU1RVVldYWVo=~ QR_CODE_FIELD",
			"31261221414958002061650050005379711951134300|3|1|02|60.90|7|123|QUJDREVGR0hJSktMTU5PUFFSU1RVVldYWVo=~ QR_CODE_FIELD",
			"31261221414958002061650050005379711951134307|3|1~ ACCESS_KEY_CHECK_DIGIT" })
	void rejectsMalformedContent(String content, String expectedCode) {
		assertThatThrownBy(() -> this.parser.parse(content)).isInstanceOf(br.com.smartcompras.api.shared.error.InvalidInputException.class)
			.extracting("code")
			.isEqualTo(expectedCode);
	}

	@Test
	void rejectsOversizedContent() {
		String content = AccessKeyTest.REAL_KEY + "|3|1|" + "A".repeat(NfceQrCodeParser.MAX_CONTENT_LENGTH);
		assertThatThrownBy(() -> this.parser.parse(content)).isInstanceOf(InvalidQrCodeException.class)
			.extracting("code")
			.isEqualTo(FiscalErrorCodes.QR_CODE_LAYOUT);
	}

	@Test
	void ignoresUserInfoAndPortWhenExtractingTheHost() {
		String url = "https://user@Portal.Example.GOV.br:8443/nfce/qrcode?x=1&P=" + AccessKeyTest.REAL_KEY + "%7C3%7C1";
		assertThat(this.parser.parse(url).sourceHost()).isEqualTo("portal.example.gov.br");
	}

}
