# NovaSwarm Android kliens (előkészítve)

Ez a mappa a natív Android companion kliens helye. A szerveroldali szerződés kész:

- `GET /.well-known/novaswarm.json` — felderítés
- `/api/v1` — Ed25519 eszköz-aláírás, időbélyeg, egyszer használatos nonce
- QR-párosítás 5 perces, egyszer használatos tokennel
- Szerepek: teljes / operátor / jóváhagyó / megfigyelő, biometrikus step-up

Részletek: `docs/android.md` és `docs/remote-access.md`.

Kliensoldali követelmények: Android Keystore-ban tárolt privát eszközkulcs, nincs analitika/nyomkövető, sima HTTP csak LAN/VPN alagúton, alapértelmezett Google-mentes értesítés (ntfy / UnifiedPush).
