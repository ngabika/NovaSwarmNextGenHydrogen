# Fájlátnevezési megfeleltetés (régi név → új név)

A külső API-útvonalak változatlanok maradtak; kizárólag a fájlnevek és belső import-/komponensnevek lettek funkcionális nevekre átírva.

## Backend routerek (`server/routes/`)

| Régi név | Új név |
|---|---|
| `batch02Router.ts` | `piOpsSecurityRouter.ts` |
| `batch03Router.ts` | `agentAutomationRouter.ts` |
| `batch04Router.ts` | `smarthomeNetworkCommsRouter.ts` |
| `batch05Router.ts` | `devToolsAgendaFinanceRouter.ts` |
| `batch06Router.ts` | `learningHealthMediaRouter.ts` |
| `batch07Router.ts` | `travelFamilyBusinessRouter.ts` |
| `batch08Router.ts` | `dataDocsTestingRouter.ts` |
| `batch09Router.ts` | `autonomyCollabRouter.ts` |
| `batch10Router.ts` | `voiceFilesIntegrationsRouter.ts` |
| `universalV3Router.ts` | `nightShiftOpsRouter.ts` |
| `universalV4Router.ts` | `hardwareNetWorkbenchRouter.ts` |
| `universalV5Router.ts` | `migrationAutopilotRouter.ts` |
| `universalV6Router.ts` | `autonomyRulesLabRouter.ts` |
| `universalV7Router.ts` | `knowledgeDecisionsLabRouter.ts` |
| `universalV8Router.ts` | `agentEcosystemLabRouter.ts` |

## Backend motorok (`server/power/`)

| Régi név | Új név |
|---|---|
| `batch4OmniStudio.ts` | `workbenchStudioEngine.ts` |
| `batch5AutonomyEngine.ts` | `autonomySchedulerEngine.ts` |
| `batch6ApexEngine.ts` | `autonomyRulesEngine.ts` |
| `batch7UniverseEngine.ts` | `knowledgeOpsEngine.ts` |
| `batch8SingularityEngine.ts` | `ecosystemBlueprintsEngine.ts` |

## Frontend panelek (`src/components/`)

| Régi név | Új név |
|---|---|
| `Batch3DataCreativePanel.tsx` | `DataCreativeLabPanel.tsx` |
| `Batch3DevOpsPanel.tsx` | `DevOpsLabPanel.tsx` |
| `Batch3InfraClusterPanel.tsx` | `InfraClusterLabPanel.tsx` |
| `Batch3LifePortalPanel.tsx` | `LifePortalLabPanel.tsx` |
| `Batch4HardwareNetPanel.tsx` | `HardwareNetLabPanel.tsx` |
| `Batch4LifeAndAutopilotPanel.tsx` | `LifeAutopilotLabPanel.tsx` |
| `Batch4OmniWorkbenchPanel.tsx` | `OmniWorkbenchLabPanel.tsx` |
| `Batch5MigrationAndAutoPanel.tsx` | `MigrationAutopilotLabPanel.tsx` |
| `Batch6ApexLabPanel.tsx` | `AutonomyRulesLabPanel.tsx` |
| `Batch7UniverseLabPanel.tsx` | `KnowledgeOpsLabPanel.tsx` |
| `Batch8SingularityPanel.tsx` | `EcosystemBlueprintsLabPanel.tsx` |

## További feldarabolásra javasolt nagy fájlok (>1000 sor)

A biztonsági garanciák és a nulla viselkedésváltozás érdekében ezeket a fájlokat ebben a körben nem daraboltuk fel vakon:

- `shared/types.ts` (6143 sor) — domain típusfájlokra osztható (`types/agents.ts`, `types/network.ts`, `types/settings.ts` stb.)
- `src/featureManifest.ts` (5729 sor) — főmenünkénti manifest modulokra osztható
- `server/routes/api.ts` (5022 sor) — szekciónkénti sub-routerekre osztható (chat/threads, agents/kanban, memory/wiki, host diagnostics, email/calendar)
- `server/providers/router.ts` (3054 sor) — kulcspool/matrix, ollama selector és fallback queue modulokra bontható
- `server/state/store.ts` (2939 sor) — alapértelmezett állapot és SQLite/migráció réteg szétválasztható
