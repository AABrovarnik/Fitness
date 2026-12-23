import assert from "node:assert/strict";
import fs from "node:fs";
import { DatabaseSync } from "node:sqlite";

const databasePath = process.env.DB_PATH;
if (!databasePath) throw new Error("Set DB_PATH to the synthetic SQLite file to verify.");
if (!fs.existsSync(databasePath)) throw new Error(`Synthetic database not found: ${databasePath}`);

const db = new DatabaseSync(databasePath, { readOnly: true });
const count = (table: string) => (db.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get() as { count: number }).count;
const counts = Object.fromEntries(["users", "client_profiles", "trainers", "membership_types", "memberships", "equipment", "visits", "training_logs", "equipment_usage", "schedule_events"].map((table) => [table, count(table)]));
const integrityCheck = db.prepare(`PRAGMA integrity_check`).get() as { integrity_check: string };
assert.equal(integrityCheck.integrity_check, "ok", "SQLite integrity check");

assert.deepEqual(counts, {
  users: 4,
  client_profiles: 4,
  trainers: 3,
  membership_types: 3,
  memberships: 4,
  equipment: 5,
  visits: 20,
  training_logs: 20,
  equipment_usage: 40,
  schedule_events: 4
});

const foreignKeyErrors = db.prepare(`PRAGMA foreign_key_check`).all();
assert.equal(foreignKeyErrors.length, 0, "foreign key violations");

const orphanVisits = db.prepare(`
  SELECT COUNT(*) AS count
  FROM visits v
  LEFT JOIN memberships m ON m.client_id = v.client_id
  WHERE m.id IS NULL OR v.visited_at < m.starts_at OR v.visited_at > m.ends_at
`).get() as { count: number };
assert.equal(orphanVisits.count, 0, "visits outside a matching membership period");

const unmatchedTrainingLogs = db.prepare(`
  SELECT COUNT(*) AS count
  FROM training_logs l
  WHERE NOT EXISTS (
    SELECT 1 FROM visits v WHERE v.client_id = l.client_id AND substr(v.visited_at, 1, 10) = l.log_date
  )
`).get() as { count: number };
assert.equal(unmatchedTrainingLogs.count, 0, "training logs without a visit on the same date");

const badVisitUsage = db.prepare(`
  SELECT COUNT(*) AS count
  FROM memberships m
  WHERE m.visit_used != (SELECT COUNT(*) FROM visits v WHERE v.client_id = m.client_id)
     OR (m.visit_limit IS NOT NULL AND m.visit_used > m.visit_limit)
`).get() as { count: number };
assert.equal(badVisitUsage.count, 0, "membership visit counts");

const duplicateMemberships = db.prepare(`
  SELECT COUNT(*) AS count FROM (
    SELECT client_id FROM memberships GROUP BY client_id HAVING COUNT(*) > 1
  )
`).get() as { count: number };
assert.equal(duplicateMemberships.count, 0, "duplicate active synthetic memberships");

const overCapacityEquipment = db.prepare(`
  SELECT COUNT(*) AS count FROM (
    SELECT a.id
    FROM equipment_usage a
    JOIN equipment e ON e.id = a.equipment_id
    WHERE (
      SELECT COUNT(*) FROM equipment_usage b
      WHERE b.equipment_id = a.equipment_id
        AND b.id != a.id
        AND julianday(b.used_at) < julianday(a.used_at, '+' || a.duration_min || ' minutes')
        AND julianday(a.used_at) < julianday(b.used_at, '+' || b.duration_min || ' minutes')
    ) >= e.units_total
  )
`).get() as { count: number };
assert.equal(overCapacityEquipment.count, 0, "equipment usage beyond available units");

const noUnits = db.prepare(`SELECT COUNT(*) AS count FROM equipment_usage WHERE load_value IS NOT NULL AND (load_unit IS NULL OR trim(load_unit) = '')`).get() as { count: number };
assert.equal(noUnits.count, 0, "loads missing units");

const profileVariety = db.prepare(`SELECT COUNT(DISTINCT goal) AS goals, COUNT(DISTINCT interests) AS activity_profiles FROM client_profiles`).get() as { goals: number; activity_profiles: number };
assert.equal(profileVariety.goals, 4, "distinct synthetic client goals");
assert.equal(profileVariety.activity_profiles, 4, "distinct synthetic activity profiles");

const tariffPrices = (db.prepare(`SELECT id, demo_price, duration_days, visit_limit FROM membership_types ORDER BY id`).all() as { id: string; demo_price: number; duration_days: number; visit_limit: number | null }[])
  .map((row) => ({ id: row.id, demo_price: row.demo_price, duration_days: row.duration_days, visit_limit: row.visit_limit }));
assert.deepEqual(tariffPrices, [
  { id: "demo-pack-8", demo_price: 3200, duration_days: 30, visit_limit: 8 },
  { id: "demo-single-visit", demo_price: 700, duration_days: 1, visit_limit: 1 },
  { id: "demo-unlimited-30", demo_price: 4900, duration_days: 30, visit_limit: null }
]);

const timeBands = db.prepare(`
  SELECT CASE
    WHEN substr(visited_at, 12, 5) BETWEEN '17:30' AND '19:15' THEN 'evening'
    WHEN substr(visited_at, 12, 5) BETWEEN '08:00' AND '09:15' THEN 'morning'
    WHEN substr(visited_at, 12, 5) BETWEEN '12:30' AND '13:15' THEN 'midday'
    ELSE 'other'
  END AS band, COUNT(*) AS count
  FROM visits GROUP BY band ORDER BY band
`).all();

db.close();
process.stdout.write(JSON.stringify({ databasePath, counts, integrityCheck: integrityCheck.integrity_check, foreignKeyErrors: foreignKeyErrors.length, timeBands }) + "\n");
