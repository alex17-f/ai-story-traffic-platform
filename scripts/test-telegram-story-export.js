const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { once } = require("node:events");
const { createServer } = require("node:net");

const root = path.join(__dirname, "..");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "story-export-test-"));
const log = path.join(tmp, "telegram.jsonl");
const hook = path.join(tmp, "telegram-fixture.js");
const title = "Знакомый голос";
const short = "Марина вышла на улицу.\n\n— Это ты? — сказала она. <Текст & знак>";
const long = "Первый абзац.\n\n" + "Утром поезд прошёл мимо станции. ".repeat(160).trim() + "\n\nПоследний абзац.";
fs.writeFileSync(path.join(tmp, "generated_stories.json"), JSON.stringify([
  { id: "short", title, full_story: short, status: "needs_approval", created_at: "2026-03-01", story_quality: { ready: true } },
  { id: "long", title, full_story: long, status: "approved", created_at: "2026-02-01", story_quality: { ready: true } },
  { id: "blocked", title, full_story: short, status: "approved", created_at: "2026-01-01", story_quality: { ready: false } },
  { id: "unsafe", title, full_story: short, status: "approved", created_at: "2025-12-01", story_quality: { ready: true } }
]));
fs.writeFileSync(path.join(tmp, "content_safety_reviews.json"), JSON.stringify([
  { draft_id: "short", recommendation: "safe" }, { draft_id: "long", recommendation: "safe" },
  { draft_id: "unsafe", recommendation: "needs_edit" }
]));
fs.writeFileSync(hook, `
  const fs = require("node:fs");
  const fetchOriginal = global.fetch;
  global.fetch = async (url, opts = {}) => {
    const target = new URL(url);
    if (target.hostname !== "api.telegram.org") {
      if (target.hostname === "127.0.0.1") return fetchOriginal(url, opts);
      throw new Error("Unmocked network request");
    }
    const method = target.pathname.split("/").pop();
    const isForm = opts.body instanceof FormData;
    const body = isForm ? {
      chat_id: opts.body.get("chat_id"),
      filename: opts.body.get("document").name,
      text: await opts.body.get("document").text()
    } : JSON.parse(opts.body || "{}");
    fs.appendFileSync(process.env.TEST_TELEGRAM_LOG, JSON.stringify({ method, body, isForm }) + "\\n");
    return Response.json({ ok: true, result: method === "getUpdates" ? [] : { message_id: 1 } });
  };
`);

async function run() {
  const portReservation = createServer().listen(0, "127.0.0.1");
  await once(portReservation, "listening");
  const { port } = portReservation.address();
  await new Promise((resolve) => portReservation.close(resolve));
  const child = spawn(process.execPath, ["--require", hook, "server.js"], {
    cwd: root,
    env: { ...process.env, DATA_DIR: tmp, LOAD_LOCAL_ENV: "false",
      DATABASE_URL: "", BOT_TOKEN: "fake-token-for-mock", CHAT_ID: "1",
      TELEGRAM_DRY_RUN: "false", TELEGRAM_WEBHOOK_SECRET: "test-secret",
      TELEGRAM_WEBHOOK_URL: "https://example.test/api/telegram/webhook",
      TEST_TELEGRAM_LOG: log, OPENAI_API_KEY: "", PORT: String(port) },
    stdio: ["ignore", "ignore", "inherit"]
  });
  const base = `http://127.0.0.1:${port}`;
  function output() {
    return fs.readFileSync(log, "utf8").trim().split("\n").map(JSON.parse)
      .filter((entry) => ["sendMessage", "sendDocument"].includes(entry.method)).at(-1);
  }
  let id = 100;
  const message = (text, chat = 1) => ({ message: { text, chat: { id: chat } } });
  const copy = (ref, chat = 1) => ({ callback_query: { id: "callback-" + id, data: "copy_story:" + ref, message: { chat: { id: chat } } } });
  const update = async (data) => {
    const response = await fetch(base + "/api/telegram/webhook", {
      method: "POST",
      headers: { "content-type": "application/json", "x-telegram-bot-api-secret-token": "test-secret" },
      body: JSON.stringify({ update_id: ++id, ...data })
    });
    const parsed = await response.json();
    assert.equal(response.status, 200, JSON.stringify(parsed));
    assert.equal(parsed.ok, true);
    return output();
  };
  try {
    let ready = false;
    for (let i = 0; i < 80 && !ready; i += 1) {
      ready = await fetch(base + "/api/storage-status").then((response) => response.ok, () => false);
      if (!ready) await new Promise((resolve) => setTimeout(resolve, 50));
    }
    assert.ok(ready, "test server did not start");
    assert.match((await update(message("/текст_для_фейсбука 1"))).body.text, /только одобренную/);
    const approved = await update(message("/одобрить 1"));
    assert.equal(approved.body.reply_markup.inline_keyboard[0][0].callback_data, "copy_story:short");
    const plain = await update(copy("short"));
    assert.equal(plain.method, "sendMessage");
    assert.equal(plain.body.parse_mode, undefined);
    assert.equal(plain.body.text, title + "\n\n" + short);
    const file = await update(message("/текст_для_фейсбука 2"));
    assert.equal(file.method, "sendDocument");
    assert.equal(file.isForm, true);
    assert.equal(file.body.filename, "story-for-facebook.txt");
    assert.equal(file.body.text, title + "\n\n" + long);
    assert.match((await update(copy("blocked"))).body.text, /не прошла проверку/);
    assert.match((await update(message("/одобрить 3"))).body.text, /не прошёл проверку/);
    assert.match((await update(copy("unsafe"))).body.text, /безопасности и оригинальности/);
    const prior = output();
    await update(copy("short", 99));
    assert.deepEqual(output(), prior, "wrong chat must not receive the story");
    console.log("Telegram manual export: approval, identity, exact text, long file, quality gate, owner-only callback passed.");
  } finally {
    if (child.exitCode === null && child.signalCode === null) {
      child.kill();
      await once(child, "exit");
    }
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}
run().catch((error) => { console.error(error); process.exitCode = 1; });
