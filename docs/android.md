# Mobilkliens bekötési előkészítés (Android)

A NovaSwarm szerveroldala és webes felülete **fel van készítve** egy későbbi Android-alkalmazás biztonságos bekötésére, a natív Android kliens előkészített helye az `apps/android/` mappa ebben a repóban; a kliens kódja még nem készült el, a szerveroldali szerződés (`/api/v1`) viszont kész és tesztelt.

## Elkészült szerveroldali alapok

- **Felderítés:** `GET /.well-known/novaswarm.json` (minimális, hitelesítés nélküli metaadatok)
- **Verziózott mobil API:** `/api/v1` (minden védett végpont Ed25519 eszköz-aláírást, időbélyeget és egyszer használatos nonce-t kér; a LAN jelszó nélküli mód nem terjed ki rá)
- **Párosítás:** 5 perces, egyszer használatos token (`novaswarm pair` vagy a webes *Rendszer > Távoli elérés és telefonok* oldal)
- **Jogosultság és step-up:** `teljes`, `operátor`, `jóváhagyó`, `megfigyelő` szerepek, biometrikus step-up kihívás-válasz és azonnali visszavonás
- **Útvonal-lépcső és diagnosztika:** LAN → Tailscale → WireGuard → E2E relé, `novaswarm remote doctor`

## Tervezett kliensoldali követelmények

- Android Keystore-ban tárolt privát eszközkulcs (nincs analitika és nyomkövető)
- `network_security_config.xml`: sima HTTP csak LAN/VPN alagúton, minden más TLS
- Alapértelmezett Google-mentes értesítés (ntfy / UnifiedPush)
- Kézi ellenőrzőlista valódi telefonhoz a `docs/remote-access.md` fájlban.

## Döntés (2026-12-14)

A mobil irány egy repóban marad: a szerveroldali mobil készenlét (párosítás, `/api/v1`, Ed25519, biometrikus step-up) a fő kódbázis része, a natív Android kliens pedig az `apps/android/` mappába kerül, amikor elkészül. Így a kliens és a szerver szerződése együtt verziózható, és a régi NovaSwarm-ról való frissítés nem igényel külön telepítési utat. A külön AI Studio projekt (NovaSwarm (Android)) ötletei — QR-párosítás, Ed25519 aláírás, biometria — ebbe a mappába költöznek át, nem külön repóba.
