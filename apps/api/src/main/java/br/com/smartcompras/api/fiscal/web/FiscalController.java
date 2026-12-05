package br.com.smartcompras.api.fiscal.web;

import br.com.smartcompras.api.fiscal.NfceQrCode;
import br.com.smartcompras.api.fiscal.NfceQrCodeParser;
import br.com.smartcompras.api.fiscal.portal.UfPortal;
import br.com.smartcompras.api.fiscal.portal.UfPortalRegistry;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;

import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping(path = "/api/v1/fiscal", produces = MediaType.APPLICATION_JSON_VALUE)
@Tag(name = "Fiscal")
class FiscalController {

	private final NfceQrCodeParser qrCodeParser;

	private final UfPortalRegistry portalRegistry;

	FiscalController(NfceQrCodeParser qrCodeParser, UfPortalRegistry portalRegistry) {
		this.qrCodeParser = qrCodeParser;
		this.portalRegistry = portalRegistry;
	}

	@PostMapping(path = "/qr-codes/inspect", consumes = MediaType.APPLICATION_JSON_VALUE)
	@Operation(summary = "Interpreta o QR Code de uma NFC-e",
			description = "Valida a chave de acesso (dígito verificador), identifica versão do leiaute, ambiente e "
					+ "contingência, e devolve a URL oficial do portal da UF e as formas de importação disponíveis. "
					+ "Nada é consultado na SEFAZ nem armazenado.")
	@ApiResponse(responseCode = "200", description = "QR Code válido")
	@ApiResponse(responseCode = "400", description = "QR Code inválido; o campo code do problema identifica o motivo")
	QrCodeInspectionResponse inspect(@Valid @RequestBody QrCodeInspectionRequest request) {
		NfceQrCode qrCode = this.qrCodeParser.parse(request.content());
		UfPortal portal = this.portalRegistry.portalOf(qrCode.accessKey().uf());
		return QrCodeInspectionResponse.of(qrCode, portal);
	}

}
