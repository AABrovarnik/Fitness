import fs from "node:fs";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";

const databasePath = process.env.DB_PATH;
if (!databasePath) throw new Error("Set DB_PATH to the synthetic SQLite file to verify.");
assert.equal(fs.existsSync(databasePath), true, `Missing synthetic fixture: ${databasePath}`);
const db = new DatabaseSync(databasePath, { readOnly: true });
try {
  const integrity = db.prepare(`PRAGMA integrity_check`).get() as { integrity_check: string };
  assert.equal(integrity.integrity_check, "ok");
  const foreignKeyErrors = db.prepare(`PRAGMA foreign_key_check`).all();
  assert.equal(foreignKeyErrors.length, 0, "Foreign key violations found");

  const setting = db.prepare(`SELECT ai_mode FROM club_settings WHERE id=1`).get() as { ai_mode: string };
  assert.equal(setting.ai_mode, "faq_only", "Fixture must not call an external LLM");
  const snapshot = db.prepare(`SELECT COUNT(*) AS count FROM users WHERE id LIKE 'ux-%'`).get() as { count: number };
  assert.equal(snapshot.count, 5, "Expected one synthetic admin and four synthetic clients");
  const membershipStates = db.prepare(`SELECT client_id,status,visit_limit,visit_used FROM memberships ORDER BY client_id`).all() as { client_id: string; status: string; visit_limit: number | null; visit_used: number }[];
  assert.equal(membershipStates.some((row) => row.client_id === "ux-client-a" && row.status === "active" && row.visit_limit === 8 && row.visit_used === 3), true);
  assert.equal(membershipStates.some((row) => row.client_id === "ux-client-b" && row.status === "active" && row.visit_limit === null), true);
  assert.equal(membershipStates.some((row) => row.client_id === "ux-client-c" && row.status === "expired" && row.visit_limit === 8 && row.visit_used < 8), true);
  assert.equal(membershipStates.some((row) => row.client_id === "ux-client-d"), false);

  const emptyClient = db.prepare(`SELECT COUNT(*) AS count FROM visits WHERE client_id='ux-client-d'`).get() as { count: number };
  const emptyLogs = db.prepare(`SELECT COUNT(*) AS count FROM training_logs WHERE client_id='ux-client-d'`).get() as { count: number };
  assert.equal(emptyClient.count + emptyLogs.count, 0, "Empty state client unexpectedly has history");
  const full = db.prepare(`SELECT s.capacity, COUNT(b.id) AS booked FROM schedule_events s LEFT JOIN bookings b ON b.event_id=s.id AND b.status='booked' WHERE s.id='ux-event-full' GROUP BY s.id`).get() as { capacity: number; booked: number };
  assert.equal(full.booked, full.capacity, "Full event fixture is not full");
  const canceled = db.prepare(`SELECT status FROM schedule_events WHERE id='ux-event-canceled'`).get() as { status: string };
  assert.equal(canceled.status, "canceled");
  const alreadyBooked = db.prepare(`SELECT status FROM bookings WHERE client_id='ux-client-a' AND event_id='ux-event-mine'`).get() as { status: string };
  assert.equal(alreadyBooked.status, "booked");

  const counts = Object.fromEntries(["users", "memberships", "visits", "training_logs", "equipment_usage", "schedule_events", "bookings", "conversations", "messages"].map((table) => {
    const result = db.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get() as { count: number };
    return [table, result.count];
  }));
  process.stdout.write(JSON.stringify({ databasePath, integrity: integrity.integrity_check, foreignKeyViolations: 0, membershipStates: membershipStates.length, counts }) + "\n");
} finally {
  db.close();
}
