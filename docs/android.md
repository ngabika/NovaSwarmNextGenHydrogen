# Mobilkliens bekötési előkészítés (Android)

A NovaSwarm szerveroldala és webes felülete **fel van készítve** egy későbbi Android-alkalmazás biztonságos bekötésére, maga a különálló Android-alkalmazás még **nem készült el** ebben a repóban.

## Elkészült szerveroldali alapok

- **Felderítés:** `GET /.well-known/novaswarm.json` (minimális, hitelesítés nélküli metaadatok)
- **Verziózott mobil API:** `/api/v1` (minden védett végpont Ed25519 eszköz-aláírást, időbélyeget és egyszer használatos nonce-t kér; a LAN jelszó nélküli mód nem terjed ki rá)
- **Párosítás:** 5 perces, egyszer használatos token (`novaswarm pair` vagy a webes *Rendszer és biztonság > Távoli elérés és telefonok* oldal)
- **Jogosultság és step-up:** `teljes`, `operátor`, `jóváhagyó`, `megfigyelő` szerepek, biometrikus step-up kihívás-válasz és azonnali visszavonás
- **Útvonal-lépcső és diagnosztika:** LAN → Tailscale → WireGuard → E2E relé, `novaswarm remote doctor`

## Tervezett kliensoldali követelmények

- Android Keystore-ban tárolt privát eszközkulcs (nincs analitika és nyomkövető)
- `network_security_config.xml`: sima HTTP csak LAN/VPN alagúton, minden más TLS
- Alapértelmezett Google-mentes értesítés (ntfy / UnifiedPush)
- Kézi ellenőrzőlista valódi telefonhoz a `docs/remote-access.md` fájlban.
