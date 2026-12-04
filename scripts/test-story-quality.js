"use strict";

const assert = require("node:assert/strict");
const { buildStoryBrief, carriesCopiedPassage, cleanDraft, generatePolishedRussianStory, inspectStory, wordCount } = require("../lib/story-quality");

const sample = require("./fixtures/russian-story-sample");

const ok = value => new Response(JSON.stringify({ status: "completed", output: [{ type: "message", role: "assistant", content: [{ type: "output_text", text: JSON.stringify(value) }] }] }), { status: 200 });
const config = { apiKey: "fake-key-no-network", model: "test-model" };
const brief = buildStoryBrief({ category: "family conflict", frame: "object_reveal", emotion: "hope", length: "short" });

async function main() {
  assert.equal(wordCount("Сине-зелёный цвет и 2 окна"), 5);
  assert.deepEqual(brief.length_words, [250, 400]);
  assert.equal(brief.theme, "семейный конфликт");
  assert.deepEqual(inspectStory(sample, "short").issues, []);
  assert(carriesCopiedPassage(sample.full_story, [sample.full_story.split("\n\n")[2]]));
  assert.equal(carriesCopiedPassage(sample.full_story, ["Нина приехала за табуреткой"]), false);
  assert(inspectStory(sample, "medium").issues.includes("outside_length_band"));
  assert(inspectStory({ title: "Вы не поверите!", full_story: "Реальная история" }, "short").issues.includes("empty_hook"));
  const broken = { ...sample, full_story: sample.full_story + "\n\nЭто моя реальная история! Напишите в комментариях." };
  assert(inspectStory(broken, "short").issues.includes("engagement_bait"));
  assert(inspectStory(broken, "short").issues.includes("false_provenance"));
  assert(inspectStory({ ...sample, full_story: sample.full_story + "\n\n" + cleanDraft(sample).hook }, "short").issues.includes("repeated_paragraph"));
  assert(inspectStory({ ...sample, full_story: sample.full_story + "\n\nМораль: учитесь слушать." }, "short").issues.includes("didactic_ending"));
  let calls = [];
  const output = await generatePolishedRussianStory({ brief, length: "short", fallback: sample, config, similarityCheck: () => ({ similarity_score: 9 }),
    fetchImpl: async (url, opts) => {
      const body = JSON.parse(opts.body);
      calls.push({ url, body });
      return calls.length === 1 ? ok(broken) : ok({ ...sample, ready: true, issues: [] });
    } });
  assert.equal(output.quality.ready, true);
  assert.equal(output.quality.attempts, 2);
  assert.equal(output.draft.hook, cleanDraft(sample).hook);
  assert.equal(calls[0].url, "https://api.openai.com/v1/responses");
  assert.equal(calls[0].body.store, false);
  assert.equal(calls[0].body.text.format.strict, true);
  assert(JSON.parse(calls[1].body.input).mechanical_flags.includes("false_provenance"));
  assert(!calls[0].body.input.includes(sample.title));
  for (const [label, final] of [["editor_did_not_approve", { ...sample, ready: false, issues: ["Слабый финал"] }],
    ["false_provenance", { ...broken, ready: true, issues: [] }]]) {
    let count = 0;
    const rejected = await generatePolishedRussianStory({ brief, length: "short", fallback: sample, config,
      fetchImpl: async () => ++count === 1 ? ok(sample) : ok(final) });
    assert.equal(rejected.quality.ready, false);
    assert(rejected.quality.issues.includes(label));
    assert.equal(count, 2);
  }
  const similar = await generatePolishedRussianStory({ brief, length: "short", fallback: sample, config, similarityCheck: () => ({ similarity_score: 44 }),
    fetchImpl: async () => ok({ ...sample, ready: true, issues: [] }) });
  assert.equal(similar.quality.ready, false);
  assert(similar.quality.issues.includes("too_similar_to_existing_story"));
  const copied = await generatePolishedRussianStory({ brief, length: "short", fallback: sample, config, similarityCheck: () => ({ similarity_score: 9, copied_passage: true }),
    fetchImpl: async () => ok({ ...sample, ready: true, issues: [] }) });
  assert(copied.quality.issues.includes("possible_copied_passage"));
  assert.equal(copied.quality.ready, false);
  const fallback = await generatePolishedRussianStory({ brief, length: "short", fallback: sample, config: {},
    fetchImpl: async () => assert.fail("no external request without key") });
  assert.equal(fallback.quality.ready, false);
  assert.equal(fallback.quality.engine, "local_template");
  assert(fallback.quality.issues.includes("editor_not_configured"));
  const expired = await generatePolishedRussianStory({ brief, length: "short", fallback: sample, config, deadline: Date.now() - 1,
    fetchImpl: async () => assert.fail("no external request after deadline") });
  assert(expired.quality.issues.includes("story_generation_timeout"));
  const unavailable = await generatePolishedRussianStory({ brief, length: "short", fallback: sample, config,
    fetchImpl: async () => new Response("do not expose provider details", { status: 429 }) });
  assert.equal(unavailable.quality.ready, false);
  assert(unavailable.quality.issues.includes("story_provider_limit"));
  assert.equal(unavailable.quality.attempts, 1);
  console.log("Russian original-story quality tests passed.");
}
main().catch(error => { console.error(error); process.exitCode = 1; });
