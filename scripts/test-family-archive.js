"use strict";
const assert = require("node:assert/strict");
const { screenArchive, familyBrief, carriesCopiedPassage, facebookExcerpt } = require("../lib/archive");
const { validateLongformDraft } = require("../lib/longform-writer");
const { generateFeatureStory } = require("../lib/feature-story");
const phrase = "В тот летний вечер мы с тётей в последний раз прошли до станции через парк";
const novel = "Письма исчезли. " + phrase + ". Моя сестра уже ждала поезд.";
const posts = Array.from({ length: 953 }, (_, i) => ({ type: "facebook", text: "Разговор о поездке, номер " + i }));
for (const n of [60, 61, 180, 181, 953]) {
  const sources = [...posts];
  sources[n-1] = { type: "facebook", text: "слово ".repeat(3100) + phrase.toUpperCase().replace("Ё", "Е") };
  const result = screenArchive(novel, sources);
  assert.equal(result.facebook, 953);
  assert(result.copied_passage, "missed row " + n);
  assert(carriesCopiedPassage(novel, sources.map(p => p.text)));
}
assert(!screenArchive(novel, posts).copied_passage);
assert.equal(screenArchive(phrase,[{text:""}, {text:"В доме"}]).empty,1);
const a = "Мать и дочь спорили. Квартиру переписали сыну, по завещанию. После инсульта потребовалась сиделка. После долгих разговоров расходы разделили пополам.";
const b = "Мама оставила жилье по наследству. Дочка думала про сиделку после больницы. Сын сказал, что ему подарили квартиру. Сумму поделили поровну.";
assert(screenArchive(a, [{text:b}]).similar_plot);
assert(!screenArchive(a,[{text:"Мама с дочкой переехали в другую квартиру и открыли мастерскую. Расходы делили пополам."}]).similar_plot);
const data = Array.from({length: 4}, () => ({message: "Зять помог тёще. Скрытый исходный текст", comments_count: 7, shares_count: 6}));
const brief = familyBrief(data, []);
assert.deepEqual(brief.relationship, ["теща","зять"]);
assert(!JSON.stringify(brief).includes("Скрытый"));
assert.notDeepEqual(familyBrief(data,[{full_story:"Тёща встретила зятя."}]).relationship, brief.relationship);
assert.equal(facebookExcerpt("Единственная реплика без границы."),"");
const sample = require("./fixtures/family-draft");
const prefix = facebookExcerpt(sample.full_story);
assert(sample.full_story.startsWith(prefix+"\n\n"));
assert(prefix.length / sample.full_story.length >= 0.4 && prefix.length / sample.full_story.length <= 0.6);
assert(validateLongformDraft({ ...sample, full_story: sample.full_story + "\n\n— А ты?\n\n— А ты?" }).ok);
assert(!validateLongformDraft({ ...sample, full_story: sample.full_story + "\n\n" + sample.full_story.split("\n\n")[0] }).ok);
(async () => {
  const config = { apiKey:"test-only", model:"fixture" };
  const run = async (archive, review, http = 200) => {
    let count = 0;
    const result = await generateFeatureStory({ brief:{ family:brief, emotion:["надежда"], theme:"семья" }, config,
      similarityCheck: draft => screenArchive(draft.full_story,archive),
      deadline:Date.now()+10000, fetchImpl:async (url, opts) => {
        const payload = JSON.parse(opts.body);
        assert.equal(payload.store,false);
        assert(!payload.input.includes("Скрытый исходный текст"));
        const value = ++count === 1 ? sample : review;
        if (count === 2 && http !== 200) return new Response("mock", { status:http });
        return Response.json({status:"completed",output:[{type:"message",role:"assistant",content:[{type:"output_text",text:JSON.stringify(value)}]}]});
      } });
    return { ...result, count };
  };
  const ready = await run([], {ready:true, issues:[]});
  assert(ready.quality.ready, JSON.stringify(ready.quality));
  assert.equal(ready.count,2);
  assert.equal((await run([{text:sample.full_story}],{})).count,1);
  assert(!(await run([], {ready:false,issues:["Непонятная мотивация."]})).quality.ready);
  assert(!(await run([], {}, 429)).quality.ready);
  console.log("Family archive and longform checks passed. Synthetic archive only.");
})().catch(err=>{console.error(err);process.exitCode=1;});
