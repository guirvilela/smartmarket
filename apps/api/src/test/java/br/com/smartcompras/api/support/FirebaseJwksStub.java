package br.com.smartcompras.api.support;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Date;
import java.util.List;
import java.util.Map;
import java.util.function.Consumer;

import com.github.tomakehurst.wiremock.WireMockServer;
import com.github.tomakehurst.wiremock.client.WireMock;
import com.github.tomakehurst.wiremock.core.WireMockConfiguration;
import com.nimbusds.jose.JOSEException;
import com.nimbusds.jose.JOSEObjectType;
import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.JWSSigner;
import com.nimbusds.jose.crypto.MACSigner;
import com.nimbusds.jose.crypto.RSASSASigner;
import com.nimbusds.jose.jwk.JWKSet;
import com.nimbusds.jose.jwk.KeyUse;
import com.nimbusds.jose.jwk.RSAKey;
import com.nimbusds.jose.jwk.gen.RSAKeyGenerator;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;

/**
 * Stand-in for Firebase's JWK endpoint. Serves the public half of a test RSA key through WireMock and mints
 * ID tokens with the same claim layout Firebase produces, so the real decoder and validators are exercised.
 */
public final class FirebaseJwksStub {

	public static final String PROJECT_ID = "smart-compras-test";

	public static final String ISSUER = "https://securetoken.google.com/" + PROJECT_ID;

	public static final String JWKS_PATH = "/jwks";

	private static final String TRUSTED_KEY_ID = "trusted-key-1";

	private static final String ROGUE_KEY_ID = "rogue-key-1";

	private static final int RSA_KEY_SIZE = 2048;

	private static FirebaseJwksStub sharedInstance;

	private final WireMockServer server;

	private final RSAKey trustedKey;

	private final RSAKey rogueKey;

	private FirebaseJwksStub() {
		this.trustedKey = generateKey(TRUSTED_KEY_ID);
		this.rogueKey = generateKey(ROGUE_KEY_ID);
		this.server = new WireMockServer(WireMockConfiguration.options().dynamicPort());
		this.server.start();
		this.server.stubFor(WireMock.get(WireMock.urlEqualTo(JWKS_PATH))
			.willReturn(WireMock.okJson(new JWKSet(this.trustedKey.toPublicJWK()).toString())));
		Runtime.getRuntime().addShutdownHook(new Thread(this.server::stop, "firebase-jwks-stub-shutdown"));
	}

	public static synchronized FirebaseJwksStub shared() {
		if (sharedInstance == null) {
			sharedInstance = new FirebaseJwksStub();
		}
		return sharedInstance;
	}

	public String jwkSetUri() {
		return this.server.baseUrl() + JWKS_PATH;
	}

	/**
	 * A token every validator accepts: signed with the trusted key, issued now for a one-hour lifetime.
	 */
	public String validToken() {
		return token((claims) -> {
		});
	}

	/**
	 * A token signed with the trusted key whose claims start from the valid defaults and are then adjusted.
	 */
	public String token(Consumer<JWTClaimsSet.Builder> customizer) {
		return sign(claims(customizer), this.trustedKey, TRUSTED_KEY_ID);
	}

	/**
	 * A well-formed token signed with a key the JWK set does not publish (unknown {@code kid}).
	 */
	public String tokenSignedByUnknownKey() {
		return sign(claims((claims) -> {
		}), this.rogueKey, ROGUE_KEY_ID);
	}

	/**
	 * A token using a symmetric algorithm; the decoder only accepts RS256.
	 */
	public String tokenWithSymmetricAlgorithm() {
		try {
			byte[] secret = new byte[32];
			JWSSigner signer = new MACSigner(secret);
			SignedJWT jwt = new SignedJWT(new JWSHeader.Builder(JWSAlgorithm.HS256).keyID(TRUSTED_KEY_ID).build(),
					claims((claims) -> {
					}));
			jwt.sign(signer);
			return jwt.serialize();
		}
		catch (JOSEException ex) {
			throw new IllegalStateException(ex);
		}
	}

	public static JWTClaimsSet claims(Consumer<JWTClaimsSet.Builder> customizer) {
		Instant now = Instant.now().truncatedTo(ChronoUnit.SECONDS);
		JWTClaimsSet.Builder builder = new JWTClaimsSet.Builder().issuer(ISSUER)
			.audience(PROJECT_ID)
			.subject("uid-test-user")
			.issueTime(Date.from(now))
			.expirationTime(Date.from(now.plus(1, ChronoUnit.HOURS)))
			.claim("auth_time", now.getEpochSecond())
			.claim("email", "tester@example.com")
			.claim("email_verified", true)
			.claim("firebase",
					Map.of("sign_in_provider", "password", "identities", Map.of("email", List.of("tester@example.com"))));
		customizer.accept(builder);
		return builder.build();
	}

	private static String sign(JWTClaimsSet claims, RSAKey key, String keyId) {
		try {
			SignedJWT jwt = new SignedJWT(
					new JWSHeader.Builder(JWSAlgorithm.RS256).keyID(keyId).type(JOSEObjectType.JWT).build(), claims);
			jwt.sign(new RSASSASigner(key));
			return jwt.serialize();
		}
		catch (JOSEException ex) {
			throw new IllegalStateException(ex);
		}
	}

	private static RSAKey generateKey(String keyId) {
		try {
			return new RSAKeyGenerator(RSA_KEY_SIZE).keyID(keyId)
				.keyUse(KeyUse.SIGNATURE)
				.algorithm(JWSAlgorithm.RS256)
				.generate();
		}
		catch (JOSEException ex) {
			throw new IllegalStateException(ex);
		}
	}

}
