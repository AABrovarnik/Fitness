import fs from "node:fs";
import { hashPassword } from "../src/services/auth.js";
import { DEMO_SNAPSHOT_ISO } from "../src/db/demo-clock.js";
import { openDb, runMigrations } from "../src/db/db.js";

const databasePath = process.env.DB_PATH;
if (!databasePath) throw new Error("Set DB_PATH to a new, empty synthetic SQLite file.");
if (fs.existsSync(databasePath)) {
  throw new Error("Refusing to overwrite an existing database. Choose a new DB_PATH.");
}
process.env.FITNESS_DEMO_NOW ??= DEMO_SNAPSHOT_ISO;
const fixturePassword = process.env.FITNESS_DEMO_PASSWORD ?? "";
if (fixturePassword.length < 14) throw new Error("Set FITNESS_DEMO_PASSWORD to a unique password of at least 14 characters.");

const db = openDb(databasePath);
runMigrations(db);
const pw = hashPassword(fixturePassword);
const trainers = [
  ["ux-trainer-strength", "Алексей Смирнов", "Силовая техника", "Синтетический учебный инструктор."],
  ["ux-trainer-cardio", "Мария Орлова", "Кардио и общая выносливость", "Синтетический учебный инструктор."],
  ["ux-trainer-mobility", "Ирина Лебедева", "Мобильность и мягкая разминка", "Синтетический учебный инструктор."]
] as const;
const users = [
  { id: "ux-admin", email: "admin-004@fitclub.test", name: "Учебный администратор", role: "admin" },
  { id: "ux-client-a", email: "client-a-004@fitclub.test", name: "Клиент A · пакет занятий", role: "client", membership: "limited" },
  { id: "ux-client-b", email: "client-b-004@fitclub.test", name: "Клиент B · безлимит", role: "client", membership: "unlimited" },
  { id: "ux-client-c", email: "client-c-004@fitclub.test", name: "Клиент C · истёкший пакет", role: "client", membership: "expired" },
  { id: "ux-client-d", email: "client-d-004@fitclub.test", name: "Клиент D · без истории", role: "client", membership: "none" }
] as const;

