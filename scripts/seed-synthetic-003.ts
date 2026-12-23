import fs from "node:fs";
import { hashPassword } from "../src/services/auth.js";
import { openDb, runMigrations } from "../src/db/db.js";

const databasePath = process.env.DB_PATH;
if (!databasePath) throw new Error("Set DB_PATH to a new, empty synthetic SQLite file.");
if (fs.existsSync(databasePath)) {
  throw new Error("Refusing to overwrite an existing database. Choose a new DB_PATH.");
}
const fixturePassword = process.env.FITNESS_DEMO_PASSWORD ?? "";
if (fixturePassword.length < 14) throw new Error("Set FITNESS_DEMO_PASSWORD to a unique password of at least 14 characters.");

const db = openDb(databasePath);
runMigrations(db);

const timestamp = (date: string, time: string) => `${date}T${time}:00.000Z`;
const passwordHash = hashPassword(fixturePassword);
const clients = [
  {
    id: "demo-client-a",
    name: "Учебный клиент A",
    email: "client-a@fitclub.test",
    goal: "Сформировать регулярный ритм занятий",
    preferredDays: "Понедельник, среда, суббота",
    preferredTime: "17:30–20:00",
    format: "trainer",
    interests: "Учебный уровень активности: начальный; интересы: ходьба и базовая техника",
    membershipTypeId: "demo-pack-8",
    trainerId: "demo-trainer-tech",
    loadType: "Ходьба и базовая техника"
  },
  {
    id: "demo-client-b",
    name: "Учебный клиент B",
    email: "client-b@fitclub.test",
    goal: "Поддерживать общую активность",
    preferredDays: "Вторник, четверг, воскресенье",
    preferredTime: "08:00–10:00",
    format: "group",
    interests: "Учебный уровень активности: спокойный; интересы: лёгкое кардио",
    membershipTypeId: "demo-unlimited-30",
    trainerId: "demo-trainer-cardio",
    loadType: "Велотренажёр и гребной тренажёр"
  },
  {
    id: "demo-client-c",
    name: "Учебный клиент C",
    email: "client-c@fitclub.test",
    goal: "Разнообразить занятия мобильностью",
    preferredDays: "Среда, пятница, воскресенье",
    preferredTime: "10:00–14:00",
    format: "group",
    interests: "Учебный уровень активности: умеренный; интересы: мобильность и общая координация",
    membershipTypeId: "demo-pack-8",
    trainerId: "demo-trainer-mobility",
    loadType: "Мобильность и лёгкая работа с блоком"
  },
  {
    id: "demo-client-d",
    name: "Учебный клиент D",
    email: "client-d@fitclub.test",
    goal: "Освоить базовую технику силовых упражнений",
    preferredDays: "Понедельник, четверг, суббота",
    preferredTime: "17:00–19:30",
    format: "trainer",
    interests: "Учебный уровень активности: средний; интересы: техника и умеренная силовая работа",
    membershipTypeId: "demo-unlimited-30",
    trainerId: "demo-trainer-tech",
    loadType: "Базовая техника и лёгкий блок"
  }
];

const trainers = [
  { id: "demo-trainer-tech", name: "Тренер Синтетик A", specialization: "Техника и общая физическая подготовка", description: "Учебный профиль тренера; демонстрация безопасного знакомства с базовыми движениями." },
  { id: "demo-trainer-cardio", name: "Тренер Синтетик B", specialization: "Кардио и ходьба", description: "Учебный профиль тренера; примеры комфортной работы на кардиооборудовании." },
  { id: "demo-trainer-mobility", name: "Тренер Синтетик C", specialization: "Мобильность и групповые занятия", description: "Учебный профиль тренера; общие занятия на подвижность и координацию." }
];

const equipment = [
  { id: "demo-equipment-treadmill", name: "Беговая дорожка", zone: "Кардио", units: 2 },
  { id: "demo-equipment-bike", name: "Велотренажёр", zone: "Кардио", units: 2 },
  { id: "demo-equipment-rower", name: "Гребной тренажёр", zone: "Кардио", units: 1 },
  { id: "demo-equipment-cable", name: "Блочная станция", zone: "Силовая зона", units: 2 },
  { id: "demo-equipment-mat", name: "Коврик для общей разминки", zone: "Свободная зона", units: 6 }
];

