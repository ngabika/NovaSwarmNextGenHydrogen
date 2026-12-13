# Parancssori kézikönyv (`novaswarm`)

Forráskönyvtárból minden parancs `npm run cli -- <parancs>` formában is futtatható.

| Parancs | Leírás |
|---|---|
| `novaswarm status` | Szolgáltatás- és rendszerállapot |
| `novaswarm doctor` | Egységes rendszerdiagnosztika |
| `novaswarm pair` | 5 perces, egyszer használatos Android párosítási ablak megnyitása |
| `novaswarm remote doctor` | Távoli elérés diagnosztika (CGNAT, UPnP, WireGuard, Tailscale, DDNS, relé, NTP) |
| `novaswarm remote status` | Minimális felderítési metaadatok |
| `novaswarm set-password` | Webes jelszó beállítása (interaktív vagy `--generate`) |
| `novaswarm remove-password` | Visszaállás jelszó nélküli LAN módba |
| `novaswarm reset-login-lock` | Sikertelen belépések miatti zár feloldása |
| `novaswarm autonomy-status` | Autonómia- és garanciaállapot |
| `novaswarm lockdown` / `unlock` | Vészleállítás aktiválása és feloldása |
| `novaswarm restore-security` | Biztonsági visszaállítási pont visszatöltése |
| `novaswarm backup` / `restore-backup` / `backup-test` | Titkosított mentés, visszaállítás és próba |
| `novaswarm ollama-reselect` | Helyi modell újraválasztása hardver alapján |
| `novaswarm ask "<kérdés>"` | Kérdés küldése az ágensnek |
| `novaswarm mission "<cél>"` | Küldetés indítása |
| `novaswarm security-score`, `lan-audit` | Biztonsági és hálózati ellenőrzés |
