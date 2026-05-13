import { createClient } from "@libsql/client";

const url = process.env.TURSO_DATABASE_URL;
const authToken = process.env.TURSO_AUTH_TOKEN;

if (!url || !authToken) {
  console.error("Missing TURSO_DATABASE_URL or TURSO_AUTH_TOKEN");
  process.exit(1);
}

const client = createClient({ url, authToken });

const statements = [
  `CREATE TABLE IF NOT EXISTS "Project" ("id" TEXT NOT NULL PRIMARY KEY, "name" TEXT NOT NULL, "showType" TEXT NOT NULL DEFAULT 'Film', "totalShots" INTEGER NOT NULL DEFAULT 0, "numEpisodes" INTEGER NOT NULL DEFAULT 1, "vfxDensityPct" REAL NOT NULL DEFAULT 50, "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" DATETIME NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS "Script" ("id" TEXT NOT NULL PRIMARY KEY, "projectId" TEXT NOT NULL, "episodeNumber" INTEGER, "filename" TEXT NOT NULL, "storagePath" TEXT NOT NULL, "parsedAt" DATETIME, "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "Script_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project" ("id") ON DELETE CASCADE ON UPDATE CASCADE)`,
  `CREATE TABLE IF NOT EXISTS "Scene" ("id" TEXT NOT NULL PRIMARY KEY, "scriptId" TEXT NOT NULL, "sceneNumber" TEXT NOT NULL, "intExt" TEXT NOT NULL DEFAULT 'INT', "location" TEXT NOT NULL, "timeOfDay" TEXT NOT NULL DEFAULT 'DAY', "description" TEXT NOT NULL, "vfxSummary" TEXT, "isVfxScene" INTEGER NOT NULL DEFAULT 0, "keywords" TEXT NOT NULL DEFAULT '[]', "bucket" TEXT, "pageCount" REAL NOT NULL DEFAULT 1.0, CONSTRAINT "Scene_scriptId_fkey" FOREIGN KEY ("scriptId") REFERENCES "Script" ("id") ON DELETE CASCADE ON UPDATE CASCADE)`,
  `CREATE TABLE IF NOT EXISTS "VfxAsset" ("id" TEXT NOT NULL PRIMARY KEY, "projectId" TEXT NOT NULL, "name" TEXT NOT NULL, "assetType" TEXT NOT NULL DEFAULT 'OTHER', "estimatedBuildCost" REAL NOT NULL DEFAULT 0, CONSTRAINT "VfxAsset_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project" ("id") ON DELETE CASCADE ON UPDATE CASCADE)`,
  `CREATE TABLE IF NOT EXISTS "Shot" ("id" TEXT NOT NULL PRIMARY KEY, "sceneId" TEXT NOT NULL, "projectId" TEXT NOT NULL, "bucket" TEXT NOT NULL DEFAULT 'MEDIUM', "description" TEXT NOT NULL DEFAULT '', CONSTRAINT "Shot_sceneId_fkey" FOREIGN KEY ("sceneId") REFERENCES "Scene" ("id") ON DELETE CASCADE ON UPDATE CASCADE)`,
  `CREATE TABLE IF NOT EXISTS "BudgetScenario" ("id" TEXT NOT NULL PRIMARY KEY, "projectId" TEXT NOT NULL, "name" TEXT NOT NULL, "type" TEXT NOT NULL DEFAULT 'ballpark', "assetPct" REAL NOT NULL DEFAULT 15, "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" DATETIME NOT NULL, CONSTRAINT "BudgetScenario_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project" ("id") ON DELETE CASCADE ON UPDATE CASCADE)`,
  `CREATE TABLE IF NOT EXISTS "EpisodeConfig" ("id" TEXT NOT NULL PRIMARY KEY, "scenarioId" TEXT NOT NULL, "episode" INTEGER NOT NULL, "shotsOverride" INTEGER, "adjustPct" INTEGER NOT NULL DEFAULT 0, CONSTRAINT "EpisodeConfig_scenarioId_fkey" FOREIGN KEY ("scenarioId") REFERENCES "BudgetScenario" ("id") ON DELETE CASCADE ON UPDATE CASCADE)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "EpisodeConfig_scenarioId_episode_key" ON "EpisodeConfig"("scenarioId", "episode")`,
  `CREATE TABLE IF NOT EXISTS "BucketAllocation" ("id" TEXT NOT NULL PRIMARY KEY, "scenarioId" TEXT NOT NULL, "bucket" TEXT NOT NULL, "unitCost" REAL NOT NULL DEFAULT 0, "customUnitCost" REAL, "region" TEXT NOT NULL DEFAULT 'london', "label" TEXT, "description" TEXT, CONSTRAINT "BucketAllocation_scenarioId_fkey" FOREIGN KEY ("scenarioId") REFERENCES "BudgetScenario" ("id") ON DELETE CASCADE ON UPDATE CASCADE)`,
  `CREATE TABLE IF NOT EXISTS "CostProfile" ("id" TEXT NOT NULL PRIMARY KEY, "name" TEXT NOT NULL, "region" TEXT NOT NULL, "bucket" TEXT NOT NULL, "unitCost" REAL NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS "CrewRoster" ("id" TEXT NOT NULL PRIMARY KEY, "scenarioId" TEXT NOT NULL, "role" TEXT NOT NULL, "ratePerWeek" REAL NOT NULL DEFAULT 0, "phase" TEXT NOT NULL DEFAULT 'all', "weeks" REAL NOT NULL DEFAULT 0, CONSTRAINT "CrewRoster_scenarioId_fkey" FOREIGN KEY ("scenarioId") REFERENCES "BudgetScenario" ("id") ON DELETE CASCADE ON UPDATE CASCADE)`,
  `CREATE TABLE IF NOT EXISTS "ProductionCalendar" ("id" TEXT NOT NULL PRIMARY KEY, "scenarioId" TEXT UNIQUE NOT NULL, "prepWeeks" REAL NOT NULL DEFAULT 0, "shootWeeks" REAL NOT NULL DEFAULT 0, "postWeeks" REAL NOT NULL DEFAULT 0, CONSTRAINT "ProductionCalendar_scenarioId_fkey" FOREIGN KEY ("scenarioId") REFERENCES "BudgetScenario" ("id") ON DELETE CASCADE ON UPDATE CASCADE)`,
  `CREATE TABLE IF NOT EXISTS "OverheadConfig" ("id" TEXT NOT NULL PRIMARY KEY, "scenarioId" TEXT UNIQUE NOT NULL, "fringePct" REAL NOT NULL DEFAULT 12, "kitPct" REAL NOT NULL DEFAULT 3, "travelPct" REAL NOT NULL DEFAULT 5, "miscPct" REAL NOT NULL DEFAULT 2, CONSTRAINT "OverheadConfig_scenarioId_fkey" FOREIGN KEY ("scenarioId") REFERENCES "BudgetScenario" ("id") ON DELETE CASCADE ON UPDATE CASCADE)`,
  `CREATE TABLE IF NOT EXISTS "TaxIncentive" ("id" TEXT NOT NULL PRIMARY KEY, "scenarioId" TEXT NOT NULL, "region" TEXT NOT NULL, "ratePct" REAL NOT NULL DEFAULT 0, CONSTRAINT "TaxIncentive_scenarioId_fkey" FOREIGN KEY ("scenarioId") REFERENCES "BudgetScenario" ("id") ON DELETE CASCADE ON UPDATE CASCADE)`,
  `CREATE TABLE IF NOT EXISTS "AdditionalSpend" ("id" TEXT NOT NULL PRIMARY KEY, "scenarioId" TEXT NOT NULL, "label" TEXT NOT NULL, "amount" REAL NOT NULL DEFAULT 0, CONSTRAINT "AdditionalSpend_scenarioId_fkey" FOREIGN KEY ("scenarioId") REFERENCES "BudgetScenario" ("id") ON DELETE CASCADE ON UPDATE CASCADE)`,
];

for (const sql of statements) {
  await client.execute(sql);
  console.log("OK:", sql.slice(0, 60) + "...");
}

console.log("\nDone — all tables created in Turso.");
client.close();