const visitPlans = [
  { clientId: "demo-client-a", dates: [["2026-12-01", "18:30"], ["2026-12-05", "19:00"], ["2026-12-09", "18:00"], ["2026-12-14", "19:15"], ["2026-12-18", "18:30"], ["2026-12-22", "17:45"]] },
  { clientId: "demo-client-b", dates: [["2026-12-02", "08:15"], ["2026-12-06", "09:00"], ["2026-12-10", "08:30"], ["2026-12-16", "09:15"], ["2026-12-21", "08:00"]] },
  { clientId: "demo-client-c", dates: [["2026-12-03", "12:30"], ["2026-12-08", "13:15"], ["2026-12-13", "10:30"], ["2026-12-20", "12:45"]] },
  { clientId: "demo-client-d", dates: [["2026-12-04", "18:00"], ["2026-12-09", "17:30"], ["2026-12-15", "18:45"], ["2026-12-19", "10:00"], ["2026-12-22", "19:00"]] }
];

const equipmentForClient = (clientId: string, visitIndex: number) => {
  if (clientId === "demo-client-a") {
    return [
      { equipmentId: "demo-equipment-treadmill", load: 4.4 + (visitIndex % 3) * 0.2, unit: "км/ч", duration: 12 },
      { equipmentId: "demo-equipment-mat", load: null, unit: null, duration: 15 }
    ];
  }
  if (clientId === "demo-client-b") {
    return [
      { equipmentId: "demo-equipment-bike", load: 2 + (visitIndex % 2), unit: "уровень сопротивления из 10", duration: 15 },
      { equipmentId: "demo-equipment-rower", load: 2, unit: "уровень сопротивления из 10", duration: 10 }
    ];
  }
  if (clientId === "demo-client-c") {
    return [
      { equipmentId: "demo-equipment-mat", load: null, unit: null, duration: 15 },
      { equipmentId: "demo-equipment-cable", load: 10 + (visitIndex % 3) * 2, unit: "кг", duration: 10 }
    ];
  }
  return [
    { equipmentId: "demo-equipment-cable", load: 10 + (visitIndex % 3) * 2, unit: "кг", duration: 12 },
    { equipmentId: "demo-equipment-treadmill", load: 4.2 + (visitIndex % 3) * 0.2, unit: "км/ч", duration: 10 }
  ];
};

