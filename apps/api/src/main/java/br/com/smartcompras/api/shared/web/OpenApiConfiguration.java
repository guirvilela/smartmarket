package br.com.smartcompras.api.shared.web;

import io.swagger.v3.oas.models.Components;
import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.security.SecurityRequirement;
import io.swagger.v3.oas.models.security.SecurityScheme;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration(proxyBeanMethods = false)
@ConditionalOnProperty(name = "springdoc.api-docs.enabled", havingValue = "true")
class OpenApiConfiguration {

	static final String BEARER_SCHEME = "supabaseAccessToken";

	@Bean
	OpenAPI smartComprasOpenApi() {
		SecurityScheme bearer = new SecurityScheme().type(SecurityScheme.Type.HTTP)
			.scheme("bearer")
			.bearerFormat("JWT")
			.description("Firebase ID token (Authorization: Bearer <token>)");
		return new OpenAPI()
			.info(new Info().title("Smart Compras API")
				.version("v1")
				.description("Importação de NFC-e, catálogo de produtos, histórico de preços e listas de compras."))
			.components(new Components().addSecuritySchemes(BEARER_SCHEME, bearer))
			.addSecurityItem(new SecurityRequirement().addList(BEARER_SCHEME));
	}

}
