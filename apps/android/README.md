# NovaSwarm Android kliens (váz, v0.4.0)

A kliens váza a repóban van (`app/src/main/java/hu/novaswarm/client/`):
MainActivity, QR-párosítás feldolgozás, eszközkulcs-aláírás fejlécek,
biometrikus step-up kapu. Őszintén: ez még nem boltkész app, a fordításhoz
Android SDK/Gradle kell, a CI nem futtatja. A szerveroldali szerződés
(`/api/v1`, párosítás, Ed25519, nonce) kész és tesztelt
(`tests/remote_access.test.ts`). Az Android Keystore Ed25519 támogatása
készülékfüggő; ahol nincs, a kliensnek ezt jeleznie kell, nem csendben
más algoritmusra váltania.

Ez a mappa a natív Android companion kliens helye. A szerveroldali szerződés kész:

- `GET /.well-known/novaswarm.json` — felderítés
- `/api/v1` — Ed25519 eszköz-aláírás, időbélyeg, egyszer használatos nonce
- QR-párosítás 5 perces, egyszer használatos tokennel
- Szerepek: teljes / operátor / jóváhagyó / megfigyelő, biometrikus step-up

Részletek: `docs/android.md` és `docs/remote-access.md`.

Kliensoldali követelmények: Android Keystore-ban tárolt privát eszközkulcs, nincs analitika/nyomkövető, sima HTTP csak LAN/VPN alagúton, alapértelmezett Google-mentes értesítés (ntfy / UnifiedPush).
