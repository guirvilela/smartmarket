package br.com.smartcompras.api.fiscal.web;

import java.math.BigDecimal;
import java.net.URI;
import java.time.YearMonth;
import java.util.List;

import br.com.smartcompras.api.fiscal.EmissionMode;
import br.com.smartcompras.api.fiscal.FiscalEnvironment;
import br.com.smartcompras.api.fiscal.NfceQrCode;
import br.com.smartcompras.api.fiscal.Uf;
import br.com.smartcompras.api.fiscal.portal.ImportMethod;
import br.com.smartcompras.api.fiscal.portal.UfPortal;
import io.swagger.v3.oas.annotations.media.Schema;

import org.jspecify.annotations.Nullable;

@Schema(description = "Dados extraídos do QR Code e como o app pode importar a nota.")
record QrCodeInspectionResponse(Document document, Consultation consultation) {

	static QrCodeInspectionResponse of(NfceQrCode qrCode, UfPortal portal) {
		NfceQrCode.Contingency contingency = qrCode.contingency();
		Document document = new Document(qrCode.accessKey().value(), qrCode.accessKey().formatted(),
				qrCode.accessKey().uf(), qrCode.accessKey().issuedIn(), qrCode.accessKey().issuerDocument(),
				qrCode.accessKey().series(), qrCode.accessKey().number(), qrCode.version(), qrCode.environment(),
				qrCode.emissionMode(), (contingency != null) ? contingency.emissionDay() : null,
				(contingency != null) ? contingency.totalAmount() : null);
		Consultation consultation = new Consultation(portal.consultationUrl(qrCode.environment(), qrCode.payload()),
				portal.recognizes(qrCode.sourceHost()), portal.importMethods());
		return new QrCodeInspectionResponse(document, consultation);
	}

	@Schema(description = "Identificação da NFC-e, derivada da chave de acesso.")
	record Document(@Schema(description = "Chave de acesso, 44 dígitos") String accessKey,
			@Schema(description = "Chave em grupos de 4 dígitos, como impressa") String accessKeyFormatted, Uf uf,
			@Schema(description = "Ano e mês de emissão (AAMM da chave)", type = "string", example = "2026-12") YearMonth issuedIn,
			@Schema(description = "CNPJ do emitente (14 dígitos)") String issuerDocument, int series, long number,
			@Schema(description = "Versão do leiaute do QR Code: 2 ou 3") int qrCodeVersion, FiscalEnvironment environment,
			EmissionMode emissionMode,
			@Schema(description = "Dia de emissão, só em contingência offline") @Nullable Integer emissionDay,
			@Schema(description = "Valor total da nota, só em contingência offline") @Nullable BigDecimal totalAmount) {
	}

	@Schema(description = "Como consultar e importar a nota.")
	record Consultation(
			@Schema(description = "URL oficial do portal da UF com o parâmetro p; é a única URL que o app deve abrir") URI portalUrl,
			@Schema(description = "Se o endereço impresso no QR Code pertence a um portal conhecido da UF") boolean qrCodeHostRecognized,
			@Schema(description = "Formas de importação disponíveis, da mais conveniente para a menos") List<ImportMethod> importMethods) {
	}

}
