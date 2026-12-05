package br.com.smartcompras.api.fiscal;

import java.time.YearMonth;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class AccessKeyTest {

	/** Real NFC-e issued in Varginha-MG (PoC document). */
	static final String REAL_KEY = "31261221414958002061650050005379711951134300";

	/** Example from the DANFE NFC-e manual (v6.0, section 4.3.6) with its check digit corrected: the published
	 * hypothetical key ends in 4, but modulo 11 over its first 43 digits yields 8. */
	static final String MANUAL_KEY = "28170800156225000131650110000151341562040828";

	@Test
	void parsesEveryFieldOfARealKey() {
		AccessKey key = AccessKey.parse(REAL_KEY);

		assertThat(key.uf()).isEqualTo(Uf.MG);
		assertThat(key.issuedIn()).isEqualTo(YearMonth.of(2026, 12));
		assertThat(key.issuerDocument()).isEqualTo("21414958002061");
		assertThat(key.model()).isEqualTo("65");
		assertThat(key.isNfce()).isTrue();
		assertThat(key.series()).isEqualTo(5);
		assertThat(key.number()).isEqualTo(537971L);
		assertThat(key.emissionType()).isEqualTo(1);
		assertThat(key.numericCode()).isEqualTo("95113430");
		assertThat(key.checkDigit()).isZero();
		assertThat(key.formatted()).isEqualTo("3126 1221 4149 5800 2061 6500 5000 5379 7119 5113 4300");
		assertThat(key).hasToString(REAL_KEY);
	}

	@Test
	void acceptsTheManualExampleKey() {
		AccessKey key = AccessKey.parse(MANUAL_KEY);
		assertThat(key.uf()).isEqualTo(Uf.SE);
		assertThat(key.issuedIn()).isEqualTo(YearMonth.of(2017, 8));
		assertThat(key.checkDigit()).isEqualTo(8);
	}

	@Test
	void ignoresSeparatorsUsedInFormattedKeys() {
		assertThat(AccessKey.parse("3126 1221 4149 5800 2061 6500 5000 5379 7119 5113 4300").value()).isEqualTo(REAL_KEY);
		assertThat(AccessKey.parse("3126.1221.4149.5800.2061.6500.5000.5379.7119.5113.4300").value()).isEqualTo(REAL_KEY);
	}

	@ParameterizedTest
	@CsvSource({ "3126122141495800206165005000537971195113430, 0", "2817080015622500013165011000015134156204082, 8" })
	void computesModulo11CheckDigit(String first43, int expected) {
		assertThat(AccessKey.checkDigitFor(first43)).isEqualTo(expected);
	}

	@Test
	void checkDigitMapsRemaindersZeroAndOneToZero() {
		// Weighted sum of 43 zeros is 0 -> remainder 0 -> DV 0
		assertThat(AccessKey.checkDigitFor("0".repeat(43))).isZero();
	}

	@Test
	void rejectsWrongCheckDigit() {
		String tampered = REAL_KEY.substring(0, 43) + "7";
		assertThatThrownBy(() -> AccessKey.parse(tampered)).isInstanceOf(InvalidAccessKeyException.class)
			.extracting("code")
			.isEqualTo(FiscalErrorCodes.ACCESS_KEY_CHECK_DIGIT);
	}

	@Test
	void rejectsSingleDigitTypo() {
		String typo = REAL_KEY.substring(0, 30) + "8" + REAL_KEY.substring(31);
		assertThatThrownBy(() -> AccessKey.parse(typo)).isInstanceOf(InvalidAccessKeyException.class);
	}

	@ParameterizedTest
	@CsvSource({ "'', ACCESS_KEY_FORMAT", "'1234', ACCESS_KEY_FORMAT", "'3126122141495800206165005000537971195113430X', ACCESS_KEY_FORMAT",
			"'99261221414958002061650050005379711951134304', ACCESS_KEY_UF",
			"'31261321414958002061650050005379711951134300', ACCESS_KEY_MONTH",
			"'31261221414958002061990050005379711951134300', ACCESS_KEY_MODEL" })
	void rejectsStructurallyInvalidKeys(String raw, String expectedCode) {
		assertThatThrownBy(() -> AccessKey.parse(raw)).isInstanceOf(InvalidAccessKeyException.class)
			.extracting("code")
			.isEqualTo(expectedCode);
	}

	@Test
	void rejectsNull() {
		assertThatThrownBy(() -> AccessKey.parse(null)).isInstanceOf(InvalidAccessKeyException.class);
	}

}