try {
  db.exec("BEGIN IMMEDIATE");

  db.prepare(`INSERT INTO club_settings(id, club_name, address, hours, phone, email, description, booking_cancel_hours, ai_welcome_text, ai_mode)
    VALUES(1, 'Учебный стенд FITNESS', 'Синтетическая учебная площадка', '06:00–23:00', '—', 'demo@fitclub.test', 'Учебный пример; цены, посещения и нагрузка синтетические.', 2, 'Это закрытый учебный стенд с синтетическими данными.', 'faq_only')`).run();

  const insertTrainer = db.prepare(`INSERT INTO trainers(id, name, specialization, description, active) VALUES(?, ?, ?, ?, 1)`);
  for (const trainer of trainers) insertTrainer.run(trainer.id, trainer.name, trainer.specialization, trainer.description);

  const insertEquipment = db.prepare(`INSERT INTO equipment(id, name, zone, units_total, status) VALUES(?, ?, ?, ?, 'available')`);
  for (const item of equipment) insertEquipment.run(item.id, item.name, item.zone, item.units);

  const insertMembershipType = db.prepare(`INSERT INTO membership_types(id, name, description, demo_price, duration_days, visit_limit, freeze_rules, active) VALUES(?, ?, ?, ?, ?, ?, ?, 1)`);
  insertMembershipType.run("demo-single-visit", "Разовое посещение · учебный пример", "Один учебный визит; условная демонстрационная цена.", 700, 1, 1, "Учебное правило: заморозка не применяется.");
  insertMembershipType.run("demo-pack-8", "8 посещений / 30 дней · учебный пример", "Пакет из 8 визитов в течение 30 дней; условная демонстрационная цена.", 3200, 30, 8, "Учебное правило: заморозка не применяется.");
  insertMembershipType.run("demo-unlimited-30", "Безлимит / 30 дней · учебный пример", "Посещения без лимита в течение 30 дней; условная демонстрационная цена.", 4900, 30, null, "Учебное правило: заморозка не применяется.");

  const insertUser = db.prepare(`INSERT INTO users(id, name, email, phone, password_hash, role, status, memory_enabled, created_at)
    VALUES(?, ?, ?, NULL, ?, 'client', 'active', 1, '2026-12-01T00:00:00.000Z')`);
  const insertProfile = db.prepare(`INSERT INTO client_profiles(user_id, preferred_days, preferred_time, goal, format, interests, consent_pd)
    VALUES(?, ?, ?, ?, ?, ?, 1)`);
  const insertMembership = db.prepare(`INSERT INTO memberships(id, client_id, type_id, starts_at, ends_at, status, visit_limit, visit_used)
    VALUES(?, ?, ?, '2026-12-01T00:00:00.000Z', '2026-12-30T23:59:59.999Z', 'active', ?, ?)`);
  const insertVisit = db.prepare(`INSERT INTO visits(id, client_id, booking_id, visited_at, source, comment)
    VALUES(?, ?, NULL, ?, 'synthetic_history', 'Учебный синтетический визит.')`);
  const insertTrainingLog = db.prepare(`INSERT INTO training_logs(id, client_id, log_date, load_type, duration_min, intensity, note)
    VALUES(?, ?, ?, ?, ?, ?, 'Учебная запись; умеренная общая нагрузка, без индивидуального назначения.')`);
  const insertEquipmentUse = db.prepare(`INSERT INTO equipment_usage(id, visit_id, equipment_id, trainer_id, used_at, duration_min, load_value, load_unit, note)
    VALUES(?, ?, ?, ?, ?, ?, ?, ?, 'Синтетическая учебная запись использования оборудования.')`);

  for (const client of clients) {
    insertUser.run(client.id, client.name, client.email, passwordHash);
    insertProfile.run(client.id, client.preferredDays, client.preferredTime, client.goal, client.format, client.interests);
    const visitCount = visitPlans.find((plan) => plan.clientId === client.id)!.dates.length;
    const visitLimit = client.membershipTypeId === "demo-pack-8" ? 8 : null;
    insertMembership.run(`membership-${client.id}`, client.id, client.membershipTypeId, visitLimit, visitCount);
  }

  for (const plan of visitPlans) {
    const client = clients.find((item) => item.id === plan.clientId)!;
    plan.dates.forEach(([date, time], visitIndex) => {
      const visitId = `visit-${client.id}-${visitIndex + 1}`;
      const visitedAt = timestamp(date, time);
      const duration = 35 + (visitIndex % 3) * 5;
      const intensity = 3 + (visitIndex % 3);
      insertVisit.run(visitId, client.id, visitedAt);
      insertTrainingLog.run(`training-${client.id}-${visitIndex + 1}`, client.id, date, client.loadType, duration, intensity);

      equipmentForClient(client.id, visitIndex).forEach((use, useIndex) => {
        const usedAt = new Date(new Date(visitedAt).getTime() + (useIndex + 1) * 5 * 60000).toISOString();
        insertEquipmentUse.run(
          `equipment-use-${client.id}-${visitIndex + 1}-${useIndex + 1}`,
          visitId,
          use.equipmentId,
          client.trainerId,
          usedAt,
          use.duration,
          use.load,
          use.unit,
        );
      });
    });
  }

  const events = [
    ["demo-slot-20261224-a", "Техника: учебный слот", "2026-12-24T08:00:00.000Z", "2026-12-24T08:45:00.000Z", "demo-trainer-tech", "Зал A"],
    ["demo-slot-20261224-b", "Кардио: учебный слот", "2026-12-24T09:30:00.000Z", "2026-12-24T10:15:00.000Z", "demo-trainer-cardio", "Зал B"],
    ["demo-slot-20261224-c", "Мобильность: учебный слот", "2026-12-24T12:00:00.000Z", "2026-12-24T12:45:00.000Z", "demo-trainer-mobility", "Свободная зона"],
    ["demo-slot-20261224-d", "Техника: учебный слот", "2026-12-24T18:00:00.000Z", "2026-12-24T18:45:00.000Z", "demo-trainer-tech", "Зал A"]
  ] as const;
  const insertEvent = db.prepare(`INSERT INTO schedule_events(id, type, title, starts_at, ends_at, trainer_id, resource_name, capacity, booking_enabled, status, level, description)
    VALUES(?, 'group', ?, ?, ?, ?, ?, 8, 1, 'active', 'учебный', 'Учебный слот для проверки доступности записи.')`);
  for (const event of events) insertEvent.run(...event);

  db.exec("COMMIT");
} catch (error) {
  try { db.exec("ROLLBACK"); } catch {}
  db.close();
  throw error;
}

const counts = Object.fromEntries(["users", "client_profiles", "trainers", "membership_types", "memberships", "equipment", "visits", "training_logs", "equipment_usage", "schedule_events"].map((table) => {
  const row = db.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get() as { count: number };
  return [table, row.count];
}));
db.close();
process.stdout.write(JSON.stringify({ databasePath, counts }) + "\n");
