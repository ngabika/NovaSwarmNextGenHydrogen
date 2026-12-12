# Changelog

Minden lényeges változás ebben a fájlban kerül rögzítésre.
A formátum a [Keep a Changelog](https://keepachangelog.com/hu/1.1.0/) elveit követi, a verziózás pedig a [Semantic Versioning](https://semver.org/) szerint működik.

## [0.1.0] - 2026-12-12

### Hozzáadva
- GitHub Actions CI munkafolyamat (`.github/workflows/ci.yml`) Node 22 környezettel: `npm ci`, `npm run lint`, `npm run lint:eslint`, `npm run format:check`, `npm test`, `npm run build` (titkok nélkül).
- Szétválasztott TypeScript konfigurációk: `tsconfig.base.json`, `tsconfig.server.json` (Node, DOM nélkül), `tsconfig.app.json` (React, DOM-mal) és projekt-hivatkozásos `tsconfig.json`.
- `strict: true` engedélyezve mind a szerver, mind a kliens konfigurációban.
- Prettier konfiguráció (`.prettierrc.json`, `.prettierignore`), `format:check` és `test:coverage` scriptek a `package.json`-ban.
- ESLint konfiguráció (`eslint.config.mjs`) JS/MJS fájlokra (a `typescript-eslint` TS 7.0 támogatására várva).
- Fájlnév-megfeleltetési dokumentáció (`docs/rename-map.md`).
- Kétnyelvű `README.md` és `README.hu.md` feltöltésre kész változat.
- Semleges `LICENSE` sablon (a licenc típusáról a tulajdonos dönt).

### Módosítva
- Fejlesztési hullámok szerint elnevezett routerek (`batch02Router`–`batch10Router`, `universalV3Router`–`universalV8Router`), `server/power/batch*` motorok és `src/components/Batch*Panel.tsx` komponensek átnevezve funkcionális nevekre (31 fájl, 55 hivatkozó fájl frissítve; külső API-útvonalak változatlanok).
- `server/security/safeFetch.ts`: DOM-függő `BodyInit` típus lecserélve `RequestInit['body']`-ra, hogy a szerver DOM lib nélkül forduljon.
- Egységes Prettier formázás alkalmazva a teljes TypeScript/TSX kódbázison (225 fájl).
- `src/App.tsx`: a `/api/auth/status` ellenőrzése a `/api/state` előtt fut le (nincs felesleges 401 konzolhiba), és a belépőkártya címe nem vágódik le.

### Javítva
- `tests/batch_04_smarthome_network_comms.test.ts`: a Matrix csatlakozó teszt `https://93.184.216.34` publikus IP-címre állítva a `safeFetch` DNS/SSRF védelme mellett.
- `server.ts` és `vite.config.ts`: `K_SERVICE` (Cloud Run / AI Studio) jelenléte esetén a Vite HMR automatikusan kikapcsol, megszüntetve a proxy WebSocket hibát.
