import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import dotenv from "dotenv";
import request from "supertest";
import { describe, expect, test, vi } from "vitest";
import { createApp } from "../src/app.js";
import { getAiApiKey, getAiModel, isAiKeyConfigured, persistAiApiKey, setAiApiKey, setAiModel } from "../src/config.js";
import { checkAiConnection } from "../src/services/ai.js";
import { extractCsrfToken, setupTestDb } from "./helpers.js";

describe("AI connection settings", () => {
  test("persists AI_API_KEY in a private env file without replacing other settings", () => {
    const previousKey = getAiApiKey();
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "fitclub-env-test-"));
    const envFilePath = path.join(tempDir, ".env");
    fs.writeFileSync(envFilePath, "AI_MODEL=gpt-6-luna\nSESSION_SECRET=synthetic-test-secret\n", { mode: 0o600 });
    const testKey = "test-key-that-is-never-sent-to-api";

    try {
      persistAiApiKey(testKey, envFilePath);
      const values = dotenv.parse(fs.readFileSync(envFilePath, "utf8"));
      const mode = fs.statSync(envFilePath).mode & 0o777;

      expect(values).toMatchObject({
        AI_API_KEY: testKey,
        AI_MODEL: "gpt-6-luna",
        SESSION_SECRET: "synthetic-test-secret"
      });
      expect(mode).toBe(0o600);
      expect(getAiApiKey()).toBe(testKey);
    } finally {
      setAiApiKey(previousKey);
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  test("settings page has a connection check button", async () => {
    const { db } = setupTestDb();
    const app = createApp(db);
    const admin = request.agent(app);

    await admin.post("/auth/login").type("form").send({ email: "admin@fitclub.test", password: "test-fixture-passphrase" });
    const page = await admin.get("/admin/settings");

    expect(page.status).toBe(200);
    expect(page.text).toContain("Проверить подключение");
    expect(page.text).toContain("gpt-6-luna");
  });

  test("connection check reports a missing key without calling the API", async () => {
    if (isAiKeyConfigured()) return;

    const { db } = setupTestDb();
    const app = createApp(db);
    const admin = request.agent(app);

    await admin.post("/auth/login").type("form").send({ email: "admin@fitclub.test", password: "test-fixture-passphrase" });
    const page = await admin.get("/admin/settings");
    const csrfToken = extractCsrfToken(page);
    const response = await admin.post("/admin/settings/ai-check").set("X-CSRF-Token", csrfToken).send({});

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ ok: false, code: "missing_key", model: "gpt-6-luna" });
    expect(response.body.message).toMatch(/AI_API_KEY не задан/);
  });

  test("connection probe uses a valid output cap and returns provider diagnostics without the key", async () => {
    const previousKey = getAiApiKey();
    const previousModel = getAiModel();
    const testKey = "test-key-that-must-not-be-returned";
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      error: { code: "invalid_value", param: "max_output_tokens", message: "must be at least 16" }
    }), { status: 400, headers: { "Content-Type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);
    setAiApiKey(testKey);
    setAiModel("gpt-6-luna");

    try {
      const result = await checkAiConnection();
      const requestInit = fetchMock.mock.calls[0]?.[1] as unknown as RequestInit;

      expect(JSON.parse(String(requestInit.body)).max_output_tokens).toBe(16);
      expect(result.status).toBe(400);
      expect(result.message).toContain("must be at least 16");
      expect(result.message).not.toContain(testKey);
    } finally {
      setAiApiKey(previousKey);
      setAiModel(previousModel);
      vi.unstubAllGlobals();
    }
  });
});
