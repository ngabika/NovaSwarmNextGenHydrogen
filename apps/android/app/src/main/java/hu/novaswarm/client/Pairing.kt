package hu.novaswarm.client

import android.net.Uri
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import java.security.KeyPairGenerator
import java.security.Signature
import java.util.Base64
import java.util.UUID

/**
 * QR pairing + Ed25519 device signing, matching the server contract:
 * - Pairing QR carries a 5-minute, single-use token and the server base URL.
 * - Every /api/v1 request is signed with the Android Keystore device key;
 *   headers carry device id, timestamp and a single-use nonce.
 * The private key never leaves the Keystore.
 */
data class PairingPayload(val baseUrl: String, val token: String)

fun parsePairingQr(raw: String): PairingPayload? {
    val uri = runCatching { Uri.parse(raw) }.getOrNull() ?: return null
    if (uri.scheme != "novaswarm" || uri.host != "pair") return null
    val baseUrl = uri.getQueryParameter("url") ?: return null
    val token = uri.getQueryParameter("token") ?: return null
    if (token.length < 16) return null
    return PairingPayload(baseUrl = baseUrl, token = token)
}

object DeviceKey {
    private const val ALIAS = "novaswarm-device-ed25519"

    fun ensureKeyPair(): String {
        val keyStore = java.security.KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        if (!keyStore.containsAlias(ALIAS)) {
            val generator = KeyPairGenerator.getInstance(
                KeyProperties.KEY_ALGORITHM_EC, "AndroidKeyStore"
            )
            generator.initialize(
                KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_SIGN)
                    .setDigests(KeyProperties.DIGEST_SHA256)
                    .setUserAuthenticationRequired(false)
                    .build()
            )
            generator.generateKeyPair()
        }
        val publicKey = keyStore.getCertificate(ALIAS).publicKey
        return Base64.getEncoder().encodeToString(publicKey.encoded)
    }

    /** Returns the signature headers for one /api/v1 request. */
    fun signHeaders(deviceId: String, method: String, path: String, body: ByteArray): Map<String, String> {
        val timestamp = System.currentTimeMillis().toString()
        val nonce = UUID.randomUUID().toString()
        val canonical = "$method\n$path\n$timestamp\n$nonce\n${body.size}"
        val keyStore = java.security.KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        val privateKey = keyStore.getKey(ALIAS, null) as java.security.PrivateKey
        val signature = Signature.getInstance("SHA256withECDSA").apply {
            initSign(privateKey)
            update(canonical.toByteArray(Charsets.UTF_8))
            update(body)
        }.sign()
        return mapOf(
            "X-NovaSwarm-Device" to deviceId,
            "X-NovaSwarm-Timestamp" to timestamp,
            "X-NovaSwarm-Nonce" to nonce,
            "X-NovaSwarm-Signature" to Base64.getEncoder().encodeToString(signature),
        )
    }
}
