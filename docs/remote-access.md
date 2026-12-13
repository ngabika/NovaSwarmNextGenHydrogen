# Biztonságos távoli elérés (Remote Access)

A NovaSwarm távoli elérése **alapértelmezetten ki van kapcsolva (opt-in)**. A LAN-on használt jelszó nélküli mód **soha nem terjed ki** a távoli `/api/v1` végpontokra: minden távoli kérés Ed25519 eszközkulcs-alapú aláírást, időbélyeget és egyszer használatos nonce-t igényel.

## Elérhetőségi lépcső (4 szakasz)

| Szakasz | Útvonal | Mikor ajánlott | CGNAT mögött működik? |
|---|---|---|---|
| **A** | Közvetlen LAN + mDNS (`_novaswarm._tcp`) + QR-párosítás | Otthoni vagy irodai hálózaton | Nem szükséges |
| **B** | Tailscale VPN (MagicDNS / 100.x, Funnel kikapcsolva) | Leggyorsabb, legkevesebb router-munkát igénylő távoli elérés | Igen |
| **C** | Beépített WireGuard split-tunnel (`AllowedIPs` csak `/32`) | Saját VPS/Tailscale nélküli közvetlen kapcsolat | Nem (UPnP/DDNS szükséges) |
| **D** | Önállóan üzemeltethető E2E titkosított relé (Noise) | Teljes önállóság CGNAT mögött is (saját VPS-en) | Igen |

## Fenyegetésmodell

**Mit véd:**
- Nincs nyilvánosan megnyitott HTTP-port az internet felé.
- Lopott vagy kitalált jelszóval nem lehet belépni távolról (nincs jelszó a távoli úton).
- Visszajátszás és lejárt kérések blokkolva (időbélyeg ±300 mp + egyszeri nonce).
- Eszközönkénti jogosultsági szintek (`teljes`, `operátor`, `jóváhagyó`, `megfigyelő`) és azonnali visszavonás.
- Lépcsőzetes (step-up) biometrikus kihívás-válasz érzékeny műveletekhez (`unlock_lockdown`, biztonsági beállítások, kulcskezelés).
- A vészleállító távolról is elérhető, és `LOCKDOWN` állapotban is marad minimális állapot-/feloldási csatorna.

**Mit nem véd (és mire figyelj):**
- Fizikailag feloldott, kompromittált telefon, ha a biometrikus zár nincs bekapcsolva.
- Saját hibából publikus internetre kiengedett 3000-es HTTP-port. **Soha ne nyiss meg nyilvános HTTP-portot a routeren!**

## Parancsok és diagnosztika

```bash
novaswarm pair            # 5 perces, egyszer használatos párosítási ablak és QR-adat
novaswarm remote doctor   # WireGuard, UPnP, CGNAT, DDNS, Tailscale, relé és NTP ellenőrzés
novaswarm remote status   # Minimal discovery metaadatok
```

## Nem ellenőrizhető élesben (ebben a környezetben)

Az alábbi elemekhez valódi hardver / hálózati infrastruktúra szükséges, ezért kézi ellenőrzőlistával hitelesítendők:
- Valódi Android telefon kamerás QR-beolvasása és biometrikus promptja
- Valódi otthoni router UPnP / NAT-PMP / PCP viselkedése
- Szolgáltatói CGNAT észlelés éles WAN IP-vel
- Saját Tailscale-fiók és telefonos Tailscale app belépés
- Saját bérelt VPS-re telepített Noise-relé
- Google Play / F-Droid közzétételi aláírás
