// NovaSwarm Android companion — client skeleton (v0.4.0).
//
// Honest status: this is the prepared client structure, not a store-ready
// app. It implements the contract pieces that must match the server
// (QR pairing payload parsing, Ed25519 request signing headers, biometric
// step-up gate) against docs/android.md and docs/remote-access.md.
// Building requires the Android SDK/Gradle wrapper, which CI does not run;
// the server side (/api/v1) is covered by tests/remote_access.test.ts.
package hu.novaswarm.client

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.material3.Text

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent { Text("NovaSwarm") }
    }
}
