# Adatvédelmi és biztonsági hatásjegyzet

- **Helyi tárolás:** minden alapadat (SQLite, titkosított titokvault, append-only audit-lánc) a saját gépeden marad.
- **Külső adatforgalom:** csak az általad engedélyezett felhős modellszolgáltatók, Telegram- vagy egyedi csatlakozók felé megy ki adat.
- **Beépített böngésző:** minden kérés a központi SSRF-védett `safeFetch` rétegen halad át; a jelszó- és érzékeny mezők maszkolva kerülnek a naplóba.
- **Távoli elérés:** alapértelmezetten kikapcsolt. Bekapcsolva sincs nyilvános HTTP-port; csak Ed25519 aláírt eszközkulccsal fogad kéréseket.
- **Jelszó nélküli LAN-mód:** kizárólag a megbízható helyi hálózaton érvényes, sosem terjed ki a távoli `/api/v1` API-ra.
- **Érzékeny kategóriák:** az egészségügyi, pénzügyi és naplózó modulok szervezési eszközök, nem minősülnek orvosi vagy pénzügyi tanácsadásnak.