try {
  db.exec("BEGIN IMMEDIATE");
  db.prepare(`INSERT INTO club_settings(id, club_name, address, hours, phone, email, description, booking_cancel_hours, ai_welcome_text, ai_mode)
    VALUES(1, 'Учебный стенд FITNESS 004', 'Синтетическая учебная площадка', '06:00–23:00', '—', 'demo@fitclub.test', 'Закрытый тестовый снимок; все посетители, визиты и суммы синтетические.', 2, 'Это закрытый учебный стенд с синтетическими данными.', 'faq_only')`).run();

  const insertUser = db.prepare(`INSERT INTO users(id,name,email,phone,password_hash,role,status,memory_enabled,created_at)
    VALUES(?,?,?,NULL,?,?,'active',1,?)`);
  const insertProfile = db.prepare(`INSERT INTO client_profiles(user_id,preferred_days,preferred_time,goal,format,interests,consent_pd)
    VALUES(?, 'Понедельник, среда', 'После 17:00', ?, 'group', 'Учебный интерес: общая физическая активность', 1)`);
  for (const user of users) {
    insertUser.run(user.id, user.name, user.email, pw, user.role, DEMO_SNAPSHOT_ISO);
    if (user.role === "client") insertProfile.run(user.id, "Синтетическая учебная цель; без медицинских данных.");
  }

  const insertTrainer = db.prepare(`INSERT INTO trainers(id,name,specialization,description,active) VALUES(?,?,?, ?,1)`);
  for (const trainer of trainers) insertTrainer.run(...trainer);
  db.prepare(`INSERT INTO equipment(id,name,zone,units_total,status) VALUES('ux-treadmill','Беговая дорожка','Кардио',4,'available')`).run();
  db.prepare(`INSERT INTO equipment(id,name,zone,units_total,status) VALUES('ux-mat','Коврик','Свободная зона',8,'available')`).run();

  const insertType = db.prepare(`INSERT INTO membership_types(id,name,description,demo_price,duration_days,visit_limit,freeze_rules,active) VALUES(?,?,?,?,?,?,?,1)`);
  insertType.run("ux-type-8", "8 занятий · учебный пример", "Синтетический пакет на 30 дней.", 3200, 30, 8, "Учебная запись.");
  insertType.run("ux-type-unlimited", "Безлимит · учебный пример", "Синтетический безлимит на 30 дней.", 4900, 30, null, "Учебная запись.");
  const insertMembership = db.prepare(`INSERT INTO memberships(id,client_id,type_id,starts_at,ends_at,status,visit_limit,visit_used) VALUES(?,?,?,?,?,?,?,?)`);
  insertMembership.run("ux-membership-a", "ux-client-a", "ux-type-8", "2026-12-01T00:00:00.000Z", "2026-12-31T20:59:59.999Z", "active", 8, 3);
  insertMembership.run("ux-membership-b", "ux-client-b", "ux-type-unlimited", "2026-12-01T00:00:00.000Z", "2026-12-31T20:59:59.999Z", "active", null, 5);
  insertMembership.run("ux-membership-c", "ux-client-c", "ux-type-8", "2026-12-01T00:00:00.000Z", "2026-12-15T20:59:59.999Z", "expired", 8, 3);

  const visits = [
    ["ux-visit-a-1", "ux-client-a", "2026-12-03T15:00:00.000Z"],
    ["ux-visit-a-2", "ux-client-a", "2026-12-10T16:30:00.000Z"],
    ["ux-visit-a-3", "ux-client-a", "2026-12-19T15:15:00.000Z"],
    ["ux-visit-b-1", "ux-client-b", "2026-12-05T05:30:00.000Z"],
    ["ux-visit-b-2", "ux-client-b", "2026-12-17T06:00:00.000Z"],
    ["ux-visit-c-1", "ux-client-c", "2026-12-04T09:00:00.000Z"],
    ["ux-visit-c-2", "ux-client-c", "2026-12-12T10:15:00.000Z"]
  ] as const;
  const insertVisit = db.prepare(`INSERT INTO visits(id,client_id,booking_id,visited_at,source,comment) VALUES(?,?,NULL,?,'synthetic_history','Синтетическая учебная запись посещения.')`);
  const insertLog = db.prepare(`INSERT INTO training_logs(id,client_id,log_date,load_type,duration_min,intensity,note) VALUES(?,?,?,?,?,?,?)`);
  const insertUse = db.prepare(`INSERT INTO equipment_usage(id,visit_id,equipment_id,trainer_id,used_at,duration_min,load_value,load_unit,note) VALUES(?,?,?,?,?,?,?,?,?)`);
  visits.forEach(([id, clientId, at], index) => {
    insertVisit.run(id, clientId, at);
    const date = at.slice(0, 10);
    insertLog.run(`ux-log-${index + 1}`, clientId, date, index % 2 ? "Спокойное кардио" : "Общая силовая техника", 30 + (index % 3) * 5, 3 + (index % 2), "Синтетическая запись с умеренной общей нагрузкой.");
    insertUse.run(`ux-use-${index + 1}-a`, id, "ux-treadmill", "ux-trainer-cardio", at, 12, 4.2 + (index % 2) * 0.3, "км/ч", "Синтетическая учебная запись оборудования.");
    insertUse.run(`ux-use-${index + 1}-b`, id, "ux-mat", "ux-trainer-mobility", at, 10, null, null, "Синтетическая учебная запись оборудования.");
  });

  const events = [
    { id: "ux-event-open", title: "Вводная техника · учебная группа", start: "2026-12-24T06:00:00.000Z", end: "2026-12-24T06:45:00.000Z", trainer: "ux-trainer-strength", resource: "Зал A", capacity: 8, status: "active", enabled: 1 },
    { id: "ux-event-full", title: "Кардио в комфортном темпе · учебная группа", start: "2026-12-24T08:00:00.000Z", end: "2026-12-24T08:50:00.000Z", trainer: "ux-trainer-cardio", resource: "Кардио-зона", capacity: 1, status: "active", enabled: 1 },
    { id: "ux-event-canceled", title: "Мобильность · учебный слот", start: "2026-12-24T10:00:00.000Z", end: "2026-12-24T10:40:00.000Z", trainer: "ux-trainer-mobility", resource: "Зал B", capacity: 8, status: "canceled", enabled: 1 },
    { id: "ux-event-mine", title: "Общая техника · ваша учебная запись", start: "2026-12-24T13:00:00.000Z", end: "2026-12-24T13:45:00.000Z", trainer: "ux-trainer-strength", resource: "Зал A", capacity: 8, status: "active", enabled: 1 }
  ] as const;
  const insertEvent = db.prepare(`INSERT INTO schedule_events(id,type,title,starts_at,ends_at,trainer_id,resource_name,capacity,booking_enabled,status,level,description) VALUES(?,'group',?,?,?,?,?,?,?,?,'учебный','Синтетическое занятие для проверки интерфейса и правил записи.')`);
  for (const event of events) insertEvent.run(event.id, event.title, event.start, event.end, event.trainer, event.resource, event.capacity, event.enabled, event.status);
  const insertBooking = db.prepare(`INSERT INTO bookings(id,client_id,event_id,status,created_at,canceled_at) VALUES(?,?,?,?,?,?)`);
  insertBooking.run("ux-book-open-b", "ux-client-b", "ux-event-open", "booked", DEMO_SNAPSHOT_ISO, null);
  insertBooking.run("ux-book-full-b", "ux-client-b", "ux-event-full", "booked", DEMO_SNAPSHOT_ISO, null);
  insertBooking.run("ux-book-canceled", "ux-client-c", "ux-event-canceled", "canceled_by_admin", DEMO_SNAPSHOT_ISO, DEMO_SNAPSHOT_ISO);
  insertBooking.run("ux-book-mine-a", "ux-client-a", "ux-event-mine", "booked", DEMO_SNAPSHOT_ISO, null);

  db.prepare(`INSERT INTO user_memory(id,user_id,category,fact,source,state,created_at,updated_at) VALUES('ux-memory-a','ux-client-a','Формат','Предпочитает спокойный старт занятия.','manual','confirmed',?,?)`).run(DEMO_SNAPSHOT_ISO, DEMO_SNAPSHOT_ISO);
  db.prepare(`INSERT INTO conversations(id,client_id,topic,status,mode,created_at,updated_at) VALUES('ux-chat-a','ux-client-a','Вопрос о расписании','in_progress','ai',?,?)`).run(DEMO_SNAPSHOT_ISO, DEMO_SNAPSHOT_ISO);
  db.prepare(`INSERT INTO messages(id,conversation_id,author_role,author_id,content,created_at,context_categories) VALUES('ux-msg-a1','ux-chat-a','client','ux-client-a','Какие занятия доступны?',?, '[]')`).run(DEMO_SNAPSHOT_ISO);
  db.prepare(`INSERT INTO messages(id,conversation_id,author_role,author_id,content,created_at,context_categories) VALUES('ux-msg-a2','ux-chat-a','ai',NULL,'[FAQ] Посмотрите ближайшие занятия в разделе расписания.',?,?)`).run(DEMO_SNAPSHOT_ISO, JSON.stringify(["FAQ клуба", "Текущий вопрос", "Память клиента"]));
  db.exec("COMMIT");
} catch (error) {
  try { db.exec("ROLLBACK"); } catch { /* transaction may not have started */ }
  db.close();
  try { fs.unlinkSync(databasePath); } catch { /* no partial file to clean */ }
  throw error;
}

const counts = Object.fromEntries(["users", "memberships", "visits", "training_logs", "equipment_usage", "schedule_events", "bookings", "conversations", "messages"].map((table) => {
  const result = db.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get() as { count: number };
  return [table, result.count];
}));
db.close();
process.stdout.write(JSON.stringify({ databasePath, snapshot: DEMO_SNAPSHOT_ISO, counts }) + "\n");
