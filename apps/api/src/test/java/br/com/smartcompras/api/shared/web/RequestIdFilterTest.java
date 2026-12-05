package br.com.smartcompras.api.shared.web;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullSource;
import org.junit.jupiter.params.provider.ValueSource;

import static org.assertj.core.api.Assertions.assertThat;

class RequestIdFilterTest {

	private static final String UUID_PATTERN = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

	@ParameterizedTest
	@ValueSource(strings = { "abc", "mobile-42.abc_XYZ", "0123456789012345678901234567890123456789012345678901234567890123" })
	void keepsWellFormedClientIds(String candidate) {
		assertThat(RequestIdFilter.resolveRequestId(candidate)).isEqualTo(candidate);
	}

	@ParameterizedTest
	@NullSource
	@ValueSource(strings = { "", " ", "has space", "crlf\r\ninjected", "ação", "<script>",
			"01234567890123456789012345678901234567890123456789012345678901234" })
	void replacesMissingOrMalformedClientIds(String candidate) {
		assertThat(RequestIdFilter.resolveRequestId(candidate)).matches(UUID_PATTERN);
	}

}
