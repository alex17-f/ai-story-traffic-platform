"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const sample = require("./russian-story-sample");
const localFetch = globalThis.fetch;
let calls = 0;
globalThis.fetch = async (url, opts) => {
  if (String(url).startsWith("http://127.0.0.1:")) return localFetch(url, opts);
  assert.equal(String(url), "https://api.openai.com/v1/responses");
  assert.equal(opts.headers.authorization, "Bearer mock-api-key");
  const payload = JSON.parse(opts.body);
  const review = payload.text.format.name === "editorial_review";
  assert.equal(++calls, review ? 2 : 1);
  if (process.env.MOCK_STORY_CALLS_PATH) fs.appendFileSync(process.env.MOCK_STORY_CALLS_PATH, payload.text.format.name + "\n");
  const value = review ? { ...sample, ready: true, issues: [] } : sample;
  return new Response(JSON.stringify({
    status: "completed",
    output: [{ type: "message", role: "assistant", content: [{ type: "output_text", text: JSON.stringify(value) }] }]
  }));
};
