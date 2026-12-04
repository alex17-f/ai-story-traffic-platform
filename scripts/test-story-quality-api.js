"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const net = require("node:net");
const { spawn } = require("node:child_process");
const sample = require("./fixtures/russian-story-sample");

async function getPort() {
  const available = net.createServer();
  await new Promise(resolve => available.listen(0, "127.0.0.1", resolve));
  const port = available.address().port;
  await new Promise((resolve, reject) => available.close(error => error ? reject(error) : resolve()));
  return port;
}

async function main() {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), "story-quality-api-"));
  const calls = path.join(data, "provider-calls.txt");
  const port = await getPort();
  const base = `http://127.0.0.1:${port}`;
  const authorization = "Basic " + Buffer.from("editor:local-test-password").toString("base64");
  const child = spawn(process.execPath, ["--require", "./scripts/fixtures/mock-story-provider.js", "server.js"], {
    cwd: path.resolve(__dirname, ".."),
    env: { ...process.env, PORT: String(port), DATA_DIR: data, LOAD_LOCAL_ENV: "false",
      DATABASE_URL: "", OPENAI_API_KEY: "mock-api-key", ENABLE_OPENAI_STORIES: "true",
      ENABLE_OPENAI_IMAGES: "false", BOT_TOKEN: "mock-bot", CHAT_ID: "1", TAVILY_API_KEY: "", TELEGRAM_DRY_RUN: "true",
      TELEGRAM_WEBHOOK_SECRET: "test-secret", MOCK_STORY_CALLS_PATH: calls, EDITOR_ADMIN_PASSWORD: "local-test-password" },
    stdio: ["ignore", "ignore", "inherit"]
  });
  const done = new Promise(resolve => child.once("exit", resolve));
  try {
    let listening = false;
    for (let attempt = 0; attempt < 60 && child.exitCode === null; attempt++) {
      try { listening = (await fetch(`${base}/`)).ok; } catch {}
      if (listening) break;
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    assert(listening, "test server did not start");
    assert.equal((await fetch(`${base}/editorial-board`)).status, 401);
    assert.equal((await fetch(`${base}/api/autopilot/v1/generate-story`, { method: "POST" })).status, 401);
    assert.equal((await fetch(`${base}/api/storage-status`, { headers: { authorization, "sec-fetch-site": "cross-site" } })).status, 403);
    const wrongSecret = await fetch(`${base}/api/telegram/webhook`, {
      method: "POST", headers: { "content-type": "application/json", "x-telegram-bot-api-secret-token": "wrong" },
      body: JSON.stringify({ update_id: 716, message: { chat: { id: 1 }, text: "/создать короткая семья" } })
    });
    assert.equal(wrongSecret.status, 403);
    const wrongChat = await fetch(`${base}/api/telegram/webhook`, {
      method: "POST", headers: { "content-type": "application/json", "x-telegram-bot-api-secret-token": "test-secret" },
      body: JSON.stringify({ update_id: 715, message: { chat: { id: 2 }, text: "/создать короткая семья" } })
    });
    assert.equal(wrongChat.status, 200);
    const response = await fetch(`${base}/api/autopilot/v1/generate-story`, {
      method: "POST", headers: { "content-type": "application/json", authorization },
      body: JSON.stringify({ category: "family conflict", length: "short", count: 1 })
    });
    assert.equal(response.status, 200);
    const browserDraft = (await response.json()).story;
    assert.equal(browserDraft.story_quality.ready, false);
    assert.equal(browserDraft.story_quality.engine, "local_template");
    assert.equal(browserDraft.editorial_review.publication_readiness, "needs_edit");
    assert.equal(fs.existsSync(calls), false, "web generation and untrusted Telegram updates must not reach paid provider");
    const telegramUpdate = await fetch(`${base}/api/telegram/webhook`, {
      method: "POST", headers: { "content-type": "application/json", "x-telegram-bot-api-secret-token": "test-secret" },
      body: JSON.stringify({ update_id: 716, message: { message_id: 61, chat: { id: 1, type: "private" }, from: { id: 1 }, text: "/создать короткая семья 1" } })
    });
    assert.equal(telegramUpdate.status, 200);
    assert.deepEqual(fs.readFileSync(calls, "utf8").trim().split("\n"), ["story_draft", "editorial_review"]);
    const generated = JSON.parse(fs.readFileSync(path.join(data, "generated_stories.json"), "utf8"));
    const story = generated.find(draft => draft.story_quality.engine === "openai");
    assert(story, "owner's Telegram command did not save a new original");
    assert.equal(story.story_quality.ready, true);
    assert.equal(story.story_quality.attempts, 2);
    assert.equal(story.title, sample.title);
    assert.equal(story.full_story, sample.full_story);
    assert.equal(story.moral, "");
    assert.equal(story.publish_allowed, false);
    assert.equal(story.approval_required, true);
    const safety = JSON.parse(fs.readFileSync(path.join(data, "content_safety_reviews.json"), "utf8")).find(item => item.draft_id === story.id);
    const editorial = JSON.parse(fs.readFileSync(path.join(data, "editorial_reviews.json"), "utf8")).find(item => item.draft_id === story.id);
    assert.equal(safety.recommendation, "safe", JSON.stringify(safety.issues_json));
    assert.equal(editorial.publication_readiness, "ready");
    console.log("Russian original-story API test passed with mocked writer and editor.");
  } finally {
    child.kill();
    await done;
    fs.rmSync(data, { recursive: true, force: true });
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
