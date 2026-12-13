# Modulok és funkcióterületek

Ez a dokumentum a NovaSwarm fő moduljainak felhasználóbarát összefoglalója. A funkciónkénti állapotot a [FEATURES.md](../FEATURES.md) tartja nyilván.

- **Mag és biztonság:** központi modell-útválasztó, titkosított Vault, append-only audit-lánc, vészleállító (`LOCKDOWN`), watchdog és biztonsági visszaállítási pontok.
- **Böngésző és csatlakozók:** beépített vezérelhető böngésző (DOM-kivonat, jelszó-maszkolás, emberi átvétel, Sentinel jóváhagyási kapu), opcionális headless (Playwright) adapter, Google Workspace szolgáltatások (read-only alapértelmezés), több-AI híd és egyedi HTTPS API-csatlakozók MCP-exporttal.
- **Automaták, konszenzus és tudástár:** összekapcsolt recept-motor, többmodelles konszenzus elemzés a központi routeren át, személyes RAG tudástár URL-/szöveg-emésztéssel, proaktív napi brief és hangparancs-értelmező.
- **Távoli elérés és telefonok:** verziózott `/api/v1` mobil API, minimális `/.well-known/novaswarm.json` felderítés, Ed25519 QR-párosítás, 4 szintű eszköz-jogosultság, biometrikus step-up, LAN → Tailscale → WireGuard → relé útvonal-lépcső és `remote doctor`.
- **Okosotthon és hálózat:** privát tartományokra korlátozott LAN-felderítés, jelenetek és eszköz-adapterek.
- **Személyes és üzemeltetési stúdiók:** napirend, pénzügyek, tanulás, média, dokumentumok, fájlmegosztás, Git/Docker/Pi-üzemeltetés és mentések.
