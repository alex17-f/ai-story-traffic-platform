"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const http = require("node:http");
const {once} = require("node:events");
const data = fs.mkdtempSync(path.join(os.tmpdir(),"family-workflow-"));
Object.assign(process.env, {
  LOAD_LOCAL_ENV:"false", DATA_DIR:data, DATABASE_URL:"", VERCEL:"", NODE_ENV:"test",
  STORY_TEXT_PROVIDER:"openai", OPENAI_API_KEY:"mock", ENABLE_OPENAI_IMAGES:"false",
  BOT_TOKEN:"mock", CHAT_ID:"11", TELEGRAM_WEBHOOK_SECRET:"local-sample",
  EDITOR_ADMIN_PASSWORD:"", TELEGRAM_DRY_RUN:"true"
});
const sample = require("./fixtures/family-draft");
const home = { id:"s1", slug:"sample", title:"Моя история", website_text:"Начало.\n\nВторая часть.",
  facebook_text:"Начало.",status:"published",category:"Семья",short_code:"home" };
const save = (name, value) => fs.writeFileSync(path.join(data, name+".json"), JSON.stringify(value));
save("stories",[home, {...home,id:"s2",status:"draft",slug:"hidden",title:"Черновик",short_code:"private"}]);
save("facebook_posts",Array.from({ length:953 },(_,i)=>({id:"demo-"+i, message:"Строка для проверки архива без сюжетных данных "+i})));
const localFetch = global.fetch;
const requests = [];
global.fetch = async (url, opts) => {
  if (String(url).startsWith("http://127.0.0.1:")) return localFetch(url, opts);
  assert.equal(String(url),"https://api.openai.com/v1/responses");
  const body = JSON.parse(opts.body);
  requests.push(body);
  assert(!body.input.includes("Строка для проверки архива"));
  assert.equal(body.store,false);
  const review = body.text.format.name === "family_review";
  if (!review) assert.deepEqual(JSON.parse(body.input).family_guidance.relationship,["теща","зять"]);
  const value = review ? { ready:true,issues:[] } : sample;
  return Response.json({status:"completed",output:[{ type:"message",role:"assistant",
    content:[{type:"output_text",text:JSON.stringify(value)}]}]});
};
const app = require("../server");
const server = http.createServer(app);
async function run(){
  await app.ensureStorageReady();
  server.listen(0,"127.0.0.1");
  await once(server,"listening");
  const base = "http://127.0.0.1:" + server.address().port;
  const get = path => fetch(base+path);
  const send = async (id, from, text) => {
    const response = await fetch(base+"/api/telegram/webhook", {
      method:"POST",headers:{"content-type":"application/json","x-telegram-bot-api-secret-token":"local-sample"},
      body:JSON.stringify({update_id:id,message:{ chat:{ id:11, type:"private" },from:{id:from},text }})
    });
    const data = await response.json();
    assert(data.ok,JSON.stringify(data));
    return data;
  };
  const page = await (await get("/")).text();
  assert(page.includes(home.title) && !page.includes("Черновик") && !page.includes("/admin"));
  assert.equal((await get("/admin")).status,403);
  assert.equal((await get("/s/private")).status,404);
  assert.equal((await get("/story/hidden")).status,404);
  const article = await (await get("/story/sample")).text();
  assert(article.includes('href="#continue"') && article.includes('id="continue"') && !article.includes("Место для рекламы"));
  await send(1,11,"/создать рассказ тёща и зять");
  assert.equal(requests.length,2);
  assert.equal((await send(1,11,"/создать рассказ тёща и зять")).duplicate,true);
  await send(2,22,"/создать рассказ мать и дочь");
  assert.equal(requests.length,2);
  const drafts=()=>JSON.parse(fs.readFileSync(path.join(data,"generated_stories.json"),"utf8"));
  assert.equal(drafts().length,1);
  const item=drafts()[0];
  assert(item.story_quality.ready);
  assert.equal(item.story_quality.archive.facebook,953);
  assert.equal(item.full_story,sample.full_story);
  assert.equal(item.status,"needs_approval");
  await send(3,11,"/одобрить 1");
  assert.equal(drafts()[0].status,"approved");
  assert.equal(drafts()[0].publish_allowed,false);
  process.env.VERCEL = "1";
  assert.equal((await get("/")).status,503);
  console.log("Owner longform flow, 953 synthetic posts, approval, reader and storage guard passed.");
}
run().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>{
  server.close();
  fs.rmSync(data,{recursive:true,force:true});
});
