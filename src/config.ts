import fs from "node:fs";
import path from "node:path";
import { randomBytes, randomUUID } from "node:crypto";
import dotenv from "dotenv";

dotenv.config();

let runtimeAiApiKey = process.env.AI_API_KEY?.trim() || "";
let runtimeAiModel = (process.env.AI_MODEL?.trim() || "gpt-6-luna");
const nodeEnv = process.env.NODE_ENV ?? "development";
const configuredSessionSecret = process.env.SESSION_SECRET?.trim() ?? "";
if (nodeEnv === "production" && configuredSessionSecret.length < 32) {
  throw new Error("Production requires a private SESSION_SECRET of at least 32 characters.");
}

export const config = {
  port: Number(process.env.PORT ?? 3000),
  dbPath: process.env.DB_PATH ?? "./data/fitclub.db",
  sessionSecret: configuredSessionSecret || randomBytes(32).toString("hex"),
  clubTimezone: process.env.CLUB_TIMEZONE ?? "Europe/Moscow",
  nodeEnv
};

export function getAiApiKey(): string {
  return runtimeAiApiKey;
}

export function setAiApiKey(value: string): void {
  runtimeAiApiKey = value.trim();
}

export function persistAiApiKey(value: string, envFilePath = path.resolve(".env")): void {
  const apiKey = value.trim();
  if (!apiKey || /[\r\n\0]/.test(apiKey)) {
    throw new Error("AI_API_KEY must be a non-empty single-line value.");
  }

  let existing = "";
  if (fs.existsSync(envFilePath)) {
    const fileInfo = fs.lstatSync(envFilePath);
    if (!fileInfo.isFile()) {
      throw new Error("The .env path must be a regular file.");
    }
    existing = fs.readFileSync(envFilePath, "utf8");
  }

  const encodedValue = apiKey.replace(/\\/g, "\\\\").replace(/"/g, "\\\"");
  const assignment = `AI_API_KEY="${encodedValue}"`;
  const lines = existing ? existing.split(/\r?\n/) : [];
  const updated: string[] = [];
  let replaced = false;
  for (const line of lines) {
    if (/^\s*(?:export\s+)?AI_API_KEY\s*=/.test(line)) {
      if (!replaced) {
        updated.push(assignment);
        replaced = true;
      }
    } else {
      updated.push(line);
    }
  }

  if (!replaced) {
    if (updated.length > 0 && updated[updated.length - 1] !== "") updated.push("");
    updated.push(assignment);
  }

  let tempPath = "";
  try {
    let output = updated.join("\n");
    if (!output.endsWith("\n")) output += "\n";
    tempPath = `${envFilePath}.${process.pid}.${randomUUID()}.tmp`;
    fs.writeFileSync(tempPath, output, { encoding: "utf8", mode: 0o600, flag: "wx" });
    fs.chmodSync(tempPath, 0o600);
    fs.renameSync(tempPath, envFilePath);
    fs.chmodSync(envFilePath, 0o600);
    runtimeAiApiKey = apiKey;
  } finally {
    if (tempPath && fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
  }
}

export function isAiKeyConfigured(): boolean {
  return runtimeAiApiKey.length > 0;
}

export function getAiModel(): string {
  return runtimeAiModel;
}

export function setAiModel(value: string): void {
  runtimeAiModel = value.trim() || "gpt-6-luna";
}
