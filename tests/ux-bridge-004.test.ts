import request from "supertest";
import { describe, expect, test } from "vitest";
import { createApp } from "../src/app.js";
import { extractCsrfToken, setupTestDb } from "./helpers.js";

async function login(agent: any, email: string) {
  return agent.post("/auth/login").type("form").send({ email, password: "test-fixture-passphrase" });
}

describe("BRIDGE-20261223-004 client UX and access", () => {
  test("dashboard shows current membership balance and next step", async () => {
    const { db } = setupTestDb();
    const agent = request.agent(createApp(db));
    await login(agent, "a@fitclub.local");
    const page = await agent.get("/client");
    expect(page.status).toBe(200);
    expect(page.text).toContain("Можно записаться");
    expect(page.text).toContain("Открыть расписание");
    expect(page.text).toContain("Следующий шаг");
  });

  test("history has a useful empty state", async () => {
    const { db } = setupTestDb();
    const agent = request.agent(createApp(db));
    await login(agent, "b@fitclub.local");
    const page = await agent.get("/client/history");
    expect(page.status).toBe(200);
    expect(page.text).toContain("История тренировок пока пуста");
    expect(page.text).toContain("Открыть расписание");
  });

  test("chat lists only own conversations and suggestions only fill the input", async () => {
    const { db, users } = setupTestDb();
    db.prepare(`INSERT INTO conversations(id,client_id,topic,status,mode,created_at,updated_at) VALUES('private-b',?,'Чужой закрытый вопрос','in_progress','ai',datetime('now'),datetime('now'))`).run(users.clientBId);
    db.prepare(`INSERT INTO messages(id,conversation_id,author_role,content,created_at) VALUES('private-b-msg','private-b','client','PRIVATE CLIENT B MESSAGE',datetime('now'))`).run();
    const agent = request.agent(createApp(db));
    await login(agent, "a@fitclub.local");
    const page = await agent.get("/client/chat?conversation=private-b");
    expect(page.status).toBe(200);
    expect(page.text).toContain("Какие занятия доступны на этой неделе?");
    expect(page.text).toContain("FAQ и безопасные локальные ответы; внешняя модель выключена");
    expect(page.text).not.toContain("PRIVATE CLIENT B MESSAGE");
    expect(page.text).toContain("button.addEventListener('click'");
  });

  test("repeat booking request returns the same booked record", async () => {
    const { db } = setupTestDb();
    const agent = request.agent(createApp(db));
    await login(agent, "a@fitclub.local");
    const csrf = extractCsrfToken(await agent.get("/client"));
    const first = await agent.post("/api/client/bookings").set("X-CSRF-Token", csrf).send({ event_id: "event-1" });
    const second = await agent.post("/api/client/bookings").set("X-CSRF-Token", csrf).send({ event_id: "event-1" });
    expect(first.body.ok).toBe(true);
    expect(second.body).toMatchObject({ ok: true, alreadyBooked: true });
    const count = db.prepare(`SELECT COUNT(*) AS count FROM bookings WHERE client_id=(SELECT id FROM users WHERE email='a@fitclub.local') AND event_id='event-1' AND status='booked'`).get() as { count: number };
    expect(count.count).toBe(1);
  });

  test("admin can read and write a memory entry; clients cannot use admin access or another client's memory", async () => {
    const { db, users } = setupTestDb();
    db.prepare(`INSERT INTO user_memory(id,user_id,category,fact,source,state,created_at,updated_at) VALUES('mem-b',?,'goal','Client B only','manual','confirmed',datetime('now'),datetime('now'))`).run(users.clientBId);
    const app = createApp(db);

    const admin = request.agent(app);
    await login(admin, "admin@fitclub.test");
    const adminCsrf = extractCsrfToken(await admin.get("/admin"));
    const read = await admin.get("/api/admin/user-memory/mem-b");
    expect(read.status).toBe(200);
    expect(read.body.memory.fact).toBe("Client B only");
    const readAudit = db.prepare(`SELECT COUNT(*) AS count FROM audit_logs WHERE actor_type='admin' AND action='view_memory' AND entity_id='mem-b'`).get() as { count: number };
    expect(readAudit.count).toBe(1);
    const write = await admin.post("/api/admin/user-memory/mem-b").set("X-CSRF-Token", adminCsrf).send({ fact: "Updated by admin" });
    expect(write.status).toBe(200);
    expect((db.prepare(`SELECT fact FROM user_memory WHERE id='mem-b'`).get() as { fact: string }).fact).toBe("Updated by admin");

    const client = request.agent(app);
    await login(client, "a@fitclub.local");
    const csrf = extractCsrfToken(await client.get("/client"));
    expect((await client.get("/api/admin/user-memory/mem-b")).status).toBe(403);
    expect((await client.put("/api/client/memory/mem-b").set("X-CSRF-Token", csrf).send({ category: "goal", fact: "Rewrite another client" })).status).toBe(404);
    expect((await client.delete("/api/client/memory/mem-b").set("X-CSRF-Token", csrf)).status).toBe(404);
    expect((await client.get("/client/memory")).text).not.toContain("Updated by admin");
  });
});
