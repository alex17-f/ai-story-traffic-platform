const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { buildStoryBrief, inspectStory, generatePolishedRussianStory, storyTextConfig } = require("./lib/story-quality");

const { screenArchive, familyBrief, facebookExcerpt } = require("./lib/archive");
const { generateFeatureStory } = require("./lib/feature-story");
const { validateLongformDraft } = require("./lib/longform-writer");
const PORT = Number(process.env.PORT || 4173);
const ROOT = __dirname;
const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(ROOT, "data");
const DATA_FILE = path.join(DATA_DIR, "stories.json");
const FACEBOOK_POSTS_FILE = path.join(DATA_DIR, "facebook_posts.json");
const COMPETITORS_FILE = path.join(DATA_DIR, "competitors.json");
const PROJECT_BRAIN_FILE = path.join(DATA_DIR, "project_brain.json");
const FACEBOOK_CONNECTION_FILE = path.join(DATA_DIR, "facebook_connection.local.json");
const INTERNET_RESEARCH_FILE = path.join(DATA_DIR, "internet_research.json");
const RESEARCH_STORIES_FILE = path.join(DATA_DIR, "research_stories.json");
const STORY_DNA_FILE = path.join(DATA_DIR, "story_dna.json");
const GENERATED_STORIES_FILE = path.join(DATA_DIR, "generated_stories.json");
const STORY_IDEAS_FILE = path.join(DATA_DIR, "story_ideas.json");
const IMAGE_QUEUE_FILE = path.join(DATA_DIR, "image_queue.json");
const GENERATED_IMAGES_FILE = path.join(DATA_DIR, "generated_images.json");
const VISUAL_CONCEPTS_FILE = path.join(DATA_DIR, "visual_concepts.json");
const VISUAL_QUALITY_REVIEWS_FILE = path.join(DATA_DIR, "visual_quality_reviews.json");
const CONTENT_PLAN_FILE = path.join(DATA_DIR, "content_plan.json");
const SCHEDULED_POSTS_FILE = path.join(DATA_DIR, "scheduled_posts.json");
const PUBLISHING_PACKAGES_FILE = path.join(DATA_DIR, "publishing_packages.json");
const PREPUBLISH_PREVIEWS_FILE = path.join(DATA_DIR, "prepublish_previews.json");
const STYLE_BRAIN_PROFILES_FILE = path.join(DATA_DIR, "style_brain_profiles.json");
const CONTENT_SAFETY_REVIEWS_FILE = path.join(DATA_DIR, "content_safety_reviews.json");
const EMOTION_TIMELINE_FILE = path.join(DATA_DIR, "emotion_timeline.json");
const EDITORIAL_REVIEWS_FILE = path.join(DATA_DIR, "editorial_reviews.json");
const WEBSITE_EVENTS_FILE = path.join(DATA_DIR, "website_events.json");
const TELEGRAM_UPDATES_FILE = path.join(DATA_DIR, "telegram_updates.json");
const PUBLIC_DIR = path.join(ROOT, "public");
const ENV_FILE = path.join(ROOT, ".env");
const FACEBOOK_CONNECTION_COOKIE = "astp_fb_conn";
const FACEBOOK_COOKIE_MAX_AGE = 60 * 60 * 24 * 30;
const FACEBOOK_GRAPH_VERSION = "v20.0";
const TELEGRAM_WEBHOOK_URL = process.env.TELEGRAM_WEBHOOK_URL || "https://ai-story-traffic-platform.vercel.app/api/telegram/webhook";
const PUBLIC_BASE_URL = String(process.env.PUBLIC_BASE_URL || "https://ai-story-traffic-platform.vercel.app").replace(/\/+$/, "");
const facebookReadPermissions = [
  "pages_show_list",
  "pages_read_engagement",
  "read_insights"
];
const facebookFeedFields = [
  "id",
  "message",
  "created_time",
  "permalink_url",
  "reactions.summary(true)",
  "comments.summary(true)",
  "attachments{media_type,url}"
].join(",");
const facebookPostFieldProfiles = [
  {
    name: "engagement",
    fields: facebookFeedFields
  },
  {
    name: "content_basic",
    fields: ["id", "message", "created_time", "permalink_url"].join(",")
  },
  {
    name: "basic",
    fields: ["id", "created_time", "permalink_url"].join(",")
  },
  {
    name: "minimal",
    fields: ["id", "created_time"].join(",")
  },
  {
    name: "default",
    fields: ""
  }
];
const facebookLegacyPostsFields = [
  "id",
  "message",
  "created_time",
  "permalink_url",
  "full_picture",
  "shares",
  "likes.summary(true).limit(0)",
  "comments.summary(true).limit(0)"
].join(",");
const facebookPostEndpointOrder = ["published_posts", "posts"];

function loadLocalEnv() {
  if (process.env.LOAD_LOCAL_ENV === "false") return;
  if (!fs.existsSync(ENV_FILE)) return;
  const lines = fs.readFileSync(ENV_FILE, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const clean = line.trim();
    if (!clean || clean.startsWith("#") || !clean.includes("=")) continue;
    const [key, ...valueParts] = clean.split("=");
    if (!process.env[key]) {
      process.env[key] = valueParts.join("=").trim().replace(/^["']|["']$/g, "");
    }
  }
}

loadLocalEnv();

const categories = [
  "Семья",
  "Любовь",
  "Измена",
  "Дети",
  "Свекровь",
  "Наследство",
  "Судьба",
  "Жизненные истории"
];

const storyStatuses = new Set(["draft", "review", "approved", "scheduled", "published", "rejected"]);

function normalizeStoryStatus(status, fallback = "draft") {
  return storyStatuses.has(status) ? status : fallback;
}

const writerThemes = [
  "семья",
  "любовь",
  "измена",
  "дети",
  "свекровь",
  "наследство",
  "бедность",
  "богатство",
  "судьба",
  "одиночество",
  "отношения родителей и детей"
];

const researchCategories = [
  "betrayal",
  "mother in law",
  "inheritance",
  "love",
  "war",
  "poverty to wealth",
  "unexpected ending",
  "family conflict",
  "kindness",
  "revenge"
];

const researchSourceProfiles = [
  { source: "Reddit", query: "site:reddit.com/r/relationships OR site:reddit.com/r/TrueOffMyChest" },
  { source: "News", query: "site:people.com OR site:bbc.com OR site:apnews.com" },
  { source: "Public story websites", query: "site:lovewhatmatters.com OR site:rd.com/list/true-stories" },
  { source: "Forums", query: "site:mumsnet.com OR site:city-data.com/forum" },
  { source: "Facebook public pages", query: "site:facebook.com story public post" },
  { source: "Quora", query: "site:quora.com" }
];

const researchQueryByCategory = {
  betrayal: "betrayal life story",
  "mother in law": "mother in law family story",
  inheritance: "inheritance family conflict story",
  love: "love lost and found story",
  war: "war true family story",
  "poverty to wealth": "poverty to wealth life story",
  "unexpected ending": "unexpected ending true story",
  "family conflict": "family conflict emotional story",
  kindness: "kindness emotional true story",
  revenge: "revenge family story"
};

const researchProviderOrder = [
  { id: "tavily", name: "Tavily API", env: "TAVILY_API_KEY" },
  { id: "brave", name: "Brave Search API", env: "BRAVE_SEARCH_API_KEY" },
  { id: "serpapi", name: "SerpAPI", env: "SERPAPI_KEY" },
  { id: "bing", name: "Bing Search API", env: "BING_SEARCH_API_KEY" }
];

function readStories() {
  return storageCache.stories;
}

async function writeStories(stories) {
  storageCache.stories = stories;
  writeJsonBackup(DATA_FILE, stories);
  await persistStories(stories);
}

function readFacebookPosts() {
  return storageCache.facebookPosts;
}

async function writeFacebookPosts(posts) {
  storageCache.facebookPosts = posts;
  writeJsonBackup(FACEBOOK_POSTS_FILE, posts);
  await persistFacebookPosts(posts);
}

function readCompetitors() {
  return storageCache.competitors;
}

async function writeCompetitors(competitors) {
  storageCache.competitors = competitors;
  writeJsonBackup(COMPETITORS_FILE, competitors);
  await persistCompetitors(competitors);
}

function autopilotV1BrainState() {
  return readProjectBrain().internet_research?.autopilot_v1 || {};
}

function readAutopilotV1Collection(cacheKey, brainKey) {
  const cachedItems = storageCache[cacheKey];
  if (Array.isArray(cachedItems) && cachedItems.length) return cachedItems;
  const brainItems = autopilotV1BrainState()[brainKey];
  if (Array.isArray(brainItems) && brainItems.length) return brainItems;
  return [];
}

async function writeAutopilotV1Collection(cacheKey, filePath, brainKey, items) {
  storageCache[cacheKey] = items;
  writeJsonBackup(filePath, items);
  const brain = readProjectBrain();
  const currentResearch = brain.internet_research && typeof brain.internet_research === "object"
    ? brain.internet_research
    : {};
  brain.internet_research = {
    ...currentResearch,
    autopilot_v1: {
      ...(currentResearch.autopilot_v1 || {}),
      [brainKey]: items,
      updated_at: new Date().toISOString()
    }
  };
  brain.updated_at = new Date().toISOString();
  await writeProjectBrain(brain);
  return items;
}

function readInternetResearchItems() {
  return readAutopilotV1Collection("internetResearchItems", "internet_research_items");
}

async function writeInternetResearchItems(items) {
  return writeAutopilotV1Collection("internetResearchItems", INTERNET_RESEARCH_FILE, "internet_research_items", items);
}

function readResearchStories() {
  const cachedItems = storageCache.researchStories;
  if (Array.isArray(cachedItems) && cachedItems.length) return cachedItems;
  const brainItems = autopilotV1BrainState().research_stories;
  if (Array.isArray(brainItems) && brainItems.length) return brainItems;
  return [];
}

async function writeResearchStories(stories) {
  const safeStories = stories.map((story) => {
    const { snippet, raw_content, content, full_text, ...safeStory } = story || {};
    return safeStory;
  });
  storageCache.researchStories = safeStories;
  writeJsonBackup(RESEARCH_STORIES_FILE, safeStories);
  await persistResearchStories(safeStories);
  const brain = readProjectBrain();
  const currentResearch = brain.internet_research && typeof brain.internet_research === "object"
    ? brain.internet_research
    : {};
  brain.internet_research = {
    ...currentResearch,
    autopilot_v1: {
      ...(currentResearch.autopilot_v1 || {}),
      research_stories: safeStories.slice(0, 100),
      updated_at: new Date().toISOString()
    }
  };
  brain.updated_at = new Date().toISOString();
  await writeProjectBrain(brain);
  await learnStoryDnaFromResearchStories(safeStories);
  await autoSyncProjectBrainV2({ sources: ["research"], reason: "research_saved" });
  return safeStories;
}

function readStoryDna() {
  return storageCache.storyDna || [];
}

async function writeStoryDna(items) {
  storageCache.storyDna = items;
  writeJsonBackup(STORY_DNA_FILE, items);
  await persistStoryDna(items);
  await learnEmotionTimelinesFromStoryDna(items);
  return items;
}

function readStoryIdeas() {
  return readAutopilotV1Collection("storyIdeas", "story_ideas");
}

async function writeStoryIdeas(items) {
  return writeAutopilotV1Collection("storyIdeas", STORY_IDEAS_FILE, "story_ideas", items);
}

function readGeneratedStories() {
  return readAutopilotV1Collection("generatedStories", "generated_stories");
}

async function writeGeneratedStories(items) {
  const prior = new Map(storageCache.generatedStories.map(item => [item.id, item]));
  await persistGeneratedStories(items.filter(item => prior.get(item.id) !== item));
  storageCache.generatedStories = items;
  writeJsonBackup(GENERATED_STORIES_FILE, items);
  const brain = readProjectBrain();
  const currentResearch = brain.internet_research && typeof brain.internet_research === "object"
    ? brain.internet_research
    : {};
  brain.internet_research = {
    ...currentResearch,
    autopilot_v1: {
      ...(currentResearch.autopilot_v1 || {}),
      generated_stories: items.slice(0, 100),
      updated_at: new Date().toISOString()
    }
  };
  brain.updated_at = new Date().toISOString();
  await writeProjectBrain(brain);
  return items;
}

function readImageQueue() {
  return readAutopilotV1Collection("imageQueue", "image_queue");
}

async function writeImageQueue(items) {
  storageCache.imageQueue = items;
  writeJsonBackup(IMAGE_QUEUE_FILE, items);
  await persistImageQueue(items);
  const brain = readProjectBrain();
  const currentResearch = brain.internet_research && typeof brain.internet_research === "object"
    ? brain.internet_research
    : {};
  brain.internet_research = {
    ...currentResearch,
    autopilot_v1: {
      ...(currentResearch.autopilot_v1 || {}),
      image_queue: items.slice(0, 120),
      updated_at: new Date().toISOString()
    }
  };
  brain.updated_at = new Date().toISOString();
  await writeProjectBrain(brain);
  return items;
}

function readGeneratedImages() {
  return storageCache.generatedImages || [];
}

async function writeGeneratedImages(items) {
  storageCache.generatedImages = items;
  writeJsonBackup(GENERATED_IMAGES_FILE, items);
  await persistGeneratedImages(items);
  return items;
}

function readVisualConcepts() {
  return storageCache.visualConcepts || [];
}

async function writeVisualConcepts(items) {
  storageCache.visualConcepts = items;
  writeJsonBackup(VISUAL_CONCEPTS_FILE, items);
  await persistVisualConcepts(items);
  return items;
}

function readVisualQualityReviews() {
  return storageCache.visualQualityReviews || [];
}

async function writeVisualQualityReviews(items) {
  storageCache.visualQualityReviews = items;
  writeJsonBackup(VISUAL_QUALITY_REVIEWS_FILE, items);
  await persistVisualQualityReviews(items);
  return items;
}

function readContentPlan() {
  return readAutopilotV1Collection("contentPlan", "content_plan");
}

async function writeContentPlan(items) {
  return writeAutopilotV1Collection("contentPlan", CONTENT_PLAN_FILE, "content_plan", items);
}

function readScheduledPosts() {
  return readAutopilotV1Collection("scheduledPosts", "scheduled_posts");
}

async function writeScheduledPosts(items) {
  storageCache.scheduledPosts = items;
  writeJsonBackup(SCHEDULED_POSTS_FILE, items);
  await persistScheduledPosts(items);
  const brain = readProjectBrain();
  const currentResearch = brain.internet_research && typeof brain.internet_research === "object"
    ? brain.internet_research
    : {};
  brain.internet_research = {
    ...currentResearch,
    autopilot_v1: {
      ...(currentResearch.autopilot_v1 || {}),
      scheduled_posts: items.slice(0, 120),
      updated_at: new Date().toISOString()
    }
  };
  brain.updated_at = new Date().toISOString();
  await writeProjectBrain(brain);
  return items;
}

function readPublishingPackages() {
  return readAutopilotV1Collection("publishingPackages", "publishing_packages");
}

async function writePublishingPackages(items) {
  storageCache.publishingPackages = items;
  writeJsonBackup(PUBLISHING_PACKAGES_FILE, items);
  await persistPublishingPackages(items);
  const brain = readProjectBrain();
  const currentResearch = brain.internet_research && typeof brain.internet_research === "object"
    ? brain.internet_research
    : {};
  brain.internet_research = {
    ...currentResearch,
    autopilot_v1: {
      ...(currentResearch.autopilot_v1 || {}),
      publishing_packages: items.slice(0, 120),
      updated_at: new Date().toISOString()
    }
  };
  brain.updated_at = new Date().toISOString();
  await writeProjectBrain(brain);
  return items;
}

function readPrepublishPreviews() {
  return storageCache.prepublishPreviews || [];
}

async function writePrepublishPreviews(items) {
  storageCache.prepublishPreviews = items;
  writeJsonBackup(PREPUBLISH_PREVIEWS_FILE, items);
  await persistPrepublishPreviews(items);
  return items;
}

function readStyleBrainProfiles() {
  return storageCache.styleBrainProfiles || [];
}

async function writeStyleBrainProfiles(items) {
  storageCache.styleBrainProfiles = items;
  writeJsonBackup(STYLE_BRAIN_PROFILES_FILE, items);
  await persistStyleBrainProfiles(items);
  return items;
}

function readContentSafetyReviews() {
  return storageCache.contentSafetyReviews || [];
}

async function writeContentSafetyReviews(items) {
  const prior = new Map(storageCache.contentSafetyReviews.map(item => [item.id, item]));
  await persistContentSafetyReviews(items.filter(item => prior.get(item.id) !== item));
  storageCache.contentSafetyReviews = items;
  writeJsonBackup(CONTENT_SAFETY_REVIEWS_FILE, items);
  return items;
}

function readEditorialReviews() {
  return storageCache.editorialReviews || [];
}

async function writeEditorialReviews(items) {
  storageCache.editorialReviews = items;
  writeJsonBackup(EDITORIAL_REVIEWS_FILE, items);
  await persistEditorialReviews(items);
  return items;
}

function readEmotionTimelines() {
  return storageCache.emotionTimelines || [];
}

async function writeEmotionTimelines(items) {
  storageCache.emotionTimelines = items;
  writeJsonBackup(EMOTION_TIMELINE_FILE, items);
  await persistEmotionTimelines(items);
  return items;
}

function readWebsiteEvents() {
  return storageCache.websiteEvents || [];
}

async function writeWebsiteEvents(items) {
  storageCache.websiteEvents = items;
  writeJsonBackup(WEBSITE_EVENTS_FILE, items);
  await persistWebsiteEvents(items);
  return items;
}

function readTelegramUpdates() {
  return storageCache.telegramUpdates || [];
}

async function writeTelegramUpdates(items) {
  storageCache.telegramUpdates = items;
  writeJsonBackup(TELEGRAM_UPDATES_FILE, items);
  await persistTelegramUpdates(items);
  return items;
}

function readJsonArray(filePath) {
  if (!fs.existsSync(filePath)) return [];
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function readJsonObject(filePath, fallback = {}) {
  if (!fs.existsSync(filePath)) return fallback;
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return fallback;
  }
}

function writeJsonBackup(filePath, data) {
  if (process.env.VERCEL) return;
  try {
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), "utf8");
  } catch (error) {
    console.warn(`Local JSON backup write skipped: ${error.message}`);
  }
}

const storageCache = {
  stories: readJsonArray(DATA_FILE),
  facebookPosts: readJsonArray(FACEBOOK_POSTS_FILE),
  competitors: readJsonArray(COMPETITORS_FILE),
  internetResearchItems: readJsonArray(INTERNET_RESEARCH_FILE),
  researchStories: readJsonArray(RESEARCH_STORIES_FILE),
  storyDna: readJsonArray(STORY_DNA_FILE),
  generatedStories: readJsonArray(GENERATED_STORIES_FILE),
  storyIdeas: readJsonArray(STORY_IDEAS_FILE),
  imageQueue: readJsonArray(IMAGE_QUEUE_FILE),
  generatedImages: readJsonArray(GENERATED_IMAGES_FILE),
  visualConcepts: readJsonArray(VISUAL_CONCEPTS_FILE),
  visualQualityReviews: readJsonArray(VISUAL_QUALITY_REVIEWS_FILE),
  contentPlan: readJsonArray(CONTENT_PLAN_FILE),
  scheduledPosts: readJsonArray(SCHEDULED_POSTS_FILE),
  publishingPackages: readJsonArray(PUBLISHING_PACKAGES_FILE),
  prepublishPreviews: readJsonArray(PREPUBLISH_PREVIEWS_FILE),
  styleBrainProfiles: readJsonArray(STYLE_BRAIN_PROFILES_FILE),
  contentSafetyReviews: readJsonArray(CONTENT_SAFETY_REVIEWS_FILE),
  emotionTimelines: readJsonArray(EMOTION_TIMELINE_FILE),
  editorialReviews: readJsonArray(EDITORIAL_REVIEWS_FILE),
  websiteEvents: readJsonArray(WEBSITE_EVENTS_FILE),
  telegramUpdates: readJsonArray(TELEGRAM_UPDATES_FILE),
  projectBrain: fs.existsSync(PROJECT_BRAIN_FILE)
    ? JSON.parse(fs.readFileSync(PROJECT_BRAIN_FILE, "utf8"))
    : {
        best_topics: [],
        best_images: [],
        best_times: [],
        best_titles: [],
        best_emotions: [],
        best_publications: [],
        best_ctr: [],
        best_lengths: [],
        best_story_formats: [],
        successful_stories: [],
        unsuccessful_stories: [],
        audience_analytics: {},
        competitor_analytics: {},
        internet_research: {},
        publication_statistics: {},
        data_quality: {},
        work_history: [],
        autopilot_runs: [],
        recommendations: [],
        updated_at: null
      },
  facebookConnection: readJsonObject(FACEBOOK_CONNECTION_FILE, {})
};

let pgPool = null;
let storageMode = process.env.VERCEL ? "unavailable" : "json_local_fallback";
let storageLastError = "";

function clearProductionRuntimeDataWhenStorageUnavailable() {
  if (!process.env.VERCEL) return;
  for (const key of Object.keys(storageCache)) {
    if (Array.isArray(storageCache[key])) storageCache[key] = [];
  }
  storageCache.facebookConnection = {};
  storageCache.projectBrain = {
    best_topics: [],
    best_images: [],
    best_times: [],
    best_titles: [],
    best_emotions: [],
    best_publications: [],
    best_ctr: [],
    best_lengths: [],
    best_story_formats: [],
    successful_stories: [],
    unsuccessful_stories: [],
    audience_analytics: {},
    competitor_analytics: {},
    internet_research: {},
    publication_statistics: {},
    data_quality: { status: "unavailable", reason: "postgres_not_connected" },
    work_history: [],
    autopilot_runs: [],
    recommendations: [],
    updated_at: null
  };
}

function pgColumnDate(value, fallback = new Date().toISOString()) {
  return value || fallback;
}

async function runDatabaseMigrations(pool = pgPool) {
  if (!pool) return { ok: false, files: [], error: "PostgreSQL pool is not connected." };
  const migrationsDir = path.join(ROOT, "migrations");
  const files = fs.existsSync(migrationsDir)
    ? fs.readdirSync(migrationsDir).filter((file) => file.endsWith(".sql")).sort()
    : [];
  try {
    for (const file of files) {
      const sql = fs.readFileSync(path.join(migrationsDir, file), "utf8");
      if (sql.trim()) await pool.query(sql);
    }
    return { ok: true, files, error: "" };
  } catch (error) {
    return { ok: false, files, error: error.message };
  }
}

async function initializeStorage() {
  if (!process.env.DATABASE_URL) {
    storageMode = process.env.VERCEL ? "unavailable" : "json_local_fallback";
    storageLastError = process.env.VERCEL ? "DATABASE_URL is missing in the production environment." : "";
    clearProductionRuntimeDataWhenStorageUnavailable();
    console.log(process.env.VERCEL
      ? "Storage: unavailable in production because DATABASE_URL is missing."
      : "Storage: explicit local JSON fallback. Set DATABASE_URL to use PostgreSQL.");
    return;
  }
  try {
    const { Pool } = require("pg");
    pgPool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: process.env.DATABASE_SSL === "false" ? false : { rejectUnauthorized: false }
    });
    await pgPool.query("select 1");
    const migrationResult = await runDatabaseMigrations(pgPool);
    if (!migrationResult.ok) {
      throw new Error(`Database migrations failed: ${migrationResult.error}`);
    }
    await ensureResearchStoriesTable();
    await ensureStoryDnaTable();
    await ensureGeneratedStoriesTable();
    await ensureImageQueueTable();
    await ensureGeneratedImagesTable();
    await ensureVisualConceptsTable();
    await ensureVisualQualityReviewsTable();
    await ensureScheduledPostsTable();
    await ensurePublishingPackagesTable();
    await ensurePrepublishPreviewsTable();
    await ensureStyleBrainProfilesTable();
    await ensureContentSafetyReviewsTable();
    await ensureEditorialReviewsTable();
    await ensureEmotionTimelineTable();
    await ensureWebsiteEventsTable();
    await ensureTelegramUpdatesTable();
    storageMode = "postgres";
    storageCache.stories = (await pgPool.query("select * from stories order by created_at desc")).rows;
    storageCache.facebookPosts = (await pgPool.query("select * from facebook_posts order by total_score desc, published_at desc")).rows;
    storageCache.competitors = (await pgPool.query("select * from competitors order by created_at desc")).rows.map((row) => ({
      ...row,
      followers_count: row.followers_count || 0,
      category: row.category || "Facebook-страница"
    }));
    storageCache.researchStories = (await pgPool.query("select * from research_stories order by viral_score desc, similarity_score desc, created_at desc")).rows.map((row) => ({
      ...row,
      keywords: Array.isArray(row.keywords) ? row.keywords : []
    }));
    storageCache.storyDna = (await pgPool.query("select * from story_dna order by viral_score desc, engagement_score desc, created_at desc")).rows.map(normalizeStoryDnaRow);
    storageCache.generatedStories = (await pgPool.query("select * from generated_stories order by created_at desc")).rows.map(normalizeGeneratedStoryRow);
    storageCache.imageQueue = (await pgPool.query("select * from image_queue order by created_at desc")).rows.map(normalizeImageQueueRow);
    storageCache.generatedImages = (await pgPool.query("select * from generated_images order by created_at desc")).rows.map(normalizeGeneratedImageRow);
    storageCache.visualConcepts = (await pgPool.query("select * from visual_concepts order by created_at desc")).rows.map(normalizeVisualConceptRow);
    storageCache.visualQualityReviews = (await pgPool.query("select * from visual_quality_reviews order by created_at desc")).rows.map(normalizeVisualQualityReviewRow);
    storageCache.scheduledPosts = (await pgPool.query("select * from scheduled_posts order by scheduled_time asc, created_at desc")).rows;
    storageCache.publishingPackages = (await pgPool.query("select * from publishing_packages order by created_at desc")).rows.map(normalizePublishingPackageRow);
    storageCache.prepublishPreviews = (await pgPool.query("select * from prepublish_previews order by created_at desc")).rows.map(normalizePrepublishPreviewRow);
    storageCache.styleBrainProfiles = (await pgPool.query("select * from style_brain_profiles order by created_at desc")).rows.map(normalizeStyleBrainProfileRow);
    storageCache.contentSafetyReviews = (await pgPool.query("select * from content_safety_reviews order by created_at desc")).rows.map(normalizeContentSafetyReviewRow);
    storageCache.editorialReviews = (await pgPool.query("select * from editorial_reviews order by created_at desc")).rows.map(normalizeEditorialReviewRow);
    storageCache.emotionTimelines = (await pgPool.query("select * from emotion_timeline order by created_at desc")).rows.map(normalizeEmotionTimelineRow);
    storageCache.websiteEvents = (await pgPool.query("select * from website_events order by created_at desc")).rows;
    storageCache.telegramUpdates = (await pgPool.query("select * from telegram_updates order by processed_at desc limit 500")).rows;
    const brain = (await pgPool.query("select * from project_brain where id = 'main'")).rows[0];
    if (brain) {
      storageCache.projectBrain = {
        best_topics: brain.best_topics || [],
        best_images: brain.best_images || [],
        best_times: brain.best_times || [],
        best_titles: brain.best_titles || [],
        best_emotions: brain.best_emotions || [],
        best_publications: brain.best_publications || [],
        best_ctr: brain.best_ctr || [],
        best_lengths: brain.best_lengths || [],
        best_story_formats: brain.best_story_formats || [],
        successful_stories: brain.successful_stories || [],
        unsuccessful_stories: brain.unsuccessful_stories || [],
        audience_analytics: brain.audience_analytics || {},
        competitor_analytics: brain.competitor_analytics || {},
        internet_research: brain.internet_research || {},
        publication_statistics: brain.publication_statistics || {},
        data_quality: brain.data_quality || {},
        work_history: brain.work_history || [],
        autopilot_runs: brain.autopilot_runs || [],
        recommendations: brain.recommendations || [],
        updated_at: brain.updated_at
      };
    }
    const facebookConnection = (await pgPool.query("select connection from facebook_connection where id = 'main'")).rows[0];
    if (facebookConnection?.connection) {
      storageCache.facebookConnection = facebookConnection.connection;
    }
    console.log("Storage: PostgreSQL mode.");
  } catch (error) {
    pgPool = null;
    storageMode = process.env.VERCEL ? "unavailable" : "json_local_fallback";
    storageLastError = error.message;
    clearProductionRuntimeDataWhenStorageUnavailable();
    console.warn(process.env.VERCEL
      ? `Storage: PostgreSQL unavailable in production. ${error.message}`
      : `Storage: PostgreSQL unavailable, using explicit local JSON fallback. ${error.message}`);
  }
}

async function ensureResearchStoriesTable() {
  if (!pgPool) return;
  await pgPool.query(`
    create table if not exists research_stories (
      id text primary key,
      title text not null,
      url text not null unique,
      source text,
      summary text,
      emotion text,
      keywords jsonb not null default '[]'::jsonb,
      viral_score integer not null default 0,
      similarity_score integer not null default 0,
      category text,
      emotional_intensity integer not null default 0,
      story_structure text,
      surprise_factor integer not null default 0,
      source_status text,
      provider text,
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now()
    );
    alter table research_stories add column if not exists source_status text;
    alter table research_stories add column if not exists provider text;
    create index if not exists research_stories_viral_score_idx on research_stories (viral_score desc);
    create index if not exists research_stories_similarity_score_idx on research_stories (similarity_score desc);
    create index if not exists research_stories_category_idx on research_stories (category);
  `);
}

async function ensureStoryDnaTable() {
  if (!pgPool) return;
  await pgPool.query(`
    create table if not exists story_dna (
      id text primary key,
      source_type text not null default 'website',
      source_reference text not null unique,
      emotion text,
      main_theme text,
      secondary_theme text,
      hook_type text,
      conflict_type text,
      twist_type text,
      ending_type text,
      characters jsonb not null default '[]'::jsonb,
      age_group text,
      family_structure text,
      dialogue_density integer not null default 0,
      story_length text,
      emotion_curve jsonb not null default '[]'::jsonb,
      viral_score integer not null default 0,
      engagement_score integer not null default 0,
      comments_score integer not null default 0,
      shares_score integer not null default 0,
      originality_score integer not null default 100,
      structure_analysis jsonb not null default '{}'::jsonb,
      created_at timestamptz not null default now()
    );
    alter table story_dna add column if not exists structure_analysis jsonb not null default '{}'::jsonb;
    create index if not exists story_dna_source_type_idx on story_dna (source_type);
    create index if not exists story_dna_emotion_idx on story_dna (emotion);
    create index if not exists story_dna_main_theme_idx on story_dna (main_theme);
    create index if not exists story_dna_hook_type_idx on story_dna (hook_type);
    create index if not exists story_dna_viral_score_idx on story_dna (viral_score desc);
  `);
}

async function ensureGeneratedStoriesTable() {
  if (!pgPool) return;
  await pgPool.query(`
    create table if not exists generated_stories (
      id text primary key,
      title text not null,
      category text,
      emotion text,
      length text,
      hook text,
      full_story text,
      moral text,
      image_prompt text,
      viral_prediction_score integer not null default 0,
      why_it_should_work text,
      research_signals jsonb not null default '[]'::jsonb,
      facebook_signals jsonb not null default '[]'::jsonb,
      status text not null default 'needs_approval',
      approval_required boolean not null default true,
      publish_allowed boolean not null default false,
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now()
    );
    alter table generated_stories add column if not exists parent_draft_id text;
    alter table generated_stories add column if not exists revision_type text;
    alter table generated_stories add column if not exists revision_number integer not null default 0;
    alter table generated_stories add column if not exists rewrite_reason text;
    alter table generated_stories add column if not exists previous_editorial_score integer not null default 0;
    alter table generated_stories add column if not exists expected_editorial_score integer not null default 0;
    alter table generated_stories add column if not exists second_pass_used boolean not null default false;
    alter table generated_stories add column if not exists final_editorial_score integer not null default 0;
    alter table generated_stories add column if not exists final_safety_recommendation text;
    alter table generated_stories add column if not exists story_quality jsonb;
    create index if not exists generated_stories_category_idx on generated_stories (category);
    create index if not exists generated_stories_score_idx on generated_stories (viral_prediction_score desc);
    create index if not exists generated_stories_created_at_idx on generated_stories (created_at desc);
    create index if not exists generated_stories_parent_draft_idx on generated_stories (parent_draft_id);
    create index if not exists generated_stories_revision_type_idx on generated_stories (revision_type);
    create index if not exists generated_stories_second_pass_idx on generated_stories (second_pass_used);
  `);
}

async function ensureImageQueueTable() {
  if (!pgPool) return;
  await pgPool.query(`
    create table if not exists image_queue (
      id text primary key,
      draft_id text,
      generated_story_id text,
      story_idea_id text,
      story_title text,
      prompt text not null,
      style text,
      status text not null default 'needs_approval',
      generated_image_url text,
      visual_analysis jsonb not null default '{}'::jsonb,
      approval_required boolean not null default true,
      publish_allowed boolean not null default false,
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now()
    );
    alter table image_queue add column if not exists draft_id text;
    alter table image_queue add column if not exists generated_story_id text;
    alter table image_queue add column if not exists story_idea_id text;
    alter table image_queue add column if not exists visual_analysis jsonb not null default '{}'::jsonb;
    alter table image_queue add column if not exists generated_image_url text;
    create index if not exists image_queue_draft_idx on image_queue (draft_id);
    create index if not exists image_queue_generated_story_idx on image_queue (generated_story_id);
    create index if not exists image_queue_status_idx on image_queue (status);
    create index if not exists image_queue_created_at_idx on image_queue (created_at desc);
  `);
}

async function ensureGeneratedImagesTable() {
  if (!pgPool) return;
  await pgPool.query(`
    create table if not exists generated_images (
      id text primary key,
      image_prompt_id text not null,
      draft_id text,
      package_id text,
      provider text not null default 'openai_images',
      prompt text not null,
      image_url text,
      status text not null default 'needs_review',
      quality_score integer not null default 0,
      created_at timestamptz not null default now()
    );
    create index if not exists generated_images_prompt_idx on generated_images (image_prompt_id);
    create index if not exists generated_images_draft_idx on generated_images (draft_id);
    create index if not exists generated_images_package_idx on generated_images (package_id);
    create index if not exists generated_images_status_idx on generated_images (status);
    create index if not exists generated_images_created_at_idx on generated_images (created_at desc);
  `);
}

async function ensureVisualConceptsTable() {
  if (!pgPool) return;
  await pgPool.query(`
    create table if not exists visual_concepts (
      id text primary key,
      draft_id text,
      package_id text,
      concept_type text not null,
      title text not null,
      description text,
      prompt text not null,
      ctr_score integer not null default 0,
      emotion_score integer not null default 0,
      realism_score integer not null default 0,
      risk_score integer not null default 0,
      rank integer not null default 0,
      status text not null default 'draft',
      critic_notes jsonb not null default '{}'::jsonb,
      created_at timestamptz not null default now()
    );
    alter table visual_concepts add column if not exists critic_notes jsonb not null default '{}'::jsonb;
    create index if not exists visual_concepts_draft_idx on visual_concepts (draft_id);
    create index if not exists visual_concepts_package_idx on visual_concepts (package_id);
    create index if not exists visual_concepts_status_idx on visual_concepts (status);
    create index if not exists visual_concepts_rank_idx on visual_concepts (rank);
    create index if not exists visual_concepts_created_at_idx on visual_concepts (created_at desc);
  `);
}

async function ensureVisualQualityReviewsTable() {
  if (!pgPool) return;
  await pgPool.query(`
    create table if not exists visual_quality_reviews (
      id text primary key,
      visual_concept_id text not null,
      package_id text,
      draft_id text,
      visual_quality_score integer not null default 0,
      artifact_risk text not null default 'medium',
      thumbnail_strength integer not null default 0,
      emotion_clarity integer not null default 0,
      recommendation text not null default 'needs_prompt_edit',
      issues_json jsonb not null default '[]'::jsonb,
      suggestions_json jsonb not null default '[]'::jsonb,
      created_at timestamptz not null default now()
    );
    create index if not exists visual_quality_reviews_concept_idx on visual_quality_reviews (visual_concept_id);
    create index if not exists visual_quality_reviews_package_idx on visual_quality_reviews (package_id);
    create index if not exists visual_quality_reviews_draft_idx on visual_quality_reviews (draft_id);
    create index if not exists visual_quality_reviews_recommendation_idx on visual_quality_reviews (recommendation);
    create index if not exists visual_quality_reviews_score_idx on visual_quality_reviews (visual_quality_score desc);
    create index if not exists visual_quality_reviews_created_at_idx on visual_quality_reviews (created_at desc);
  `);
}

async function ensureScheduledPostsTable() {
  if (!pgPool) return;
  await pgPool.query(`
    create table if not exists scheduled_posts (
      id text primary key,
      draft_id text not null,
      image_prompt_id text,
      scheduled_time timestamptz not null,
      theme text,
      emotion text,
      status text not null default 'draft',
      title text,
      rhythm_step text,
      publish_allowed boolean not null default false,
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now()
    );
    create index if not exists scheduled_posts_time_idx on scheduled_posts (scheduled_time asc);
    create index if not exists scheduled_posts_status_idx on scheduled_posts (status);
    create index if not exists scheduled_posts_draft_idx on scheduled_posts (draft_id);
  `);
}

async function ensurePublishingPackagesTable() {
  if (!pgPool) return;
  await pgPool.query(`
    create table if not exists publishing_packages (
      id text primary key,
      draft_id text not null,
      image_prompt_id text,
      schedule_id text,
      story_id text,
      campaign_id text,
      tracked_url text,
      facebook_fragment text,
      comment_text text,
      fragment_metrics jsonb not null default '{}'::jsonb,
      telegram_delivery jsonb not null default '{}'::jsonb,
      status text not null default 'review',
      publish_allowed boolean not null default false,
      approval_required boolean not null default true,
      created_at timestamptz not null default now(),
      approved_at timestamptz
    );
    alter table publishing_packages add column if not exists story_id text;
    alter table publishing_packages add column if not exists campaign_id text;
    alter table publishing_packages add column if not exists tracked_url text;
    alter table publishing_packages add column if not exists facebook_fragment text;
    alter table publishing_packages add column if not exists comment_text text;
    alter table publishing_packages add column if not exists fragment_metrics jsonb not null default '{}'::jsonb;
    alter table publishing_packages add column if not exists telegram_delivery jsonb not null default '{}'::jsonb;
    create index if not exists publishing_packages_status_idx on publishing_packages (status);
    create index if not exists publishing_packages_created_at_idx on publishing_packages (created_at desc);
    create index if not exists publishing_packages_draft_idx on publishing_packages (draft_id);
    create index if not exists publishing_packages_story_idx on publishing_packages (story_id);
    create unique index if not exists publishing_packages_campaign_idx on publishing_packages (campaign_id) where campaign_id is not null and campaign_id <> '';
  `);
}

async function ensurePrepublishPreviewsTable() {
  if (!pgPool) return;
  await pgPool.query(`
    create table if not exists prepublish_previews (
      id text primary key,
      package_id text not null,
      post_text text not null,
      image_prompt_id text,
      visual_concept_id text,
      preferred_image_prompt text,
      visual_quality_review_id text,
      visual_quality_score integer not null default 0,
      visual_quality_recommendation text,
      story_id text,
      tracked_url text,
      comment_text text,
      facebook_fragment text,
      fragment_metrics jsonb not null default '{}'::jsonb,
      scheduled_time timestamptz,
      safety_score integer not null default 0,
      editorial_score integer not null default 0,
      readiness_score integer not null default 0,
      expected_reaction text,
      risk_warnings_json jsonb not null default '[]'::jsonb,
      checklist_json jsonb not null default '[]'::jsonb,
      created_at timestamptz not null default now()
    );
    alter table prepublish_previews add column if not exists visual_concept_id text;
    alter table prepublish_previews add column if not exists preferred_image_prompt text;
    alter table prepublish_previews add column if not exists visual_quality_review_id text;
    alter table prepublish_previews add column if not exists visual_quality_score integer not null default 0;
    alter table prepublish_previews add column if not exists visual_quality_recommendation text;
    alter table prepublish_previews add column if not exists story_id text;
    alter table prepublish_previews add column if not exists tracked_url text;
    alter table prepublish_previews add column if not exists comment_text text;
    alter table prepublish_previews add column if not exists facebook_fragment text;
    alter table prepublish_previews add column if not exists fragment_metrics jsonb not null default '{}'::jsonb;
    create index if not exists prepublish_previews_package_idx on prepublish_previews (package_id);
    create index if not exists prepublish_previews_visual_concept_idx on prepublish_previews (visual_concept_id);
    create index if not exists prepublish_previews_visual_quality_idx on prepublish_previews (visual_quality_score desc);
    create index if not exists prepublish_previews_created_at_idx on prepublish_previews (created_at desc);
    create index if not exists prepublish_previews_readiness_idx on prepublish_previews (readiness_score desc);
  `);
}

async function ensureWebsiteEventsTable() {
  if (!pgPool) return;
  await pgPool.query(`
    create table if not exists website_events (
      id text primary key,
      story_id text,
      package_id text,
      campaign_id text,
      event_type text not null,
      source text,
      created_at timestamptz not null default now()
    );
    alter table stories add column if not exists source_draft_id text;
    alter table stories add column if not exists package_id text;
    alter table stories add column if not exists campaign_id text;
    create index if not exists website_events_story_idx on website_events (story_id);
    create index if not exists website_events_package_idx on website_events (package_id);
    create index if not exists website_events_campaign_idx on website_events (campaign_id);
    create index if not exists website_events_type_idx on website_events (event_type);
    create index if not exists website_events_created_at_idx on website_events (created_at desc);
    create index if not exists stories_source_draft_idx on stories (source_draft_id);
  `);
}

async function ensureTelegramUpdatesTable() {
  if (!pgPool) return;
  await pgPool.query(`
    create table if not exists telegram_updates (
      update_id bigint primary key,
      event_type text,
      status text not null default 'processing',
      error_message text,
      processed_at timestamptz not null default now()
    );
    create index if not exists telegram_updates_status_idx on telegram_updates (status);
    create index if not exists telegram_updates_processed_at_idx on telegram_updates (processed_at desc);
  `);
}

async function ensureStyleBrainProfilesTable() {
  if (!pgPool) return;
  await pgPool.query(`
    create table if not exists style_brain_profiles (
      id text primary key,
      source_type text not null,
      source_reference text not null unique,
      hook_strength integer not null default 0,
      opening_style text,
      dialogue_density integer not null default 0,
      sentence_rhythm text,
      paragraph_rhythm text,
      emotional_intensity integer not null default 0,
      emotion_curve jsonb not null default '[]'::jsonb,
      conflict_speed integer not null default 0,
      twist_strength integer not null default 0,
      ending_strength integer not null default 0,
      human_realism_score integer not null default 0,
      boring_risk integer not null default 0,
      facebook_readability_score integer not null default 0,
      created_at timestamptz not null default now()
    );
    create index if not exists style_brain_profiles_source_type_idx on style_brain_profiles (source_type);
    create index if not exists style_brain_profiles_hook_strength_idx on style_brain_profiles (hook_strength desc);
    create index if not exists style_brain_profiles_human_realism_idx on style_brain_profiles (human_realism_score desc);
    create index if not exists style_brain_profiles_boring_risk_idx on style_brain_profiles (boring_risk asc);
    create index if not exists style_brain_profiles_readability_idx on style_brain_profiles (facebook_readability_score desc);
  `);
}

async function ensureContentSafetyReviewsTable() {
  if (!pgPool) return;
  await pgPool.query(`
    create table if not exists content_safety_reviews (
      id text primary key,
      draft_id text,
      package_id text,
      safety_score integer not null default 0,
      originality_score integer not null default 0,
      facebook_risk text not null default 'low',
      quality_risk text not null default 'low',
      policy_risk text not null default 'low',
      recommendation text not null default 'needs_edit',
      issues_json jsonb not null default '[]'::jsonb,
      suggestions_json jsonb not null default '[]'::jsonb,
      created_at timestamptz not null default now()
    );
    create index if not exists content_safety_reviews_draft_idx on content_safety_reviews (draft_id);
    create index if not exists content_safety_reviews_package_idx on content_safety_reviews (package_id);
    create index if not exists content_safety_reviews_recommendation_idx on content_safety_reviews (recommendation);
    create index if not exists content_safety_reviews_safety_score_idx on content_safety_reviews (safety_score desc);
    create index if not exists content_safety_reviews_created_at_idx on content_safety_reviews (created_at desc);
  `);
}

async function ensureEditorialReviewsTable() {
  if (!pgPool) return;
  await pgPool.query(`
    create table if not exists editorial_reviews (
      id text primary key,
      draft_id text not null,
      hook_score integer not null default 0,
      opening_score integer not null default 0,
      emotion_score integer not null default 0,
      dialogue_score integer not null default 0,
      rhythm_score integer not null default 0,
      twist_score integer not null default 0,
      ending_score integer not null default 0,
      human_score integer not null default 0,
      facebook_score integer not null default 0,
      originality_score integer not null default 0,
      editorial_score integer not null default 0,
      reader_retention_prediction integer not null default 0,
      comment_prediction integer not null default 0,
      share_prediction integer not null default 0,
      publication_readiness text not null default 'needs_edit',
      strengths_json jsonb not null default '[]'::jsonb,
      weaknesses_json jsonb not null default '[]'::jsonb,
      improvement_plan_json jsonb not null default '[]'::jsonb,
      created_at timestamptz not null default now()
    );
    create index if not exists editorial_reviews_draft_idx on editorial_reviews (draft_id);
    create index if not exists editorial_reviews_score_idx on editorial_reviews (editorial_score desc);
    create index if not exists editorial_reviews_readiness_idx on editorial_reviews (publication_readiness);
    create index if not exists editorial_reviews_created_at_idx on editorial_reviews (created_at desc);
  `);
}

async function ensureEmotionTimelineTable() {
  if (!pgPool) return;
  await pgPool.query(`
    create table if not exists emotion_timeline (
      id text primary key,
      draft_id text,
      story_dna_id text,
      source_type text,
      source_reference text not null unique,
      emotion_0 text,
      emotion_10 text,
      emotion_20 text,
      emotion_30 text,
      emotion_40 text,
      emotion_50 text,
      emotion_60 text,
      emotion_70 text,
      emotion_80 text,
      emotion_90 text,
      emotion_100 text,
      peak_emotion text,
      peak_position integer not null default 70,
      emotion_volatility integer not null default 0,
      slow_build_score integer not null default 0,
      fast_build_score integer not null default 0,
      ending_satisfaction integer not null default 0,
      reader_recovery integer not null default 0,
      created_at timestamptz not null default now()
    );
    create index if not exists emotion_timeline_draft_idx on emotion_timeline (draft_id);
    create index if not exists emotion_timeline_story_dna_idx on emotion_timeline (story_dna_id);
    create index if not exists emotion_timeline_source_type_idx on emotion_timeline (source_type);
    create index if not exists emotion_timeline_peak_emotion_idx on emotion_timeline (peak_emotion);
    create index if not exists emotion_timeline_peak_position_idx on emotion_timeline (peak_position);
    create index if not exists emotion_timeline_created_at_idx on emotion_timeline (created_at desc);
  `);
}

async function persistStories(stories) {
  if (!pgPool) return;
  try {
    for (const story of stories) {
      await pgPool.query(
        `insert into stories (
          id, title, slug, short_code, category, image, facebook_text, website_text, comment_text,
          status, views, clicks, ai_assistant_notes, seo_title, seo_description, source_draft_id,
          package_id, campaign_id, created_at, updated_at
        ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)
        on conflict (id) do update set
          title = excluded.title,
          slug = excluded.slug,
          short_code = excluded.short_code,
          category = excluded.category,
          image = excluded.image,
          facebook_text = excluded.facebook_text,
          website_text = excluded.website_text,
          comment_text = excluded.comment_text,
          status = excluded.status,
          views = excluded.views,
          clicks = excluded.clicks,
          ai_assistant_notes = excluded.ai_assistant_notes,
          seo_title = excluded.seo_title,
          seo_description = excluded.seo_description,
          source_draft_id = excluded.source_draft_id,
          package_id = excluded.package_id,
          campaign_id = excluded.campaign_id,
          updated_at = excluded.updated_at`,
        [
          story.id,
          story.title,
          story.slug,
          story.short_code || null,
          story.category,
          story.image,
          story.facebook_text,
          story.website_text,
          story.comment_text,
          story.status,
          Number(story.views || 0),
          Number(story.clicks || 0),
          story.ai_assistant_notes || "",
          story.seo_title || "",
          story.seo_description || "",
          story.source_draft_id || "",
          story.package_id || "",
          story.campaign_id || "",
          pgColumnDate(story.created_at),
          pgColumnDate(story.updated_at)
        ]
      );
    }
  } catch (error) {
    console.warn(`PostgreSQL story persist failed: ${error.message}`);
  }
}

async function persistFacebookPosts(posts) {
  if (!pgPool) return;
  try {
    for (const post of posts) {
      await pgPool.query(
        `insert into facebook_posts (
          id, facebook_post_id, message, permalink_url, published_at, likes_count, comments_count,
          shares_count, reach_count, link_clicks_count, total_score, image_url, detected_topic,
          detected_emotion, image_analysis, text_length, paragraphs_count, created_at, updated_at
        ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)
        on conflict (facebook_post_id) do update set
          message = excluded.message,
          permalink_url = excluded.permalink_url,
          published_at = excluded.published_at,
          likes_count = excluded.likes_count,
          comments_count = excluded.comments_count,
          shares_count = excluded.shares_count,
          reach_count = excluded.reach_count,
          link_clicks_count = excluded.link_clicks_count,
          total_score = excluded.total_score,
          image_url = excluded.image_url,
          detected_topic = excluded.detected_topic,
          detected_emotion = excluded.detected_emotion,
          image_analysis = excluded.image_analysis,
          text_length = excluded.text_length,
          paragraphs_count = excluded.paragraphs_count,
          updated_at = excluded.updated_at`,
        [
          post.id,
          post.facebook_post_id,
          post.message || "",
          post.permalink_url || "",
          post.published_at || post.created_time || null,
          Number(post.likes_count || 0),
          Number(post.comments_count || 0),
          Number(post.shares_count || 0),
          Number(post.reach_count || 0),
          Number(post.link_clicks_count || 0),
          Number(post.total_score || 0),
          post.image_url || "",
          post.detected_topic || "",
          post.detected_emotion || "",
          JSON.stringify(post.image_analysis || {}),
          Number(post.text_length || 0),
          Number(post.paragraphs_count || 0),
          pgColumnDate(post.created_at),
          pgColumnDate(post.updated_at)
        ]
      );
    }
  } catch (error) {
    console.warn(`PostgreSQL facebook_posts persist failed: ${error.message}`);
  }
}

async function persistCompetitors(competitors) {
  if (!pgPool) return;
  try {
    for (const competitor of competitors) {
      const analysis = competitorSignals(competitor);
      await pgPool.query(
        `insert into competitors (
          id, name, url, category, followers_count, average_likes, average_comments, average_shares,
          popular_topics, popular_image_types, posting_frequency, notes, created_at, updated_at
        ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
        on conflict (id) do update set
          name = excluded.name,
          url = excluded.url,
          category = excluded.category,
          followers_count = excluded.followers_count,
          popular_topics = excluded.popular_topics,
          popular_image_types = excluded.popular_image_types,
          posting_frequency = excluded.posting_frequency,
          notes = excluded.notes,
          updated_at = excluded.updated_at`,
        [
          competitor.id,
          competitor.name,
          competitor.url,
          competitor.category || "Facebook-страница",
          Number(competitor.followers_count || 0),
          Number(competitor.average_likes || 0),
          Number(competitor.average_comments || 0),
          Number(competitor.average_shares || 0),
          JSON.stringify([analysis.topic]),
          JSON.stringify([analysis.imageStyle]),
          analysis.frequencyHint,
          competitor.notes || "",
          pgColumnDate(competitor.added_at || competitor.created_at),
          pgColumnDate(competitor.updated_at)
        ]
      );
    }
  } catch (error) {
    console.warn(`PostgreSQL competitors persist failed: ${error.message}`);
  }
}

async function persistResearchStories(stories) {
  if (!pgPool) return;
  try {
    await ensureResearchStoriesTable();
    for (const story of stories) {
      await pgPool.query(
        `insert into research_stories (
          id, title, url, source, summary, emotion, keywords, viral_score, similarity_score,
          category, emotional_intensity, story_structure, surprise_factor, source_status, provider, created_at, updated_at
        ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
        on conflict (url) do update set
          title = excluded.title,
          source = excluded.source,
          summary = excluded.summary,
          emotion = excluded.emotion,
          keywords = excluded.keywords,
          viral_score = excluded.viral_score,
          similarity_score = excluded.similarity_score,
          category = excluded.category,
          emotional_intensity = excluded.emotional_intensity,
          story_structure = excluded.story_structure,
          surprise_factor = excluded.surprise_factor,
          source_status = excluded.source_status,
          provider = excluded.provider,
          updated_at = excluded.updated_at`,
        [
          story.id || crypto.randomUUID(),
          story.title || "",
          story.url || story.source_url || "",
          story.source || "",
          story.summary || "",
          story.emotion || story.emotional_angle || "",
          JSON.stringify(Array.isArray(story.keywords) ? story.keywords : []),
          Number(story.viral_score || 0),
          Number(story.similarity_score || 0),
          story.category || "",
          Number(story.emotional_intensity || 0),
          story.story_structure || "",
          Number(story.surprise_factor || 0),
          story.source_status || "",
          story.provider || "",
          pgColumnDate(story.created_at),
          pgColumnDate(story.updated_at)
        ]
      );
    }
  } catch (error) {
    console.warn(`PostgreSQL research_stories persist failed: ${error.message}`);
  }
}

function normalizeStoryDnaRow(row = {}) {
  return {
    ...row,
    characters: Array.isArray(row.characters) ? row.characters : [],
    emotion_curve: Array.isArray(row.emotion_curve) ? row.emotion_curve : [],
    structure_analysis: row.structure_analysis && typeof row.structure_analysis === "object" ? row.structure_analysis : {}
  };
}

async function persistStoryDna(items) {
  if (!pgPool) return;
  try {
    await ensureStoryDnaTable();
    for (const item of items) {
      await pgPool.query(
        `insert into story_dna (
          id, source_type, source_reference, emotion, main_theme, secondary_theme,
          hook_type, conflict_type, twist_type, ending_type, characters, age_group,
          family_structure, dialogue_density, story_length, emotion_curve, viral_score,
          engagement_score, comments_score, shares_score, originality_score, structure_analysis, created_at
        ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23)
        on conflict (source_reference) do update set
          source_type = excluded.source_type,
          emotion = excluded.emotion,
          main_theme = excluded.main_theme,
          secondary_theme = excluded.secondary_theme,
          hook_type = excluded.hook_type,
          conflict_type = excluded.conflict_type,
          twist_type = excluded.twist_type,
          ending_type = excluded.ending_type,
          characters = excluded.characters,
          age_group = excluded.age_group,
          family_structure = excluded.family_structure,
          dialogue_density = excluded.dialogue_density,
          story_length = excluded.story_length,
          emotion_curve = excluded.emotion_curve,
          viral_score = excluded.viral_score,
          engagement_score = excluded.engagement_score,
          comments_score = excluded.comments_score,
          shares_score = excluded.shares_score,
          originality_score = excluded.originality_score,
          structure_analysis = excluded.structure_analysis`,
        [
          item.id || crypto.randomUUID(),
          item.source_type || "website",
          item.source_reference || "",
          item.emotion || "",
          item.main_theme || "",
          item.secondary_theme || "",
          item.hook_type || "",
          item.conflict_type || "",
          item.twist_type || "",
          item.ending_type || "",
          JSON.stringify(Array.isArray(item.characters) ? item.characters : []),
          item.age_group || "",
          item.family_structure || "",
          Number(item.dialogue_density || 0),
          item.story_length || "",
          JSON.stringify(Array.isArray(item.emotion_curve) ? item.emotion_curve : []),
          Number(item.viral_score || 0),
          Number(item.engagement_score || 0),
          Number(item.comments_score || 0),
          Number(item.shares_score || 0),
          Number(item.originality_score || 100),
          JSON.stringify(item.structure_analysis || {}),
          pgColumnDate(item.created_at)
        ]
      );
    }
  } catch (error) {
    console.warn(`PostgreSQL story_dna persist failed: ${error.message}`);
  }
}

async function persistGeneratedStories(stories) {
  if (!pgPool) return;
  try {
    await ensureGeneratedStoriesTable();
    for (const story of stories) {
      await pgPool.query(
        `insert into generated_stories (
          id, title, category, emotion, length, hook, full_story, moral, image_prompt,
          viral_prediction_score, why_it_should_work, research_signals, facebook_signals,
          status, approval_required, publish_allowed, parent_draft_id, revision_type,
          revision_number, rewrite_reason, previous_editorial_score, expected_editorial_score,
          second_pass_used, final_editorial_score, final_safety_recommendation, created_at, updated_at, story_quality
        ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28)
        on conflict (id) do update set
          title = excluded.title,
          category = excluded.category,
          emotion = excluded.emotion,
          length = excluded.length,
          hook = excluded.hook,
          full_story = excluded.full_story,
          moral = excluded.moral,
          image_prompt = excluded.image_prompt,
          viral_prediction_score = excluded.viral_prediction_score,
          why_it_should_work = excluded.why_it_should_work,
          research_signals = excluded.research_signals,
          facebook_signals = excluded.facebook_signals,
          status = excluded.status,
          approval_required = excluded.approval_required,
          publish_allowed = excluded.publish_allowed,
          parent_draft_id = excluded.parent_draft_id,
          revision_type = excluded.revision_type,
          revision_number = excluded.revision_number,
          rewrite_reason = excluded.rewrite_reason,
          previous_editorial_score = excluded.previous_editorial_score,
          expected_editorial_score = excluded.expected_editorial_score,
          second_pass_used = excluded.second_pass_used,
          final_editorial_score = excluded.final_editorial_score,
          final_safety_recommendation = excluded.final_safety_recommendation,
          story_quality = excluded.story_quality,
          updated_at = excluded.updated_at`,
        [
          story.id || crypto.randomUUID(),
          story.title || "",
          story.category || "",
          story.emotion || "",
          story.length || "medium",
          story.hook || "",
          story.full_story || "",
          story.moral || "",
          story.image_prompt || "",
          Number(story.viral_prediction_score || 0),
          story.why_it_should_work || "",
          JSON.stringify(Array.isArray(story.research_signals) ? story.research_signals : []),
          JSON.stringify(Array.isArray(story.facebook_signals) ? story.facebook_signals : []),
          story.status || "needs_approval",
          story.approval_required !== false,
          Boolean(story.publish_allowed),
          story.parent_draft_id || "",
          story.revision_type || "",
          Number(story.revision_number || 0),
          story.rewrite_reason || "",
          Number(story.previous_editorial_score || 0),
          Number(story.expected_editorial_score || 0),
          Boolean(story.second_pass_used),
          Number(story.final_editorial_score || 0),
          story.final_safety_recommendation || "",
          pgColumnDate(story.created_at),
          pgColumnDate(story.updated_at),
          story.story_quality ? JSON.stringify(story.story_quality) : null
        ]
      );
    }
  } catch (error) {
    if (process.env.VERCEL || process.env.NODE_ENV === "production") throw error;
    console.warn(`PostgreSQL generated_stories persist failed: ${error.message}`);
  }
}

function normalizeGeneratedStoryRow(row = {}) {
  return {
    ...row,
    research_signals: Array.isArray(row.research_signals) ? row.research_signals : [],
    facebook_signals: Array.isArray(row.facebook_signals) ? row.facebook_signals : [],
    revision_number: Number(row.revision_number || 0),
    previous_editorial_score: Number(row.previous_editorial_score || 0),
    expected_editorial_score: Number(row.expected_editorial_score || 0),
    second_pass_used: Boolean(row.second_pass_used),
    final_editorial_score: Number(row.final_editorial_score || 0),
    final_safety_recommendation: row.final_safety_recommendation || "",
    approval_required: row.approval_required !== false,
    publish_allowed: Boolean(row.publish_allowed)
  };
}

async function refreshGeneratedStoriesFromDatabase() {
  if (!pgPool) return readGeneratedStories();
  try {
    await ensureGeneratedStoriesTable();
    storageCache.generatedStories = (await pgPool.query(
      "select * from generated_stories order by created_at desc"
    )).rows.map(normalizeGeneratedStoryRow);
  } catch (error) {
    console.warn(`PostgreSQL generated_stories refresh failed: ${error.message}`);
  }
  return readGeneratedStories();
}

function normalizeImageQueueRow(row = {}) {
  return {
    ...row,
    visual_analysis: row.visual_analysis && typeof row.visual_analysis === "object" ? row.visual_analysis : {},
    approval_required: row.approval_required !== false,
    publish_allowed: Boolean(row.publish_allowed)
  };
}

async function persistImageQueue(items) {
  if (!pgPool) return;
  try {
    await ensureImageQueueTable();
    for (const item of items) {
      await pgPool.query(
        `insert into image_queue (
          id, draft_id, generated_story_id, story_idea_id, story_title, prompt, style, status,
          generated_image_url, visual_analysis, approval_required, publish_allowed, created_at, updated_at
        ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
        on conflict (id) do update set
          draft_id = excluded.draft_id,
          generated_story_id = excluded.generated_story_id,
          story_idea_id = excluded.story_idea_id,
          story_title = excluded.story_title,
          prompt = excluded.prompt,
          style = excluded.style,
          status = excluded.status,
          generated_image_url = excluded.generated_image_url,
          visual_analysis = excluded.visual_analysis,
          approval_required = excluded.approval_required,
          publish_allowed = excluded.publish_allowed,
          updated_at = excluded.updated_at`,
        [
          item.id || crypto.randomUUID(),
          item.draft_id || item.generated_story_id || "",
          item.generated_story_id || item.draft_id || "",
          item.story_idea_id || "",
          item.story_title || "",
          item.prompt || "",
          item.style || "",
          item.status || "needs_approval",
          item.generated_image_url || "",
          JSON.stringify(item.visual_analysis || {}),
          item.approval_required !== false,
          Boolean(item.publish_allowed),
          pgColumnDate(item.created_at),
          pgColumnDate(item.updated_at)
        ]
      );
    }
  } catch (error) {
    console.warn(`PostgreSQL image_queue persist failed: ${error.message}`);
  }
}

function normalizeGeneratedImageRow(row = {}) {
  return {
    ...row,
    quality_score: Number(row.quality_score || 0)
  };
}

async function persistGeneratedImages(items) {
  if (!pgPool) return;
  try {
    await ensureGeneratedImagesTable();
    for (const item of items) {
      await pgPool.query(
        `insert into generated_images (
          id, image_prompt_id, draft_id, package_id, provider, prompt, image_url,
          status, quality_score, created_at
        ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
        on conflict (id) do update set
          image_prompt_id = excluded.image_prompt_id,
          draft_id = excluded.draft_id,
          package_id = excluded.package_id,
          provider = excluded.provider,
          prompt = excluded.prompt,
          image_url = excluded.image_url,
          status = excluded.status,
          quality_score = excluded.quality_score`,
        [
          item.id || crypto.randomUUID(),
          item.image_prompt_id || "",
          item.draft_id || "",
          item.package_id || "",
          item.provider || "openai_images",
          item.prompt || "",
          item.image_url || "",
          item.status || "needs_review",
          Number(item.quality_score || 0),
          pgColumnDate(item.created_at)
        ]
      );
    }
  } catch (error) {
    console.warn(`PostgreSQL generated_images persist failed: ${error.message}`);
  }
}

function normalizeVisualConceptRow(row = {}) {
  return {
    ...row,
    ctr_score: Number(row.ctr_score || 0),
    emotion_score: Number(row.emotion_score || 0),
    realism_score: Number(row.realism_score || 0),
    risk_score: Number(row.risk_score || 0),
    rank: Number(row.rank || 0),
    critic_notes: row.critic_notes && typeof row.critic_notes === "object" ? row.critic_notes : {}
  };
}

async function persistVisualConcepts(items) {
  if (!pgPool) return;
  try {
    await ensureVisualConceptsTable();
    for (const item of items) {
      await pgPool.query(
        `insert into visual_concepts (
          id, draft_id, package_id, concept_type, title, description, prompt,
          ctr_score, emotion_score, realism_score, risk_score, rank, status,
          critic_notes, created_at
        ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
        on conflict (id) do update set
          draft_id = excluded.draft_id,
          package_id = excluded.package_id,
          concept_type = excluded.concept_type,
          title = excluded.title,
          description = excluded.description,
          prompt = excluded.prompt,
          ctr_score = excluded.ctr_score,
          emotion_score = excluded.emotion_score,
          realism_score = excluded.realism_score,
          risk_score = excluded.risk_score,
          rank = excluded.rank,
          status = excluded.status,
          critic_notes = excluded.critic_notes`,
        [
          item.id || crypto.randomUUID(),
          item.draft_id || "",
          item.package_id || "",
          item.concept_type || "",
          item.title || "",
          item.description || "",
          item.prompt || "",
          Number(item.ctr_score || 0),
          Number(item.emotion_score || 0),
          Number(item.realism_score || 0),
          Number(item.risk_score || 0),
          Number(item.rank || 0),
          item.status || "draft",
          JSON.stringify(item.critic_notes || {}),
          pgColumnDate(item.created_at)
        ]
      );
    }
  } catch (error) {
    console.warn(`PostgreSQL visual_concepts persist failed: ${error.message}`);
  }
}

function normalizeVisualQualityReviewRow(row = {}) {
  return {
    ...row,
    visual_quality_score: Number(row.visual_quality_score || 0),
    thumbnail_strength: Number(row.thumbnail_strength || 0),
    emotion_clarity: Number(row.emotion_clarity || 0),
    issues_json: Array.isArray(row.issues_json) ? row.issues_json : [],
    suggestions_json: Array.isArray(row.suggestions_json) ? row.suggestions_json : []
  };
}

async function persistVisualQualityReviews(items) {
  if (!pgPool) return;
  try {
    await ensureVisualQualityReviewsTable();
    for (const item of items) {
      await pgPool.query(
        `insert into visual_quality_reviews (
          id, visual_concept_id, package_id, draft_id, visual_quality_score,
          artifact_risk, thumbnail_strength, emotion_clarity, recommendation,
          issues_json, suggestions_json, created_at
        ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
        on conflict (id) do update set
          visual_concept_id = excluded.visual_concept_id,
          package_id = excluded.package_id,
          draft_id = excluded.draft_id,
          visual_quality_score = excluded.visual_quality_score,
          artifact_risk = excluded.artifact_risk,
          thumbnail_strength = excluded.thumbnail_strength,
          emotion_clarity = excluded.emotion_clarity,
          recommendation = excluded.recommendation,
          issues_json = excluded.issues_json,
          suggestions_json = excluded.suggestions_json`,
        [
          item.id || crypto.randomUUID(),
          item.visual_concept_id || "",
          item.package_id || "",
          item.draft_id || "",
          Number(item.visual_quality_score || 0),
          item.artifact_risk || "medium",
          Number(item.thumbnail_strength || 0),
          Number(item.emotion_clarity || 0),
          item.recommendation || "needs_prompt_edit",
          JSON.stringify(Array.isArray(item.issues_json) ? item.issues_json : []),
          JSON.stringify(Array.isArray(item.suggestions_json) ? item.suggestions_json : []),
          pgColumnDate(item.created_at)
        ]
      );
    }
  } catch (error) {
    console.warn(`PostgreSQL visual_quality_reviews persist failed: ${error.message}`);
  }
}

async function persistScheduledPosts(items) {
  if (!pgPool) return;
  try {
    await ensureScheduledPostsTable();
    for (const item of items) {
      await pgPool.query(
        `insert into scheduled_posts (
          id, draft_id, image_prompt_id, scheduled_time, theme, emotion, status,
          title, rhythm_step, publish_allowed, created_at, updated_at
        ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
        on conflict (id) do update set
          draft_id = excluded.draft_id,
          image_prompt_id = excluded.image_prompt_id,
          scheduled_time = excluded.scheduled_time,
          theme = excluded.theme,
          emotion = excluded.emotion,
          status = excluded.status,
          title = excluded.title,
          rhythm_step = excluded.rhythm_step,
          publish_allowed = excluded.publish_allowed,
          updated_at = excluded.updated_at`,
        [
          item.id || crypto.randomUUID(),
          item.draft_id || "",
          item.image_prompt_id || "",
          pgColumnDate(item.scheduled_time),
          item.theme || "",
          item.emotion || "",
          item.status || "draft",
          item.title || "",
          item.rhythm_step || "",
          Boolean(item.publish_allowed),
          pgColumnDate(item.created_at),
          pgColumnDate(item.updated_at)
        ]
      );
    }
  } catch (error) {
    console.warn(`PostgreSQL scheduled_posts persist failed: ${error.message}`);
  }
}

async function deleteScheduledPostById(id) {
  if (pgPool && id) {
    try {
      await pgPool.query("delete from scheduled_posts where id = $1", [id]);
    } catch (error) {
      console.warn(`PostgreSQL scheduled_posts delete failed: ${error.message}`);
    }
  }
}

async function persistPublishingPackages(items) {
  if (!pgPool) return;
  try {
    await ensurePublishingPackagesTable();
    for (const item of items) {
      await pgPool.query(
        `insert into publishing_packages (
          id, draft_id, image_prompt_id, schedule_id, story_id, campaign_id, tracked_url,
          facebook_fragment, comment_text, fragment_metrics, telegram_delivery, status,
          publish_allowed, approval_required, created_at, approved_at
        ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
        on conflict (id) do update set
          draft_id = excluded.draft_id,
          image_prompt_id = excluded.image_prompt_id,
          schedule_id = excluded.schedule_id,
          story_id = excluded.story_id,
          campaign_id = excluded.campaign_id,
          tracked_url = excluded.tracked_url,
          facebook_fragment = excluded.facebook_fragment,
          comment_text = excluded.comment_text,
          fragment_metrics = excluded.fragment_metrics,
          telegram_delivery = excluded.telegram_delivery,
          status = excluded.status,
          publish_allowed = excluded.publish_allowed,
          approval_required = excluded.approval_required,
          approved_at = excluded.approved_at`,
        [
          item.id || crypto.randomUUID(),
          item.draft_id || "",
          item.image_prompt_id || "",
          item.schedule_id || "",
          item.story_id || "",
          item.campaign_id || "",
          item.tracked_url || "",
          item.facebook_fragment || "",
          item.comment_text || "",
          JSON.stringify(item.fragment_metrics || {}),
          JSON.stringify(item.telegram_delivery || {}),
          item.status || "review",
          Boolean(item.publish_allowed),
          item.approval_required !== false,
          pgColumnDate(item.created_at),
          item.approved_at || null
        ]
      );
    }
  } catch (error) {
    console.warn(`PostgreSQL publishing_packages persist failed: ${error.message}`);
  }
}

function normalizePublishingPackageRow(row = {}) {
  return {
    ...row,
    fragment_metrics: row.fragment_metrics && typeof row.fragment_metrics === "object" ? row.fragment_metrics : {},
    telegram_delivery: row.telegram_delivery && typeof row.telegram_delivery === "object" ? row.telegram_delivery : {},
    approval_required: row.approval_required !== false,
    publish_allowed: Boolean(row.publish_allowed)
  };
}

function normalizePrepublishPreviewRow(row = {}) {
  return {
    ...row,
    safety_score: Number(row.safety_score || 0),
    editorial_score: Number(row.editorial_score || 0),
    readiness_score: Number(row.readiness_score || 0),
    visual_quality_score: Number(row.visual_quality_score || 0),
    fragment_metrics: row.fragment_metrics && typeof row.fragment_metrics === "object" ? row.fragment_metrics : {},
    risk_warnings_json: Array.isArray(row.risk_warnings_json) ? row.risk_warnings_json : [],
    checklist_json: Array.isArray(row.checklist_json) ? row.checklist_json : []
  };
}

async function persistPrepublishPreviews(items) {
  if (!pgPool) return;
  try {
    await ensurePrepublishPreviewsTable();
    for (const item of items) {
      await pgPool.query(
        `insert into prepublish_previews (
          id, package_id, post_text, image_prompt_id, visual_concept_id, preferred_image_prompt,
          visual_quality_review_id, visual_quality_score, visual_quality_recommendation,
          story_id, tracked_url, comment_text, facebook_fragment, fragment_metrics,
          scheduled_time, safety_score,
          editorial_score, readiness_score, expected_reaction, risk_warnings_json,
          checklist_json, created_at
        ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22)
        on conflict (id) do update set
          package_id = excluded.package_id,
          post_text = excluded.post_text,
          image_prompt_id = excluded.image_prompt_id,
          visual_concept_id = excluded.visual_concept_id,
          preferred_image_prompt = excluded.preferred_image_prompt,
          visual_quality_review_id = excluded.visual_quality_review_id,
          visual_quality_score = excluded.visual_quality_score,
          visual_quality_recommendation = excluded.visual_quality_recommendation,
          story_id = excluded.story_id,
          tracked_url = excluded.tracked_url,
          comment_text = excluded.comment_text,
          facebook_fragment = excluded.facebook_fragment,
          fragment_metrics = excluded.fragment_metrics,
          scheduled_time = excluded.scheduled_time,
          safety_score = excluded.safety_score,
          editorial_score = excluded.editorial_score,
          readiness_score = excluded.readiness_score,
          expected_reaction = excluded.expected_reaction,
          risk_warnings_json = excluded.risk_warnings_json,
          checklist_json = excluded.checklist_json`,
        [
          item.id || crypto.randomUUID(),
          item.package_id || "",
          item.post_text || "",
          item.image_prompt_id || "",
          item.visual_concept_id || "",
          item.preferred_image_prompt || "",
          item.visual_quality_review_id || "",
          Number(item.visual_quality_score || 0),
          item.visual_quality_recommendation || "",
          item.story_id || "",
          item.tracked_url || "",
          item.comment_text || "",
          item.facebook_fragment || item.post_text || "",
          JSON.stringify(item.fragment_metrics || {}),
          item.scheduled_time || null,
          Number(item.safety_score || 0),
          Number(item.editorial_score || 0),
          Number(item.readiness_score || 0),
          item.expected_reaction || "",
          JSON.stringify(Array.isArray(item.risk_warnings_json) ? item.risk_warnings_json : []),
          JSON.stringify(Array.isArray(item.checklist_json) ? item.checklist_json : []),
          pgColumnDate(item.created_at)
        ]
      );
    }
  } catch (error) {
    console.warn(`PostgreSQL prepublish_previews persist failed: ${error.message}`);
  }
}

async function persistWebsiteEvents(items) {
  if (!pgPool) return;
  try {
    await ensureWebsiteEventsTable();
    for (const item of items) {
      await pgPool.query(
        `insert into website_events (
          id, story_id, package_id, campaign_id, event_type, source, created_at
        ) values ($1,$2,$3,$4,$5,$6,$7)
        on conflict (id) do nothing`,
        [
          item.id || crypto.randomUUID(),
          item.story_id || "",
          item.package_id || "",
          item.campaign_id || "",
          item.event_type || "view",
          item.source || "",
          pgColumnDate(item.created_at)
        ]
      );
    }
  } catch (error) {
    console.warn(`PostgreSQL website_events persist failed: ${error.message}`);
  }
}

async function persistTelegramUpdates(items) {
  if (!pgPool) return;
  try {
    await ensureTelegramUpdatesTable();
    for (const item of items) {
      await pgPool.query(
        `insert into telegram_updates (
          update_id, event_type, status, error_message, processed_at
        ) values ($1,$2,$3,$4,$5)
        on conflict (update_id) do update set
          event_type = excluded.event_type,
          status = excluded.status,
          error_message = excluded.error_message,
          processed_at = excluded.processed_at`,
        [
          Number(item.update_id),
          item.event_type || "",
          item.status || "processed",
          item.error_message || "",
          pgColumnDate(item.processed_at)
        ]
      );
    }
  } catch (error) {
    console.warn(`PostgreSQL telegram_updates persist failed: ${error.message}`);
  }
}

function normalizeStyleBrainProfileRow(row = {}) {
  return {
    ...row,
    emotion_curve: Array.isArray(row.emotion_curve) ? row.emotion_curve : []
  };
}

async function persistStyleBrainProfiles(items) {
  if (!pgPool) return;
  try {
    await ensureStyleBrainProfilesTable();
    for (const item of items) {
      await pgPool.query(
        `insert into style_brain_profiles (
          id, source_type, source_reference, hook_strength, opening_style, dialogue_density,
          sentence_rhythm, paragraph_rhythm, emotional_intensity, emotion_curve, conflict_speed,
          twist_strength, ending_strength, human_realism_score, boring_risk, facebook_readability_score, created_at
        ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
        on conflict (source_reference) do update set
          source_type = excluded.source_type,
          hook_strength = excluded.hook_strength,
          opening_style = excluded.opening_style,
          dialogue_density = excluded.dialogue_density,
          sentence_rhythm = excluded.sentence_rhythm,
          paragraph_rhythm = excluded.paragraph_rhythm,
          emotional_intensity = excluded.emotional_intensity,
          emotion_curve = excluded.emotion_curve,
          conflict_speed = excluded.conflict_speed,
          twist_strength = excluded.twist_strength,
          ending_strength = excluded.ending_strength,
          human_realism_score = excluded.human_realism_score,
          boring_risk = excluded.boring_risk,
          facebook_readability_score = excluded.facebook_readability_score`,
        [
          item.id || crypto.randomUUID(),
          item.source_type || "manual",
          item.source_reference || "",
          Number(item.hook_strength || 0),
          item.opening_style || "",
          Number(item.dialogue_density || 0),
          item.sentence_rhythm || "",
          item.paragraph_rhythm || "",
          Number(item.emotional_intensity || 0),
          JSON.stringify(Array.isArray(item.emotion_curve) ? item.emotion_curve : []),
          Number(item.conflict_speed || 0),
          Number(item.twist_strength || 0),
          Number(item.ending_strength || 0),
          Number(item.human_realism_score || 0),
          Number(item.boring_risk || 0),
          Number(item.facebook_readability_score || 0),
          pgColumnDate(item.created_at)
        ]
      );
    }
  } catch (error) {
    console.warn(`PostgreSQL style_brain_profiles persist failed: ${error.message}`);
  }
}

function normalizeContentSafetyReviewRow(row = {}) {
  return {
    ...row,
    issues_json: Array.isArray(row.issues_json) ? row.issues_json : [],
    suggestions_json: Array.isArray(row.suggestions_json) ? row.suggestions_json : []
  };
}

async function persistContentSafetyReviews(items) {
  if (!pgPool) return;
  try {
    await ensureContentSafetyReviewsTable();
    for (const item of items) {
      await pgPool.query(
        `insert into content_safety_reviews (
          id, draft_id, package_id, safety_score, originality_score, facebook_risk,
          quality_risk, policy_risk, recommendation, issues_json, suggestions_json, created_at
        ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
        on conflict (id) do update set
          draft_id = excluded.draft_id,
          package_id = excluded.package_id,
          safety_score = excluded.safety_score,
          originality_score = excluded.originality_score,
          facebook_risk = excluded.facebook_risk,
          quality_risk = excluded.quality_risk,
          policy_risk = excluded.policy_risk,
          recommendation = excluded.recommendation,
          issues_json = excluded.issues_json,
          suggestions_json = excluded.suggestions_json`,
        [
          item.id || crypto.randomUUID(),
          item.draft_id || "",
          item.package_id || "",
          Number(item.safety_score || 0),
          Number(item.originality_score || 0),
          item.facebook_risk || "low",
          item.quality_risk || "low",
          item.policy_risk || "low",
          item.recommendation || "needs_edit",
          JSON.stringify(Array.isArray(item.issues_json) ? item.issues_json : []),
          JSON.stringify(Array.isArray(item.suggestions_json) ? item.suggestions_json : []),
          pgColumnDate(item.created_at)
        ]
      );
    }
  } catch (error) {
    if (process.env.VERCEL || process.env.NODE_ENV === "production") throw error;
    console.warn(`PostgreSQL content_safety_reviews persist failed: ${error.message}`);
  }
}

function normalizeEditorialReviewRow(row = {}) {
  return {
    ...row,
    hook_score: Number(row.hook_score || 0),
    opening_score: Number(row.opening_score || 0),
    emotion_score: Number(row.emotion_score || 0),
    dialogue_score: Number(row.dialogue_score || 0),
    rhythm_score: Number(row.rhythm_score || 0),
    twist_score: Number(row.twist_score || 0),
    ending_score: Number(row.ending_score || 0),
    human_score: Number(row.human_score || 0),
    facebook_score: Number(row.facebook_score || 0),
    originality_score: Number(row.originality_score || 0),
    editorial_score: Number(row.editorial_score || 0),
    reader_retention_prediction: Number(row.reader_retention_prediction || 0),
    comment_prediction: Number(row.comment_prediction || 0),
    share_prediction: Number(row.share_prediction || 0),
    strengths_json: Array.isArray(row.strengths_json) ? row.strengths_json : [],
    weaknesses_json: Array.isArray(row.weaknesses_json) ? row.weaknesses_json : [],
    improvement_plan_json: Array.isArray(row.improvement_plan_json) ? row.improvement_plan_json : []
  };
}

async function persistEditorialReviews(items) {
  if (!pgPool) return;
  try {
    await ensureEditorialReviewsTable();
    for (const item of items) {
      await pgPool.query(
        `insert into editorial_reviews (
          id, draft_id, hook_score, opening_score, emotion_score, dialogue_score,
          rhythm_score, twist_score, ending_score, human_score, facebook_score,
          originality_score, editorial_score, reader_retention_prediction,
          comment_prediction, share_prediction, publication_readiness,
          strengths_json, weaknesses_json, improvement_plan_json, created_at
        ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21)
        on conflict (id) do update set
          draft_id = excluded.draft_id,
          hook_score = excluded.hook_score,
          opening_score = excluded.opening_score,
          emotion_score = excluded.emotion_score,
          dialogue_score = excluded.dialogue_score,
          rhythm_score = excluded.rhythm_score,
          twist_score = excluded.twist_score,
          ending_score = excluded.ending_score,
          human_score = excluded.human_score,
          facebook_score = excluded.facebook_score,
          originality_score = excluded.originality_score,
          editorial_score = excluded.editorial_score,
          reader_retention_prediction = excluded.reader_retention_prediction,
          comment_prediction = excluded.comment_prediction,
          share_prediction = excluded.share_prediction,
          publication_readiness = excluded.publication_readiness,
          strengths_json = excluded.strengths_json,
          weaknesses_json = excluded.weaknesses_json,
          improvement_plan_json = excluded.improvement_plan_json`,
        [
          item.id || crypto.randomUUID(),
          item.draft_id || "",
          Number(item.hook_score || 0),
          Number(item.opening_score || 0),
          Number(item.emotion_score || 0),
          Number(item.dialogue_score || 0),
          Number(item.rhythm_score || 0),
          Number(item.twist_score || 0),
          Number(item.ending_score || 0),
          Number(item.human_score || 0),
          Number(item.facebook_score || 0),
          Number(item.originality_score || 0),
          Number(item.editorial_score || 0),
          Number(item.reader_retention_prediction || 0),
          Number(item.comment_prediction || 0),
          Number(item.share_prediction || 0),
          item.publication_readiness || "needs_edit",
          JSON.stringify(Array.isArray(item.strengths_json) ? item.strengths_json : []),
          JSON.stringify(Array.isArray(item.weaknesses_json) ? item.weaknesses_json : []),
          JSON.stringify(Array.isArray(item.improvement_plan_json) ? item.improvement_plan_json : []),
          pgColumnDate(item.created_at)
        ]
      );
    }
  } catch (error) {
    console.warn(`PostgreSQL editorial_reviews persist failed: ${error.message}`);
  }
}

async function refreshEditorialReviewsFromDatabase() {
  if (!pgPool) return readEditorialReviews();
  try {
    await ensureEditorialReviewsTable();
    storageCache.editorialReviews = (await pgPool.query(
      "select * from editorial_reviews order by created_at desc"
    )).rows.map(normalizeEditorialReviewRow);
  } catch (error) {
    console.warn(`PostgreSQL editorial_reviews refresh failed: ${error.message}`);
  }
  return readEditorialReviews();
}

function normalizeEmotionTimelineRow(row = {}) {
  return {
    ...row,
    peak_position: Number(row.peak_position || 70),
    emotion_volatility: Number(row.emotion_volatility || 0),
    slow_build_score: Number(row.slow_build_score || 0),
    fast_build_score: Number(row.fast_build_score || 0),
    ending_satisfaction: Number(row.ending_satisfaction || 0),
    reader_recovery: Number(row.reader_recovery || 0)
  };
}

async function persistEmotionTimelines(items) {
  if (!pgPool) return;
  try {
    await ensureEmotionTimelineTable();
    for (const item of items) {
      await pgPool.query(
        `insert into emotion_timeline (
          id, draft_id, story_dna_id, source_type, source_reference,
          emotion_0, emotion_10, emotion_20, emotion_30, emotion_40, emotion_50,
          emotion_60, emotion_70, emotion_80, emotion_90, emotion_100,
          peak_emotion, peak_position, emotion_volatility, slow_build_score,
          fast_build_score, ending_satisfaction, reader_recovery, created_at
        ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24)
        on conflict (source_reference) do update set
          draft_id = excluded.draft_id,
          story_dna_id = excluded.story_dna_id,
          source_type = excluded.source_type,
          emotion_0 = excluded.emotion_0,
          emotion_10 = excluded.emotion_10,
          emotion_20 = excluded.emotion_20,
          emotion_30 = excluded.emotion_30,
          emotion_40 = excluded.emotion_40,
          emotion_50 = excluded.emotion_50,
          emotion_60 = excluded.emotion_60,
          emotion_70 = excluded.emotion_70,
          emotion_80 = excluded.emotion_80,
          emotion_90 = excluded.emotion_90,
          emotion_100 = excluded.emotion_100,
          peak_emotion = excluded.peak_emotion,
          peak_position = excluded.peak_position,
          emotion_volatility = excluded.emotion_volatility,
          slow_build_score = excluded.slow_build_score,
          fast_build_score = excluded.fast_build_score,
          ending_satisfaction = excluded.ending_satisfaction,
          reader_recovery = excluded.reader_recovery`,
        [
          item.id || crypto.randomUUID(),
          item.draft_id || "",
          item.story_dna_id || "",
          item.source_type || "manual",
          item.source_reference || item.id || crypto.randomUUID(),
          item.emotion_0 || "curiosity",
          item.emotion_10 || "curiosity",
          item.emotion_20 || "tension",
          item.emotion_30 || "tension",
          item.emotion_40 || "tension",
          item.emotion_50 || "shock",
          item.emotion_60 || "sadness",
          item.emotion_70 || "hope",
          item.emotion_80 || "hope",
          item.emotion_90 || "relief",
          item.emotion_100 || "relief",
          item.peak_emotion || "tension",
          Number(item.peak_position || 70),
          Number(item.emotion_volatility || 0),
          Number(item.slow_build_score || 0),
          Number(item.fast_build_score || 0),
          Number(item.ending_satisfaction || 0),
          Number(item.reader_recovery || 0),
          pgColumnDate(item.created_at)
        ]
      );
    }
  } catch (error) {
    console.warn(`PostgreSQL emotion_timeline persist failed: ${error.message}`);
  }
}

function escapeHtml(value = "") {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function slugify(text) {
  const translit = {
    а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "e", ж: "zh", з: "z", и: "i", й: "y",
    к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f",
    х: "h", ц: "c", ч: "ch", ш: "sh", щ: "sch", ъ: "", ы: "y", ь: "", э: "e", ю: "yu", я: "ya"
  };
  return String(text || "story")
    .toLowerCase()
    .split("")
    .map((char) => translit[char] ?? char)
    .join("")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80) || "story";
}

function uniqueSlug(title, stories, currentId) {
  const base = slugify(title);
  let slug = base;
  let counter = 2;
  while (stories.some((story) => story.slug === slug && story.id !== currentId)) {
    slug = `${base}-${counter}`;
    counter += 1;
  }
  return slug;
}

function shortCode() {
  return crypto.randomBytes(4).toString("base64url").slice(0, 6);
}

function absoluteUrl(req, pathname) {
  const host = req.headers.host || `localhost:${PORT}`;
  const forwardedProto = String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim();
  const protocol = forwardedProto || (host.includes("localhost") || host.startsWith("127.0.0.1") ? "http" : "https");
  return `${protocol}://${host}${pathname}`;
}

function parseCookies(req) {
  return Object.fromEntries(String(req?.headers?.cookie || "")
    .split(";")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const index = part.indexOf("=");
      return index === -1 ? [part, ""] : [part.slice(0, index), decodeURIComponent(part.slice(index + 1))];
    }));
}

function facebookCookieKey() {
  return crypto.createHash("sha256").update(String(process.env.META_APP_SECRET || "local-facebook-cookie-key")).digest();
}

function encryptFacebookConnection(connection) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", facebookCookieKey(), iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(connection || {}), "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]).toString("base64url");
}

function decryptFacebookConnection(value) {
  try {
    const buffer = Buffer.from(String(value || ""), "base64url");
    if (buffer.length < 29) return {};
    const iv = buffer.subarray(0, 12);
    const tag = buffer.subarray(12, 28);
    const encrypted = buffer.subarray(28);
    const decipher = crypto.createDecipheriv("aes-256-gcm", facebookCookieKey(), iv);
    decipher.setAuthTag(tag);
    return JSON.parse(Buffer.concat([decipher.update(encrypted), decipher.final()]).toString("utf8"));
  } catch {
    return {};
  }
}

function setFacebookConnectionCookie(res, connection, req) {
  const host = req?.headers?.host || "";
  const secure = !host.includes("localhost") && !host.startsWith("127.0.0.1");
  const value = encryptFacebookConnection(connection);
  res.setHeader("Set-Cookie", `${FACEBOOK_CONNECTION_COOKIE}=${encodeURIComponent(value)}; Path=/; Max-Age=${FACEBOOK_COOKIE_MAX_AGE}; HttpOnly; SameSite=Lax${secure ? "; Secure" : ""}`);
}

function safeMetaError(error) {
  return String(error?.message || error || "Meta API error")
    .replace(/access_token=[^&\s]+/gi, "access_token=[redacted]")
    .replace(/EA[A-Za-z0-9_-]{20,}/g, "[redacted_token]");
}

function facebookLog(endpoint, details = {}) {
  const safeDetails = Object.fromEntries(Object.entries(details).map(([key, value]) => {
    if (/token/i.test(key)) return [key, Boolean(value)];
    if (typeof value === "string") return [key, safeMetaError(value)];
    return [key, value];
  }));
  console.log(`[facebook] ${endpoint} ${JSON.stringify(safeDetails)}`);
}

function metaEndpoint(pathname, params = {}) {
  const safeParams = new URLSearchParams(params);
  safeParams.delete("access_token");
  const query = safeParams.toString();
  return `https://graph.facebook.com/${FACEBOOK_GRAPH_VERSION}${pathname}${query ? `?${query}` : ""}`;
}

function safeMetaErrorObject(error) {
  if (!error || typeof error !== "object") return null;
  return JSON.parse(JSON.stringify(error, (key, value) => {
    if (/token/i.test(key)) return "[redacted]";
    return typeof value === "string" ? safeMetaError(value) : value;
  }));
}

function storySummary(story, req) {
  const shortPath = `/s/${story.short_code}`;
  return {
    ...story,
    short_url: absoluteUrl(req, shortPath),
    story_url: absoluteUrl(req, `/story/${story.slug}`),
    comment_text: `Продолжение истории читайте здесь: ${absoluteUrl(req, shortPath)}`
  };
}

function adBlock(label) {
  return `<aside class="ad-slot" aria-label="Рекламный блок"><span>${label}</span><strong>Место для рекламы</strong></aside>`;
}

function layout(title, body, options = {}) {
  const adminClass = options.admin ? " admin-shell" : "";
  return `<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)}</title>
  <link rel="stylesheet" href="/styles.css">
</head>
<body class="${adminClass}">
  ${body}
  ${options.script ? `<script src="${options.script}"></script>` : ""}
</body>
</html>`;
}

function renderHeader() {
  return `<header class="site-header">
    <a class="brand" href="/">Жизненные истории</a>
    <nav>
      <a href="/">Главная</a>
      <a href="/admin">Админка</a>
      <a href="/facebook-setup-wizard">Facebook Setup</a>
      <a href="/facebook-connect">Facebook Connect</a>
      <a href="/audience-insights">Audience Insights</a>
      <a href="/telegram-center">Telegram Center</a>
      <a href="/project-brain">Project Brain</a>
      <a href="/style-brain">Style Brain</a>
      <a href="/emotion-engine">Emotion Engine</a>
      <a href="/content-safety">Content Safety</a>
      <a href="/editorial-board">Editorial Board</a>
      <a href="/ai-autopilot">AI Autopilot</a>
      <a href="/ai-autopilot-v1">Autopilot v1</a>
      <a href="/production-status">Production Status</a>
    </nav>
  </header>`;
}

function renderProductionStatus() {
  const audit = securityAudit();
  const data = buildRealDataLayer();
  const fb = facebookConfigStatus();
  const tg = telegramConfigStatus();
  const brain = readProjectBrain().updated_at ? readProjectBrain() : rebuildProjectBrain();
  const checkRow = (name, ok, detail) => `<tr><td>${escapeHtml(name)}</td><td>${ok ? "✅" : "⏳"}</td><td>${escapeHtml(detail)}</td></tr>`;
  return layout("Production Status", `${renderHeader()}
    <main class="insights-page">
      <section class="insights-hero">
        <p class="kicker">Launch Readiness</p>
        <h1>Production Status</h1>
        <p>Честная проверка готовности: секреты не показываются, публикация в Facebook отключена, реальные интеграции отмечены отдельно от демо-данных.</p>
      </section>

      <section class="insight-card">
        <h2>System Status</h2>
        <div class="autopilot-status-grid">
          <article><span>Database</span><strong>${escapeHtml(storageMode)}</strong><p>${pgPool ? "PostgreSQL is the production source of truth." : (process.env.VERCEL ? "Production storage is unavailable; JSON fallback is not used silently." : "Explicit local JSON fallback.")}</p></article>
          <article><span>Facebook OAuth</span><strong>${fb.configured ? "ready" : "not ready"}</strong><p>${fb.configured ? `${escapeHtml(fb.object_type)}: ${escapeHtml(fb.page_name || fb.page_id)}` : `Missing: ${fb.missing.join(", ") || "OAuth connection"}`}</p></article>
          <article><span>Telegram Bot</span><strong>${tg.configured ? "ready" : "not ready"}</strong><p>${tg.configured ? "BOT_TOKEN и CHAT_ID заданы." : "Нужны BOT_TOKEN и CHAT_ID в environment variables."}</p></article>
          <article><span>Project Brain</span><strong>${brain.updated_at ? "active" : "needs refresh"}</strong><p>${brain.updated_at || "Нажмите Refresh Brain в AI Autopilot."}</p></article>
        </div>
      </section>

      <section class="insight-card">
        <h2>Security Audit</h2>
        <div class="facebook-table-wrap">
          <table class="facebook-table">
            <thead><tr><th>Check</th><th>Status</th><th>Details</th></tr></thead>
            <tbody>
              ${checkRow(".env protected", audit.checks.env_is_gitignored, ".env and .env.* are ignored; .env.example is allowed.")}
              ${checkRow("No secret output", true, "This page never prints token values.")}
              ${checkRow("Facebook local token file ignored", audit.checks.facebook_connection_file_gitignored, "data/facebook_connection.local.json must not be committed.")}
              ${checkRow("Autopublish disabled", !audit.checks.autopublish_enabled, "Facebook publishing requires explicit future approval flow.")}
              ${checkRow("Read-only Facebook mode", !audit.checks.facebook_write_permissions_requested, "No delete/admin/billing/write actions are implemented.")}
            </tbody>
          </table>
        </div>
        ${audit.warnings.length ? `<p class="connect-alert">${escapeHtml(audit.warnings.join(" "))}</p>` : `<p class="connect-ok">No critical local security warnings.</p>`}
      </section>

      <section class="insight-card">
        <h2>Real Data Layer</h2>
        <p><strong>${escapeHtml(data.notice)}</strong></p>
        <div class="autopilot-status-grid">
          ${Object.values(data.sources).map((source) => `<article><span>${escapeHtml(source.label)}</span><strong>${escapeHtml(source.status)}</strong><p>${escapeHtml(source.message)}</p></article>`).join("")}
        </div>
      </section>
    </main>`);
}

function renderFacebookConnect(url, req) {
  const config = facebookConfigStatus(req);
  const connection = readFacebookConnection(req);
  const selectedPage = config.page_name || config.page_id || "not selected";
  const error = url.searchParams.get("error");
  const connected = url.searchParams.get("connected");
  const pendingPages = connection.pending_pages || [];
  const posts = readFacebookPosts().slice(0, 10);
  return layout("Facebook Connect", `${renderHeader()}
    <main class="connect-page">
      <section class="connect-hero">
        <p class="kicker">Official Meta OAuth</p>
        <h1>Facebook Connect</h1>
        <p>Подключение страницы через официальный Facebook Login. Пароль, реальные токены и ключи не вводятся в чат и не добавляются в код.</p>
      </section>

      <section class="connect-panel">
        <div class="connect-status ${config.configured ? "is-connected" : ""}">
          <strong>${config.configured ? "🟢 Подключено" : "🔴 Не подключено"}</strong>
          <span>Page: ${escapeHtml(selectedPage)}</span>
          <span>OAuth: ${config.oauth_connected ? "active" : "not connected"}</span>
          <span>Posts stored: ${readFacebookPosts().length}</span>
        </div>
        ${error ? `<p class="connect-alert">Ошибка подключения: ${escapeHtml(error)}</p>` : ""}
        ${connected ? `<p class="connect-ok">Facebook Page подключена. Теперь можно загрузить публикации и запустить анализ.</p>` : ""}
        <div class="button-row">
          <a class="primary-btn" href="/auth/facebook/start">Connect Facebook</a>
          <button id="fbConnectCheckBtn" class="secondary-btn" type="button">Check Connection</button>
          <button id="fbConnectLoadBtn" class="primary-btn" type="button">Load Page Posts</button>
          <button id="fbConnectDebugBtn" class="secondary-btn" type="button">Debug Load Posts</button>
          <button id="fbConnectAnalyzeBtn" class="secondary-btn" type="button">Analyze Page</button>
        </div>
        <p id="fbConnectMessage" class="helper-text">Read-only mode: система только читает и анализирует данные, публикация отключена.</p>
      </section>

      ${pendingPages.length > 1 ? `<section class="connect-panel">
        <h2>Выберите Facebook Page</h2>
        <div class="page-choice-list">
          ${pendingPages.map((page) => `<button class="secondary-btn" data-page-id="${escapeHtml(page.id)}" type="button">${escapeHtml(page.name)}${page.id === config.page_id ? " · selected" : ""}</button>`).join("")}
        </div>
      </section>` : ""}

      <section class="connect-panel">
        <h2>Последние загруженные публикации</h2>
        <div class="facebook-table-wrap">
          <table class="facebook-table">
            <thead><tr><th>Дата</th><th>Текст</th><th>Тема</th><th>Эмоция</th><th>Лайки</th><th>Комментарии</th><th>Репосты</th><th>Клики</th><th>Рейтинг</th></tr></thead>
            <tbody id="fbConnectPosts">
              ${posts.length ? posts.map((post) => `<tr>
                <td>${escapeHtml(post.published_at ? new Date(post.published_at).toLocaleDateString("ru-RU") : "")}</td>
                <td>${escapeHtml(shortText(post.message, 140))}</td>
                <td>${escapeHtml(post.detected_topic || detectTopic(post.message || ""))}</td>
                <td>${escapeHtml(post.detected_emotion || detectEmotion(post.message || ""))}</td>
                <td>${Number(post.likes_count || 0)}</td>
                <td>${Number(post.comments_count || 0)}</td>
                <td>${Number(post.shares_count || 0)}</td>
                <td>${Number(post.link_clicks_count || 0)}</td>
                <td><strong>${Number(post.total_score || 0)}</strong></td>
              </tr>`).join("") : `<tr><td colspan="9">Публикации ещё не загружены.</td></tr>`}
            </tbody>
          </table>
        </div>
      </section>
    </main>
    <script>
      const message = document.getElementById("fbConnectMessage");
      async function runConnectAction(endpoint, label) {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 30000);
        message.textContent = label;
        message.className = "helper-text";
        try {
          const response = await fetch(endpoint, { signal: controller.signal });
          const result = await response.json();
          message.textContent = result.message || result.error || "Done.";
          message.className = result.ok ? "connect-ok" : "connect-alert";
          if (result.ok) setTimeout(() => location.reload(), 700);
        } catch (error) {
          message.textContent = error.name === "AbortError"
            ? "Request timeout. Meta API did not respond in time."
            : "Request failed. Check server logs and reconnect Facebook.";
          message.className = "connect-alert";
        } finally {
          clearTimeout(timeout);
        }
      }
      document.getElementById("fbConnectCheckBtn").addEventListener("click", () => runConnectAction("/api/facebook/check", "Checking connection..."));
      document.getElementById("fbConnectLoadBtn").addEventListener("click", () => runConnectAction("/api/facebook/posts", "Loading Page posts..."));
      document.getElementById("fbConnectDebugBtn").addEventListener("click", () => runConnectAction("/api/facebook/posts-debug-all", "Debugging all Page post endpoints..."));
      document.getElementById("fbConnectAnalyzeBtn").addEventListener("click", () => runConnectAction("/api/facebook/analyze", "Analyzing Page..."));
      document.querySelectorAll("[data-page-id]").forEach((button) => {
        button.addEventListener("click", async () => {
          message.textContent = "Selecting Page...";
          try {
            const response = await fetch("/api/facebook/select-page", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ page_id: button.dataset.pageId })
            });
            const result = await response.json();
            message.textContent = result.message || "Page selected.";
            message.className = result.ok ? "connect-ok" : "connect-alert";
            if (result.ok) setTimeout(() => location.reload(), 500);
          } catch {
            message.textContent = "Could not select Page. Reconnect Facebook and try again.";
            message.className = "connect-alert";
          }
        });
      });
    </script>`);
}

function configuredRedirectUri(req) {
  return process.env.FACEBOOK_REDIRECT_URI || absoluteUrl(req, "/auth/facebook/callback");
}

function metaConfigSummary(req) {
  const config = facebookConfigStatus(req);
  const redirectUri = configuredRedirectUri(req);
  const hasAppConfig = Boolean(process.env.META_APP_ID && process.env.META_APP_SECRET);
  return {
    ok: hasAppConfig,
    configured: hasAppConfig,
    redirect_uri: redirectUri,
    message: hasAppConfig
      ? "Meta OAuth config найден. Можно запускать официальный Facebook Login."
      : "Facebook OAuth ещё не настроен. Заполните META_APP_ID и META_APP_SECRET.",
    fields: {
      META_APP_ID: Boolean(process.env.META_APP_ID),
      META_APP_SECRET: Boolean(process.env.META_APP_SECRET),
      FACEBOOK_REDIRECT_URI: Boolean(process.env.FACEBOOK_REDIRECT_URI),
      FACEBOOK_LOGIN_CONFIG_ID: Boolean(process.env.FACEBOOK_LOGIN_CONFIG_ID),
      FACEBOOK_PAGE_ID: config.has_page_id,
      FACEBOOK_PAGE_ACCESS_TOKEN: config.has_page_access_token
    },
    page: {
      connected: config.configured,
      oauth_connected: config.oauth_connected,
      page_id: config.page_id,
      page_name: config.page_name,
      page_category: config.page_category,
      object_type: config.object_type
    }
  };
}

function renderFacebookSetupWizard(req) {
  const meta = metaConfigSummary(req);
  const fieldRow = (name, ready, note) => `<tr><td><code>${name}</code></td><td>${ready ? "✅" : "⏳"}</td><td>${escapeHtml(note)}</td></tr>`;
  return layout("Facebook Setup Wizard", `${renderHeader()}
    <main class="connect-page">
      <section class="connect-hero">
        <p class="kicker">Safe Meta OAuth</p>
        <h1>Facebook Setup Wizard</h1>
        <p>Пошаговое подключение Facebook Page через официальный Meta OAuth. Пароль Facebook не нужен, токены не вводятся в чат, автопубликация отключена.</p>
      </section>

      <section class="connect-panel">
        <h2>1. Что уже готово в проекте</h2>
        <div class="autopilot-status-grid">
          <article><span>Facebook Connect</span><strong>готов</strong><p>Есть официальный OAuth flow и callback.</p></article>
          <article><span>Read-only режим</span><strong>готов</strong><p>Система только читает посты и insights.</p></article>
          <article><span>Real Data Layer</span><strong>готов</strong><p>Данные передаются в Audience Insights, Project Brain и AI Autopilot.</p></article>
          <article><span>Autopublishing</span><strong>off</strong><p>Автоматическая публикация не включена.</p></article>
        </div>
      </section>

      <section class="connect-panel">
        <h2>2. Какие данные нужны</h2>
        <div class="facebook-table-wrap">
          <table class="facebook-table">
            <thead><tr><th>Переменная</th><th>Статус</th><th>Зачем нужна</th></tr></thead>
            <tbody>
              ${fieldRow("META_APP_ID", meta.fields.META_APP_ID, "ID приложения в Meta Developers.")}
              ${fieldRow("META_APP_SECRET", meta.fields.META_APP_SECRET, "Секрет приложения. Хранить только локально.")}
              ${fieldRow("FACEBOOK_REDIRECT_URI", meta.fields.FACEBOOK_REDIRECT_URI, "Callback URL для OAuth. Можно не указывать, тогда используется локальный адрес.")}
              ${fieldRow("FACEBOOK_LOGIN_CONFIG_ID", meta.fields.FACEBOOK_LOGIN_CONFIG_ID, "Configuration ID из Facebook Login for Business. Нужен для Page permissions.")}
              ${fieldRow("FACEBOOK_PAGE_ID", meta.fields.FACEBOOK_PAGE_ID, "Page ID появится после OAuth или может быть указан вручную.")}
              ${fieldRow("FACEBOOK_PAGE_ACCESS_TOKEN", meta.fields.FACEBOOK_PAGE_ACCESS_TOKEN, "Page Access Token появится после OAuth или может быть указан вручную.")}
            </tbody>
          </table>
        </div>
      </section>

      <section class="connect-panel">
        <h2>3. Где взять данные в Meta Developers</h2>
        <ol class="setup-steps">
          <li>Откройте <a href="https://developers.facebook.com/apps/" target="_blank" rel="noreferrer">Meta Developers Apps</a>.</li>
          <li>Создайте приложение или откройте существующее.</li>
          <li>Скопируйте <code>App ID</code> в <code>META_APP_ID</code>.</li>
          <li>Скопируйте <code>App Secret</code> в <code>META_APP_SECRET</code>. Не отправляйте его в чат.</li>
          <li>Добавьте сценарий <strong>Manage everything on your Page</strong>. Это Pages API use case для доступа к Facebook Page.</li>
          <li>Внутри этого сценария настройте <strong>Facebook Login for Business</strong> и создайте configuration с <code>pages_show_list</code>, <code>pages_read_engagement</code>, <code>read_insights</code>.</li>
          <li>Скопируйте <code>Configuration ID</code> в <code>FACEBOOK_LOGIN_CONFIG_ID</code>. Это нужно, чтобы Page permissions не падали с <code>Invalid Scopes</code>.</li>
          <li>В Facebook Login / OAuth settings добавьте Valid OAuth Redirect URI.</li>
          <li>После этого вернитесь сюда и нажмите <strong>Connect Facebook</strong>.</li>
        </ol>
      </section>

      <section class="connect-panel">
        <h2>4. Redirect URI для локального проекта</h2>
        <p>Используйте этот адрес в Meta App settings:</p>
        <input class="readonly-line" value="${escapeHtml(meta.redirect_uri)}" readonly>
        <p class="helper-text">Для локального проекта обычно нужен: <code>http://127.0.0.1:4173/auth/facebook/callback</code></p>
      </section>

      <section class="connect-panel">
        <h2>5. Что добавить в .env</h2>
        <pre class="env-example"><code>META_APP_ID=ваш_app_id
META_APP_SECRET=ваш_app_secret
FACEBOOK_REDIRECT_URI=http://127.0.0.1:4173/auth/facebook/callback

# Эти поля система может получить после OAuth:
FACEBOOK_PAGE_ID=
FACEBOOK_PAGE_ACCESS_TOKEN=</code></pre>
        <p class="connect-alert">Никогда не отправляйте настоящий <code>.env</code> в чат. В нём могут быть секреты и токены доступа.</p>
      </section>

      <section class="connect-panel">
        <h2>6. Проверка и подключение</h2>
        <div class="connect-status ${meta.ok ? "is-connected" : ""}">
          <strong>${meta.ok ? "✅ Meta config ready" : "🔴 Meta config missing"}</strong>
          <span>Redirect URI: ${escapeHtml(meta.redirect_uri)}</span>
          <span>Page: ${escapeHtml(meta.page.page_name || meta.page.page_id || "not connected")}</span>
          <span>Mode: read-only</span>
        </div>
        <div class="button-row">
          <button id="checkMetaConfigBtn" class="secondary-btn" type="button">Check Meta Config</button>
          <button id="testOAuthRedirectBtn" class="secondary-btn" type="button">Test OAuth Redirect</button>
          <a class="primary-btn" href="/auth/facebook/start">Connect Facebook</a>
          <button id="wizardLoadPostsBtn" class="primary-btn" type="button">Load Page Posts</button>
        </div>
        <p id="wizardMessage" class="helper-text">${escapeHtml(meta.message)}</p>
      </section>
    </main>
    <script>
      const wizardMessage = document.getElementById("wizardMessage");
      async function wizardAction(endpoint, label) {
        wizardMessage.textContent = label;
        const response = await fetch(endpoint);
        const result = await response.json();
        wizardMessage.textContent = result.message || "Done.";
      }
      document.getElementById("checkMetaConfigBtn").addEventListener("click", () => wizardAction("/api/facebook/meta-config", "Checking Meta config..."));
      document.getElementById("testOAuthRedirectBtn").addEventListener("click", () => wizardAction("/api/facebook/test-redirect", "Testing OAuth redirect..."));
      document.getElementById("wizardLoadPostsBtn").addEventListener("click", () => wizardAction("/api/facebook/posts", "Loading Page posts..."));
    </script>`);
}

function renderTelegramCenter() {
  const status = telegramConfigStatus();
  return layout("Telegram Center", `${renderHeader()}
    <main class="connect-page">
      <section class="connect-hero">
        <p class="kicker">Telegram Control Center</p>
        <h1>Telegram Center</h1>
        <p>Личный центр управления ИИ-помощниками с телефона. Сейчас он работает только после добавления <code>BOT_TOKEN</code> и <code>CHAT_ID</code> в локальный <code>.env</code> или переменные окружения хостинга.</p>
      </section>
      <section class="connect-panel">
        <div class="connect-status ${status.configured ? "is-connected" : ""}">
          <strong>${status.configured ? "🟢 Подключено" : "🔴 Не подключено"}</strong>
          <span>BOT_TOKEN: ${status.has_bot_token ? "есть" : "не указан"}</span>
          <span>CHAT_ID: ${status.has_chat_id ? "есть" : "не указан"}</span>
          <span>Публикация: отключена</span>
        </div>
        <h2>Команды</h2>
        <div class="category-list">
          <a>/start</a>
          <a>/status</a>
          <a>/load_posts</a>
          <a>/analyze</a>
          <a>/research</a>
          <a>/ideas</a>
          <a>/plan</a>
          <a>/schedule</a>
          <a>/stats</a>
          <a>/drafts</a>
          <a>/approve</a>
          <a>/reject</a>
          <a>/help</a>
          <a>/stories</a>
          <a>/images</a>
          <a>/audience</a>
          <a>/competitors</a>
          <a>/autopilot</a>
          <a>/settings</a>
        </div>
        <p class="helper-text">Реальные Telegram-токены нельзя отправлять в чат. Храните их только локально в <code>.env</code>.</p>
      </section>
    </main>`);
}

function readerHeader() {
  return '<header class="site-header reader-header"><a class="brand" href="/">Увлекательные истории</a><a href="/#stories">Все рассказы</a></header>';
}

function renderHome(category = "") {
  const stories = readStories().filter((story) => story.status === "published" &&
    (!categories.includes(category) || story.category === category));
  const newest = [...stories].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  const popular = [...stories].sort((a, b) => (b.views + b.clicks) - (a.views + a.clicks));
  const cards = (items) => items.map((story) => `<article class="story-card">
    <a href="/story/${encodeURIComponent(story.slug)}">
      <img src="${escapeHtml(story.image || "/assets/default-story-cover.png")}" alt="">
      <span>${escapeHtml(story.category)}</span>
      <h3>${escapeHtml(story.title)}</h3>
      <p>${escapeHtml(shortText(String(story.facebook_text || story.website_text || ""), 150))}</p>
    </a>
  </article>`).join("");

  return layout("Увлекательные истории", `${readerHeader()}
    <main>
      <section class="hero">
        <div>
          <p class="kicker">Семейные рассказы</p>
          <h1>Увлекательные истории</h1>
          <p>О взрослых детях, родителях и разговорах, на которые мы годами не решаемся.</p>
        </div>
      </section>

      <section class="content-band">
        <div class="section-title">
          <h2 id="stories">${categories.includes(category) ? escapeHtml(category) : "Новые истории"}</h2>
        </div>
        <div class="story-grid">${cards(newest) || "<p>Здесь появятся новые рассказы.</p>"}</div>
      </section>

      <section class="content-band muted">
        <div class="section-title">
          <h2>Популярные истории</h2>
        </div>
        <div class="story-grid">${cards(popular.slice(0, 3))}</div>
      </section>

      <section class="content-band">
        <h2>Категории</h2>
        <div class="category-list">${categories.map((cat) => `<a href="/?category=${encodeURIComponent(cat)}">${escapeHtml(cat)}</a>`).join("")}</div>
      </section>
    </main>
    <footer class="footer">Увлекательные истории · Художественная проза</footer>`);
}

async function renderStory(req, story, options = {}) {
  const stories = readStories();
  const published = stories.filter((item) => item.status === "published" && item.id !== story.id);
  const related = published
    .filter((item) => item.category === story.category)
    .concat(published.filter((item) => item.category !== story.category))
    .slice(0, 3);
  const next = published[0] || story;
  const full = String(story.website_text || "").trim();
  const teaser = String(story.facebook_text || "").trim();
  const paragraphs = full.split(/\n+/).filter(Boolean);
  const at = teaser && full.startsWith(teaser) && /^\r?\n/.test(full.slice(teaser.length))
    ? teaser.split(/\n+/).filter(Boolean).length : -1;
  const jump = at > 0 && at < paragraphs.length ? '<a href="#continue" class="jump-to-story">Читали начало в Facebook? Перейти к продолжению ↓</a>' : "";
  const midpoint = Math.max(1, Math.floor(paragraphs.length / 2));
  const body = paragraphs.map((paragraph, index) => {
    const html = `<p${index === at ? ' id="continue"' : ''}>${escapeHtml(paragraph)}</p>`;
    return options.preview && index === midpoint ? `${adBlock("Внутри текста")}${html}` : html;
  }).join("");

  if (options.countView !== false) {
    story.views = Number(story.views || 0) + 1;
    story.updated_at = new Date().toISOString();
    await writeStories(stories.map((item) => item.id === story.id ? story : item));
    const requestUrl = new URL(req.url, `http://${req.headers.host || "localhost"}`);
    const campaignId = requestUrl.searchParams.get("campaign") || story.campaign_id || "";
    const pkg = readPublishingPackages().find((item) =>
      item.id === story.package_id || item.campaign_id === campaignId || item.story_id === story.id
    );
    await recordWebsiteEvent({
      storyId: story.id,
      packageId: pkg?.id || story.package_id || "",
      campaignId,
      eventType: "story_view",
      source: requestUrl.searchParams.get("source") || "website"
    });
  }

  return layout(story.title, `${readerHeader()}
    <main class="reader">
      ${options.preview ? `<p class="connect-alert"><strong>Preview only.</strong> This story is not published. Facebook publishing remains disabled.</p>` : ""}
      ${options.preview ? adBlock("Верх страницы") : ""}
      <article class="story-page">
        <p class="kicker">${escapeHtml(story.category)}</p>
        <h1>${escapeHtml(story.title)}</h1>
        ${jump}
        <img class="story-hero" src="${escapeHtml(story.image || "/assets/default-story-cover.png")}" alt="">
        <div class="story-text">${body}</div>
      </article>
      ${options.preview ? adBlock("После текста") : ""}
      <section class="related">
        <div class="section-title">
          <h2>Похожие истории</h2>
          <a href="/">Все истории</a>
        </div>
        <div class="story-grid">${related.map((item) => `<article class="story-card">
          <a href="/story/${encodeURIComponent(item.slug)}">
            <img src="${escapeHtml(item.image || "/assets/default-story-cover.png")}" alt="">
            <span>${escapeHtml(item.category)}</span>
            <h3>${escapeHtml(item.title)}</h3>
          </a>
        </article>`).join("")}</div>
      </section>
      ${published.length ? `<a class="next-button" href="/story/${encodeURIComponent(next.slug)}">Следующая история</a>` : ""}
    </main>`);
}

function renderAdmin() {
  return layout("Админка историй", `${renderHeader()}
    <main class="admin-main">
      <section class="admin-top">
        <div>
          <p class="kicker">AI Story Traffic Platform</p>
          <h1>Админ-панель историй</h1>
        </div>
        <button id="newStoryBtn" class="primary-btn" type="button">Новая история</button>
      </section>

      <section class="ai-panel">
        <div class="ai-panel-head">
          <div>
            <p class="kicker">Story Writer + Human Rewriter</p>
            <h2>ИИ-помощники</h2>
          </div>
          <p>Локальный MVP-режим: помощники создают оригинальные заготовки и переписывают текст без копирования чужих историй. Позже сюда подключается настоящий AI API.</p>
        </div>
        <div class="ai-grid">
          <form id="writerForm" class="ai-card">
            <h3>Генерация истории</h3>
            <label>Тема истории<input id="writerTopic" placeholder="Например: наследство, свекровь, одиночество"></label>
            <label>Категория<select id="writerCategory">${categories.map((cat) => `<option>${escapeHtml(cat)}</option>`).join("")}</select></label>
            <label>Желаемая эмоция<input id="writerEmotion" placeholder="Например: тревога, тепло, обида, надежда"></label>
            <label>Примерный объём<select id="writerLength">
              <option value="short">Короткая</option>
              <option value="medium" selected>Средняя</option>
              <option value="long">Длинная</option>
            </select></label>
            <button id="generateStoryBtn" class="primary-btn" type="submit">Создать историю</button>
          </form>

          <form id="rewriterForm" class="ai-card">
            <h3>Режим переписывания</h3>
            <label>Вставить текст для улучшения<textarea id="rewriteInput" rows="8" placeholder="Вставьте идею или черновик. Если это чужой текст, помощник использует его только как идею и создаст новую оригинальную версию."></textarea></label>
            <button id="rewriteBtn" class="secondary-btn" type="submit">Переписать по-человечески</button>
            <label>Результат<textarea id="rewriteOutput" rows="8" readonly></textarea></label>
            <button class="copy-btn" type="button" data-copy="rewriteOutput">Скопировать результат</button>
          </form>

          <form id="imageCreatorForm" class="ai-card">
            <h3>Создать изображение</h3>
            <label>Главная эмоция<input id="imageEmotion" placeholder="Например: тревога, обида, надежда"></label>
            <label>Возраст персонажей<input id="imageAge" placeholder="Например: женщина 55 лет, сын 32 года"></label>
            <label>Место действия<input id="imagePlace" placeholder="Например: кухня, больничный коридор, старый дом"></label>
            <label>Конфликт<input id="imageConflict" placeholder="Например: семейная тайна, наследство, разговор с сыном"></label>
            <button id="createImagePromptBtn" class="primary-btn" type="submit">Создать промпт для изображения</button>
            <label>Готовый промпт<textarea id="imagePrompt" rows="9" readonly></textarea></label>
            <button class="copy-btn" type="button" data-copy="imagePrompt">Скопировать промпт</button>
            <label>Ссылка на готовую картинку<input id="generatedImageUrl" placeholder="https://... или /assets/your-image.jpg"></label>
            <button id="saveImageUrlBtn" class="secondary-btn" type="button">Сохранить картинку к истории</button>
            <p class="helper-text">Место для будущей интеграции Nano Banana или другого API генерации изображений.</p>
          </form>
        </div>
      </section>

      <section class="admin-layout">
        <form id="storyForm" class="editor-panel">
          <input type="hidden" id="storyId">
          <label>Заголовок<input id="title" required placeholder="Например: Она вернулась домой и услышала чужой голос"></label>
          <label>Категория<select id="category">${categories.map((cat) => `<option>${escapeHtml(cat)}</option>`).join("")}</select></label>
          <label>Изображение<input id="image" placeholder="/assets/default-story-cover.png или URL картинки"></label>
          <label>Первая часть для Facebook<textarea id="facebook_text" rows="7" required></textarea></label>
          <label>Продолжение для сайта<textarea id="website_text" rows="12" required></textarea></label>
          <label>Место для будущих ИИ-помощников<textarea id="ai_assistant_notes" rows="3" placeholder="Идеи для генерации, анализ крючка, тональность, промпты..."></textarea></label>
          <div class="button-row">
            <button class="secondary-btn" type="button" data-status="draft">Сохранить черновик</button>
            <button class="secondary-btn" type="button" data-status="review">На проверку</button>
            <button class="secondary-btn" type="button" data-status="approved">Одобрено</button>
            <button class="secondary-btn" type="button" data-status="scheduled">Запланировать</button>
            <button class="primary-btn" type="button" data-status="published">Опубликовать вручную</button>
          </div>
        </form>

        <aside class="copy-panel">
          <h2>Facebook-публикация</h2>
          <p class="helper-text">Ссылка не добавляется в пост. Она должна быть только в первом комментарии.</p>
          <label>Готовый текст Facebook-поста<textarea id="fbCopy" rows="9" readonly></textarea></label>
          <button id="optimizeFbPostBtn" class="primary-btn" type="button">Оптимизировать пост</button>
          <label>Короткая ссылка<input id="shortUrl" readonly></label>
          <button class="copy-btn" type="button" data-copy="shortUrl">Скопировать ссылку</button>
          <label>Готовый текст первого комментария<textarea id="commentCopy" rows="3" readonly></textarea></label>
          <button id="createCommentBtn" class="secondary-btn" type="button">Создать комментарий</button>
          <div class="button-row">
            <button class="copy-btn" type="button" data-copy="fbCopy">Скопировать пост</button>
            <button class="copy-btn" type="button" data-copy="commentCopy">Скопировать комментарий</button>
          </div>
        </aside>
      </section>

      <section class="site-optimizer-panel">
        <div class="section-title">
          <div>
            <p class="kicker">Website Story Optimizer</p>
            <h2>Оптимизация сайта</h2>
          </div>
          <button id="optimizeWebsiteBtn" class="primary-btn" type="button">Оптимизировать текст для сайта</button>
        </div>
        <div class="site-optimizer-grid">
          <label>SEO title<input id="seoTitle" readonly></label>
          <label>SEO description<textarea id="seoDescription" rows="3" readonly></textarea></label>
          <label>Рекомендуемые похожие истории<textarea id="relatedRecommendations" rows="4" readonly></textarea></label>
          <label>Оценка длины текста<input id="lengthScore" readonly></label>
          <label>Подсказка<textarea id="lengthHint" rows="3" readonly></textarea></label>
        </div>
      </section>

      <section class="facebook-integration-panel">
        <div class="section-title">
          <div>
            <p class="kicker">Meta Graph API</p>
            <h2>Facebook Live</h2>
          </div>
          <div class="button-row">
            <button id="checkFacebookBtn" class="secondary-btn" type="button">Проверить подключение Facebook</button>
            <button id="loadFacebookPostsBtn" class="primary-btn" type="button">Загрузить последние посты</button>
            <button id="refreshFacebookBtn" class="secondary-btn" type="button">Обновить данные</button>
            <button id="syncFacebookBtn" class="primary-btn" type="button">Синхронизировать</button>
          </div>
        </div>
        <p id="facebookLiveStatus" class="helper-text">🔴 Не подключено</p>
        <p id="facebookStatus" class="helper-text">Подготовлено для чтения данных страницы. Реальные ключи храните только в локальном .env.</p>
        <label class="facebook-sort-label">Сортировка<select id="facebookSort">
          <option value="total_score" selected>По общему рейтингу</option>
          <option value="likes_count">По лайкам</option>
          <option value="comments_count">По комментариям</option>
          <option value="shares_count">По репостам</option>
          <option value="link_clicks_count">По кликам</option>
        </select></label>
        <div class="facebook-table-wrap">
          <table class="facebook-table">
            <thead>
              <tr>
                <th>Дата</th>
                <th>Текст поста</th>
                <th>Лайки</th>
                <th>Комментарии</th>
                <th>Репосты</th>
                <th>Охват</th>
                <th>Клики</th>
                <th>Рейтинг</th>
                <th>Ссылка</th>
              </tr>
            </thead>
            <tbody id="facebookPostsTable">
              <tr><td colspan="9">Посты ещё не загружены.</td></tr>
            </tbody>
          </table>
        </div>
      </section>

      <section class="competitor-analysis-panel">
        <div class="section-title">
          <div>
            <p class="kicker">Market Research</p>
            <h2>Competitor Analysis</h2>
          </div>
          <button id="refreshCompetitorAnalysisBtn" class="primary-btn" type="button">Обновить анализ</button>
        </div>
        <p class="helper-text">Анализирует закономерности рынка без копирования чужих текстов, изображений и сюжетов.</p>
        <form id="competitorForm" class="competitor-form">
          <label>Название<input id="competitorName" required placeholder="Например: Жизненные истории"></label>
          <label>Ссылка<input id="competitorUrl" required placeholder="https://facebook.com/... или сайт"></label>
          <label>Категория<select id="competitorCategory">
            <option>Facebook-страница</option>
            <option>Сайт</option>
            <option>Медиа</option>
            <option>Группа</option>
          </select></label>
          <label>Подписчики<input id="competitorFollowers" type="number" min="0" placeholder="Если известно"></label>
          <label>Заметки для анализа<textarea id="competitorNotes" rows="3" placeholder="Темы, частота, стиль картинок, наблюдения по постам..."></textarea></label>
          <button class="secondary-btn" type="submit">Добавить конкурента</button>
        </form>
        <div class="competitor-grid">
          <article class="competitor-card">
            <h3>Список конкурентов</h3>
            <div id="competitorsList" class="competitors-list"></div>
          </article>
          <article class="competitor-card">
            <h3>Статистика</h3>
            <textarea id="competitorStats" rows="7" readonly></textarea>
          </article>
          <article class="competitor-card">
            <h3>Популярные темы</h3>
            <textarea id="competitorTopics" rows="7" readonly></textarea>
          </article>
          <article class="competitor-card">
            <h3>Популярные эмоции</h3>
            <textarea id="competitorEmotions" rows="7" readonly></textarea>
          </article>
          <article class="competitor-card">
            <h3>Лучшие изображения</h3>
            <textarea id="competitorImages" rows="7" readonly></textarea>
          </article>
          <article class="competitor-card">
            <h3>Лучшие заголовки</h3>
            <textarea id="competitorHeadlines" rows="7" readonly></textarea>
          </article>
          <article class="competitor-card wide">
            <h3>Рекомендации для Story Writer</h3>
            <textarea id="competitorRecommendations" rows="7" readonly></textarea>
          </article>
        </div>
      </section>

      <section class="stories-table-wrap">
        <h2>Все истории</h2>
        <div id="storiesTable" class="stories-table"></div>
      </section>
    </main>`, { admin: true, script: "/admin.js" });
}

function metricAverage(items, key) {
  if (!items.length) return 0;
  return Math.round(items.reduce((sum, item) => sum + Number(item[key] || 0), 0) / items.length);
}

function countBy(items, keyFn) {
  const groups = new Map();
  for (const item of items) {
    const key = keyFn(item) || "unknown";
    groups.set(key, (groups.get(key) || 0) + 1);
  }
  return [...groups.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count);
}

function detectTopic(text = "") {
  const lower = text.toLowerCase();
  const rules = [
    ["Измена", ["измен", "любовниц", "предал", "предательство"]],
    ["Свекровь", ["свекров", "невестк"]],
    ["Наследство", ["наслед", "завещ", "квартир", "дом", "доля"]],
    ["Дети", ["сын", "дочь", "дет", "ребен", "внук"]],
    ["Одиночество", ["одинок", "одна", "никого", "тишин"]],
    ["Бедность", ["бедн", "денег", "долг", "нищ", "зарплат"]],
    ["Богатство", ["богат", "миллион", "деньги", "бизнес"]],
    ["Любовь", ["любов", "любила", "сердц", "муж", "жена"]],
    ["Судьба", ["судьб", "случай", "встреч", "поезд"]],
    ["Семья", ["семь", "мать", "отец", "родн", "брат", "сестр"]]
  ];
  return rules.find(([, words]) => words.some((word) => lower.includes(word)))?.[0] || "Жизненные истории";
}

function detectEmotion(text = "") {
  const lower = text.toLowerCase();
  const rules = [
    ["удивление", ["не ожидал", "вдруг", "оказалось", "тайна", "правда"]],
    ["грусть", ["плак", "слез", "боль", "потер", "одна"]],
    ["надежда", ["надеж", "прост", "вернул", "шанс", "снова"]],
    ["злость", ["зл", "крич", "обид", "предал", "ненавид"]],
    ["тревога", ["страх", "тревог", "дрож", "молчал", "боял"]],
    ["сострадание", ["жалко", "помог", "тяжело", "устал", "бед"]],
    ["ностальгия", ["стар", "детств", "прошл", "фото", "письмо"]],
    ["семейное тепло", ["обня", "кухн", "чай", "родн", "дом"]],
    ["радость", ["рад", "счаст", "улыб", "легче"]]
  ];
  return rules.find(([, words]) => words.some((word) => lower.includes(word)))?.[0] || "тревога";
}

function lengthBucket(chars) {
  if (chars < 500) return "до 500 символов";
  if (chars <= 800) return "500-800 символов";
  if (chars <= 1200) return "800-1200 символов";
  return "1200+ символов";
}

function timeBucket(date) {
  const hour = new Date(date).getHours();
  if (hour < 6) return "00:00-06:00";
  if (hour < 12) return "06:00-12:00";
  if (hour < 18) return "12:00-18:00";
  if (hour < 21) return "18:00-21:00";
  return "21:00-00:00";
}

function groupStats(posts, keyFn) {
  const groups = new Map();
  for (const post of posts) {
    const key = keyFn(post);
    const list = groups.get(key) || [];
    list.push(post);
    groups.set(key, list);
  }
  return [...groups.entries()].map(([name, items]) => ({
    name,
    posts_count: items.length,
    avg_likes: metricAverage(items, "likes_count"),
    avg_comments: metricAverage(items, "comments_count"),
    avg_shares: metricAverage(items, "shares_count"),
    avg_reach: metricAverage(items, "reach_count"),
    avg_clicks: metricAverage(items, "link_clicks_count"),
    avg_score: metricAverage(items, "total_score")
  })).sort((a, b) => b.avg_score - a.avg_score);
}

const facebookFragmentLengthBuckets = [
  { name: "до 500 символов", min: 0, max: 499, target_min: 360, target_max: 500 },
  { name: "500-800 символов", min: 500, max: 800, target_min: 560, target_max: 800 },
  { name: "800-1200 символов", min: 801, max: 1200, target_min: 850, target_max: 1200 },
  { name: "1200-1800 символов", min: 1201, max: 1800, target_min: 1250, target_max: 1750 },
  { name: "1800+ символов", min: 1801, max: Number.POSITIVE_INFINITY, target_min: 1800, target_max: 2300 }
];

function facebookFragmentBucket(chars = 0) {
  const value = Number(chars || 0);
  return facebookFragmentLengthBuckets.find((item) => value >= item.min && value <= item.max)
    || facebookFragmentLengthBuckets[facebookFragmentLengthBuckets.length - 1];
}

function textWordCount(text = "") {
  return String(text || "").trim().split(/\s+/).filter(Boolean).length;
}

function textParagraphCount(text = "") {
  return Math.max(1, String(text || "").split(/\n+/).map((item) => item.trim()).filter(Boolean).length);
}

function medianNumber(values = [], fallback = 0) {
  const sorted = values.map(Number).filter(Number.isFinite).sort((a, b) => a - b);
  if (!sorted.length) return fallback;
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : Math.round((sorted[middle - 1] + sorted[middle]) / 2);
}

function buildFacebookFragmentRecommendation(posts = readFacebookPosts()) {
  const continuationClicks = readWebsiteEvents().filter((item) => item.event_type === "continuation_click");
  const clicksByPackage = continuationClicks.reduce((map, item) => {
    const key = item.package_id || "";
    if (key) map.set(key, (map.get(key) || 0) + 1);
    return map;
  }, new Map());
  const trackedRows = readPublishingPackages()
    .filter((pkg) => clicksByPackage.has(pkg.id) && Number(pkg.fragment_metrics?.characters || 0) > 0)
    .map((pkg) => ({
      package_id: pkg.id,
      chars: Number(pkg.fragment_metrics.characters || 0),
      words: Number(pkg.fragment_metrics.words || 0),
      paragraphs: Number(pkg.fragment_metrics.paragraphs || 0),
      bucket: facebookFragmentBucket(pkg.fragment_metrics.characters).name,
      clicks: Number(clicksByPackage.get(pkg.id) || 0)
    }));
  const rows = posts
    .filter((post) => String(post.message || "").trim())
    .map((post) => {
      const text = String(post.message || "");
      const chars = Number(post.text_length || text.length);
      return {
        ...post,
        chars,
        words: textWordCount(text),
        paragraphs: Number(post.paragraphs_count || textParagraphCount(text)),
        bucket: facebookFragmentBucket(chars).name,
        score: Number(post.total_score || 0),
        clicks: Number(post.link_clicks_count || 0)
      };
    });
  const postsWithClicks = rows.filter((item) => item.clicks > 0).length;
  const postsWithEngagement = rows.filter((item) =>
    item.score > 0
    || Number(item.likes_count || 0) > 0
    || Number(item.comments_count || 0) > 0
    || Number(item.shares_count || 0) > 0
    || Number(item.reach_count || 0) > 0
  ).length;
  const clickCoverage = rows.length ? postsWithClicks / rows.length : 0;
  const evidenceMode = trackedRows.length >= 3
    ? "website_continuation_clicks"
    : (postsWithClicks >= 5 ? "meta_link_clicks" : (postsWithEngagement >= 10 ? "engagement_proxy" : "structure_only"));
  const groups = facebookFragmentLengthBuckets.map((bucket) => {
    const items = rows.filter((item) => item.bucket === bucket.name);
    const trackedItems = trackedRows.filter((item) => item.bucket === bucket.name);
    const avg = (key) => items.length
      ? Math.round(items.reduce((sum, item) => sum + Number(item[key] || 0), 0) / items.length)
      : 0;
    const trackedAvg = (key) => trackedItems.length
      ? Math.round(trackedItems.reduce((sum, item) => sum + Number(item[key] || 0), 0) / trackedItems.length)
      : 0;
    const avgScore = avg("score");
    const avgClicks = avg("clicks");
    const avgTrackedClicks = trackedAvg("clicks");
    return {
      name: bucket.name,
      posts_count: items.length,
      tracked_packages_count: trackedItems.length,
      avg_score: avgScore,
      avg_clicks: avgClicks,
      avg_tracked_continuation_clicks: avgTrackedClicks,
      avg_comments: items.length ? Math.round(items.reduce((sum, item) => sum + Number(item.comments_count || 0), 0) / items.length) : 0,
      avg_shares: items.length ? Math.round(items.reduce((sum, item) => sum + Number(item.shares_count || 0), 0) / items.length) : 0,
      median_words: medianNumber(
        trackedItems.length ? trackedItems.map((item) => item.words) : items.map((item) => item.words)
      ),
      median_paragraphs: medianNumber(
        trackedItems.length ? trackedItems.map((item) => item.paragraphs) : items.map((item) => item.paragraphs),
        1
      ),
      target_min: bucket.target_min,
      target_max: bucket.target_max,
      ranking_score: evidenceMode === "website_continuation_clicks"
        ? avgTrackedClicks * 10 + avgScore
        : evidenceMode === "meta_link_clicks"
          ? avgClicks * 5 + avgScore
          : evidenceMode === "engagement_proxy"
            ? avgScore
            : items.length
    };
  }).filter((item) => item.posts_count || item.tracked_packages_count);
  groups.sort((a, b) => b.ranking_score - a.ranking_score || (b.posts_count + b.tracked_packages_count) - (a.posts_count + a.tracked_packages_count));
  const best = groups[0] || {
    name: "800-1200 символов",
    posts_count: 0,
    avg_score: 0,
    avg_clicks: 0,
    median_words: 150,
    median_paragraphs: 5,
    target_min: 800,
    target_max: 1200
  };
  const volumeScore = Math.min(45, Math.round((rows.length / 100) * 45));
  const coverageScore = evidenceMode === "website_continuation_clicks"
    ? Math.min(35, trackedRows.length * 5)
    : evidenceMode === "meta_link_clicks"
      ? Math.min(35, Math.round(clickCoverage * 100))
      : 10;
  const sampleScore = Math.min(20, (best.posts_count + Number(best.tracked_packages_count || 0)) * 2);
  const rawConfidence = Math.min(100, volumeScore + coverageScore + sampleScore);
  const confidence = evidenceMode === "engagement_proxy"
    ? Math.min(60, rawConfidence)
    : evidenceMode === "structure_only"
      ? Math.min(35, rawConfidence)
      : rawConfidence;
  return {
    status: rows.length || trackedRows.length ? "available" : "insufficient_data",
    evidence_mode: evidenceMode,
    source: trackedRows.length >= 3 ? "own_tracked_website_events" : (rows.length ? "own_facebook_posts" : "fallback_hypothesis"),
    posts_analyzed: rows.length,
    posts_with_link_clicks: postsWithClicks,
    posts_with_engagement: postsWithEngagement,
    tracked_packages_analyzed: trackedRows.length,
    tracked_continuation_clicks: continuationClicks.length,
    click_data_coverage_percent: Math.round(clickCoverage * 100),
    confidence_score: rows.length ? confidence : 10,
    confidence_level: confidence >= 75 ? "high" : confidence >= 45 ? "medium" : "low",
    recommended_length_bucket: best.name,
    target_characters: { min: best.target_min, max: best.target_max },
    target_words: best.median_words || Math.round(((best.target_min + best.target_max) / 2) / 6.2),
    target_paragraphs: Math.max(3, best.median_paragraphs || 5),
    recommended_story_share_percent: null,
    story_share_status: "unknown_until_full_story_and_facebook_fragment_are_linked",
    recommended_break_point: "after the first concrete conflict and before the answer, confession or main twist",
    length_groups: groups,
    note: evidenceMode === "website_continuation_clicks"
      ? "Recommendation prioritizes tracked continuation clicks linked to publishing packages."
      : evidenceMode === "meta_link_clicks"
        ? "Recommendation uses available Meta link-click signals from the connected Page."
        : evidenceMode === "engagement_proxy"
          ? "Meta and website click data are insufficient. Length is ranked by engagement only, so confidence is capped at 60%."
          : "No usable click or engagement metrics are available. Length reflects only the dominant structure of historical posts, not proven performance, so confidence is capped at 35%."
  };
}

function sentenceChunks(text = "") {
  return String(text || "")
    .split(/(?<=[.!?])\s+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function buildFacebookFragment(draft = {}, recommendation = buildFacebookFragmentRecommendation()) {
  const target = recommendation.target_characters || { min: 800, max: 1200 };
  const hook = stripLinks(draft.hook || draft.title || "").trim();
  const story = stripLinks(draft.full_story || draft.moral || "").trim();
  if (draft.story_quality?.format === "feature") {
    const half = facebookExcerpt(story);
    if (half) return {
      text: half,
      metrics: { characters: half.length, words: textWordCount(half), paragraphs: textParagraphCount(half),
        full_story_characters: story.length, story_share_percent: Math.round(100 * half.length / story.length),
        recommended_characters: { min: Math.floor(story.length * 0.4), max: Math.ceil(story.length * 0.6) },
        recommendation_confidence: recommendation.confidence_score, recommendation_evidence: "paragraph_boundary",
        break_point: "end_of_scene", link_in_post: false }
    };
  }
  const paragraphs = story.split(/\n+/).map((item) => item.trim()).filter(Boolean);
  const selected = hook ? [hook] : [];
  for (const paragraph of paragraphs) {
    if (hook && paragraph.toLowerCase().startsWith(hook.toLowerCase().slice(0, 80))) continue;
    const candidate = [...selected, paragraph].join("\n\n");
    if (candidate.length <= target.max) {
      selected.push(paragraph);
      if (candidate.length >= target.min && selected.length >= 3) break;
      continue;
    }
    for (const sentence of sentenceChunks(paragraph)) {
      const sentenceCandidate = [...selected, sentence].join("\n\n");
      if (sentenceCandidate.length > target.max && selected.join("\n\n").length >= target.min) break;
      selected.push(sentence);
      if (sentenceCandidate.length >= target.min) break;
    }
    break;
  }
  let fragment = selected.join("\n\n").trim();
  if (!fragment) fragment = hook || shortText(story, target.max);
  if (fragment.length > target.max) {
    const safeCut = fragment.slice(0, target.max);
    const sentenceEnd = Math.max(safeCut.lastIndexOf("."), safeCut.lastIndexOf("!"), safeCut.lastIndexOf("?"));
    fragment = (sentenceEnd >= Math.round(target.min * 0.7) ? safeCut.slice(0, sentenceEnd + 1) : safeCut).trim();
  }
  if (story && fragment.length < story.length && !/[.…!?]$/.test(fragment)) fragment += "…";
  const fullCharacters = story.length;
  return {
    text: fragment,
    metrics: {
      characters: fragment.length,
      words: textWordCount(fragment),
      paragraphs: textParagraphCount(fragment),
      full_story_characters: fullCharacters,
      story_share_percent: fullCharacters ? Math.min(100, Math.round((fragment.length / fullCharacters) * 100)) : 0,
      recommended_characters: target,
      recommendation_confidence: recommendation.confidence_score,
      recommendation_evidence: recommendation.evidence_mode,
      break_point: recommendation.recommended_break_point,
      link_in_post: false
    }
  };
}

function packageTrackingSummary(pkg = {}) {
  const events = readWebsiteEvents().filter((item) =>
    (pkg.id && item.package_id === pkg.id)
    || (pkg.campaign_id && item.campaign_id === pkg.campaign_id)
  );
  const clicks = events.filter((item) => item.event_type === "continuation_click").length;
  const views = events.filter((item) => item.event_type === "story_view").length;
  return {
    continuation_clicks: clicks,
    story_views: views,
    continuation_view_rate: clicks ? Math.round((views / clicks) * 100) : 0,
    events_count: events.length
  };
}

async function recordWebsiteEvent({ storyId = "", packageId = "", campaignId = "", eventType, source = "" }) {
  if (!eventType) return null;
  const event = {
    id: crypto.randomUUID(),
    story_id: storyId,
    package_id: packageId,
    campaign_id: campaignId,
    event_type: eventType,
    source,
    created_at: new Date().toISOString()
  };
  storageCache.websiteEvents = [event, ...readWebsiteEvents()].slice(0, 10000);
  writeJsonBackup(WEBSITE_EVENTS_FILE, storageCache.websiteEvents);
  await persistWebsiteEvents([event]);
  if (eventType === "continuation_click") {
    const clickCount = storageCache.websiteEvents.filter((item) => item.event_type === "continuation_click").length;
    if (clickCount % 10 === 1) {
      await autoSyncProjectBrainV2({ sources: ["website"], reason: "website_continuation_metrics_updated" });
    }
  }
  return event;
}

function realDataSources() {
  const stories = readStories();
  const websiteEvents = readWebsiteEvents();
  const facebookPosts = readFacebookPosts();
  const competitors = readCompetitors();
  const facebook = facebookConfigStatus();
  const telegram = telegramConfigStatus();
  const brain = readProjectBrain();
  const hasFacebookPosts = facebookPosts.length > 0;
  const hasCompetitors = competitors.length > 0;
  const hasStories = stories.length > 0;
  const sources = {
    facebook: {
      label: "Facebook Data",
      status: facebook.configured ? (hasFacebookPosts ? "real" : "connected_empty") : "not_connected",
      is_real: facebook.configured && hasFacebookPosts,
      message: facebook.configured
        ? (hasFacebookPosts ? "Facebook подключён, посты загружены." : "Facebook подключён, но посты ещё не загружены.")
        : "Нет реальных Facebook-данных. Используются демо-гипотезы.",
      posts_count: facebookPosts.length,
      page_name: facebook.page_name || facebook.page_id || "",
      oauth_connected: facebook.oauth_connected
    },
    website: {
      label: "Website Analytics",
      status: storageMode === "postgres"
        ? (websiteEvents.length ? "real_tracked_events" : "connected_empty")
        : (hasStories ? "local_json_fallback" : "empty"),
      is_real: storageMode === "postgres" && websiteEvents.length > 0,
      message: storageMode === "postgres"
        ? (websiteEvents.length ? "Website events сохраняются в PostgreSQL." : "Website tracking готов, но реальных событий пока нет.")
        : (hasStories ? "Доступны только локальные JSON-счётчики." : "Истории ещё не созданы."),
      stories_count: stories.length,
      events_count: websiteEvents.length,
      continuation_clicks: websiteEvents.filter((item) => item.event_type === "continuation_click").length,
      story_views: websiteEvents.filter((item) => item.event_type === "story_view").length,
      views: stories.reduce((sum, story) => sum + Number(story.views || 0), 0),
      clicks: stories.reduce((sum, story) => sum + Number(story.clicks || 0), 0)
    },
    competitors: {
      label: "Competitor Data",
      status: hasCompetitors ? "manual_public_sources" : "empty",
      is_real: false,
      message: hasCompetitors ? "Есть вручную добавленные публичные источники; чужой CTR не заявляется." : "Конкуренты ещё не добавлены.",
      competitors_count: competitors.length
    },
    project_brain: {
      label: "Project Brain",
      status: brain.updated_at ? "active" : "needs_refresh",
      is_real: Boolean(brain.updated_at),
      message: brain.updated_at ? "Project Brain активен и обновляется из доступных источников." : "Project Brain ещё нужно обновить.",
      updated_at: brain.updated_at || null
    },
    telegram: {
      label: "Telegram Center",
      status: telegram.configured ? "connected" : "not_connected",
      is_real: telegram.configured,
      message: telegram.configured ? "Telegram готов отправлять отчёты." : "Telegram не подключён: нет BOT_TOKEN или CHAT_ID."
    },
    storage: {
      label: "Storage",
      status: storageMode,
      is_real: storageMode === "postgres",
      message: storageMode === "postgres" ? "Основная база PostgreSQL активна." : "Локальный JSON backup mode."
    }
  };
  const warnings = [];
  if (!sources.facebook.is_real) warnings.push("Нет реальных Facebook-постов: подключите Facebook Connect и загрузите Page Posts.");
  if (!sources.competitors.competitors_count) warnings.push("Нет данных конкурентов: добавьте конкурентов или подключите live-анализ позже.");
  if (!sources.telegram.is_real) warnings.push("Telegram Center не подключён: ежедневные отчёты не отправляются.");
  if (storageMode !== "postgres") warnings.push("PostgreSQL не подключён: сейчас используется локальный JSON backup mode.");
  return {
    mode: sources.facebook.is_real ? "real" : (hasStories || hasCompetitors ? "mixed_verified_and_unmeasured" : "no_real_data"),
    notice: sources.facebook.is_real
      ? "Используются реальные Facebook-данные."
      : "Нет реальных Facebook-данных. Используются демо-данные и локальные данные проекта.",
    sources,
    warnings
  };
}

function bestStoryFormatsFromData(posts, stories) {
  const formats = [];
  if (posts.length) {
    const best = [...posts].sort((a, b) => Number(b.total_score || 0) - Number(a.total_score || 0))[0];
    formats.push({
      name: "Facebook hook + cliffhanger + first comment link",
      evidence: "real_facebook_posts",
      topic: best.detected_topic || detectTopic(best.message || ""),
      emotion: best.detected_emotion || detectEmotion(best.message || ""),
      score: Number(best.total_score || 0)
    });
  }
  if (stories.length) {
    formats.push({
      name: "Local story continuation page",
      evidence: "local_site_data",
      topic: stories[0]?.category || "Жизненные истории",
      score: stories.reduce((sum, story) => sum + Number(story.views || 0) + Number(story.clicks || 0), 0)
    });
  }
  if (!formats.length) {
    formats.push({
      name: "Demo format: family conflict, short hook, emotional continuation",
      evidence: "demo",
      topic: "Семья",
      score: 0
    });
  }
  return formats;
}

function buildRealDataLayer() {
  const sourceState = realDataSources();
  const stories = readStories();
  const facebookPosts = readFacebookPosts();
  const competitors = readCompetitors();
  const audience = buildAudienceInsights();
  const competitorAnalysis = buildCompetitorAnalysis();
  const recommendations = [
    sourceState.sources.facebook.is_real
      ? "Facebook Data подключены: используйте лучшие реальные темы, эмоции и время публикаций."
      : "Подключите Facebook Connect и загрузите Page Posts, чтобы заменить демо-гипотезы реальными выводами.",
    competitors.length
      ? "Competitor Analyst использует ручные данные; не копируйте тексты, берите только закономерности."
      : "Добавьте конкурентов, чтобы сравнивать свои результаты с рынком.",
    stories.length
      ? "Локальные истории доступны для Website Story Optimizer и похожих историй."
      : "Создайте первые истории, чтобы сайт начал давать собственные сигналы.",
    telegramConfigStatus().configured
      ? "Telegram Center готов отправлять статус и рекомендации."
      : "Добавьте BOT_TOKEN и CHAT_ID локально, чтобы получать отчёты в Telegram."
  ];
  return {
    generated_at: new Date().toISOString(),
    ...sourceState,
    counts: {
      stories: stories.length,
      facebook_posts: facebookPosts.length,
      competitors: competitors.length,
      website_events: readWebsiteEvents().length,
      story_dna: readStoryDna().length,
      scheduled_posts: readScheduledPosts().length,
      publishing_packages: readPublishingPackages().length,
      recommendations: recommendations.length
    },
    entities: {
      stories: stories.slice(0, 20),
      facebook_posts: facebookPosts.slice(0, 50),
      competitors: competitors.slice(0, 20)
    },
    insights: {
      audience,
      competitor: competitorAnalysis,
      best_lengths: audience.length_analysis || [],
      best_story_formats: bestStoryFormatsFromData(facebookPosts, stories)
    },
    recommendations
  };
}

function imageInsightFromPost(post) {
  if (post.image_analysis?.tags?.length) {
    return `${post.image_analysis.tags.join(", ")}, ${post.image_analysis.people_hint || "семейная сцена"}, ${post.image_analysis.scene_hint || "бытовая сцена"}, ${post.image_analysis.emotion_hint || post.detected_emotion || "эмоциональный момент"}`;
  }
  const text = post.message || "";
  const topic = post.detected_topic;
  const scene = /кухн/i.test(text) ? "кухня" : /больниц/i.test(text) ? "больничный коридор" : /дом|квартир/i.test(text) ? "дом или квартира" : "семейная бытовая сцена";
  const people = /сын|дочь|мать|отец|свекров|невест/i.test(text) ? "2 человека или семейная сцена" : "1-2 человека";
  const conflict = /ссор|тайн|измен|наслед|молч|обид/i.test(text) ? "конфликтная сцена" : "спокойная эмоциональная сцена";
  return `${people}, ${scene}, ${topic.toLowerCase()}, ${conflict}, фотореалистичный бытовой стиль`;
}

function buildAudienceInsights() {
  const posts = readFacebookPosts().map((post) => {
    const message = post.message || "";
    const analysis = enrichFacebookPostAnalysis(post);
    const chars = Number(post.text_length || analysis.text_length || message.length);
    const paragraphs = Number(post.paragraphs_count || analysis.paragraphs_count || 1);
    return {
      ...post,
      detected_topic: analysis.detected_topic,
      detected_emotion: analysis.detected_emotion,
      image_analysis: analysis.image_analysis,
      text_length: chars,
      paragraphs_count: paragraphs,
      length_bucket: lengthBucket(chars),
      time_bucket: post.published_at ? timeBucket(post.published_at) : "нет даты",
      weekday: post.published_at ? new Intl.DateTimeFormat("ru-RU", { weekday: "long" }).format(new Date(post.published_at)) : "нет даты"
    };
  });

  const topTopics = groupStats(posts, (post) => post.detected_topic);
  const topEmotions = groupStats(posts, (post) => post.detected_emotion);
  const topLength = groupStats(posts, (post) => post.length_bucket);
  const topTime = groupStats(posts, (post) => post.time_bucket);
  const topWeekday = groupStats(posts, (post) => post.weekday);
  const bestPosts = [...posts].sort((a, b) => Number(b.total_score || 0) - Number(a.total_score || 0)).slice(0, 10);
  const weakPosts = [...posts].sort((a, b) => Number(a.total_score || 0) - Number(b.total_score || 0)).slice(0, 10);
  const dataState = realDataSources();
  const bestImageType = bestPosts[0] ? imageInsightFromPost(bestPosts[0]) : "Нужны загруженные посты с изображениями. Базовая рекомендация: пожилая женщина + семейный конфликт + кухня.";
  const bestTopic = topTopics[0]?.name || "недостаточно данных";
  const bestEmotion = topEmotions[0]?.name || "недостаточно данных";
  const bestTime = topTime[0]?.name || "недостаточно данных";
  const bestLength = topLength[0]?.name || "недостаточно данных";
  const recommendations = posts.length
    ? [
        `Лучше всего сейчас работает тема "${bestTopic}" со средним рейтингом ${topTopics[0]?.avg_score || 0}.`,
        `Эмоция "${bestEmotion}" чаще даёт сильную реакцию аудитории.`,
        `Лучшее окно публикации по текущим данным: ${bestTime}.`,
        `Оптимальная длина Facebook-поста: ${bestLength}.`,
        `Рекомендуемый тип изображения: ${bestImageType}.`,
        "Для Story Writer используйте лучшие темы и эмоции как приоритетные идеи.",
        "Для Facebook Post Optimizer делайте обрыв перед самым сильным семейным конфликтом.",
        "Для Image Creator чаще тестируйте бытовые семейные сцены с живыми лицами и ясной эмоцией."
      ]
    : [
        "Загрузите последние посты Facebook, чтобы Audience Analyst начал учиться на вашей аудитории.",
        "Пока данных нет, используйте базовую гипотезу: семейный конфликт, кухня, письмо или разговор с взрослым ребёнком.",
        "После загрузки постов помощники Story Writer, Facebook Post Optimizer и Image Creator смогут ориентироваться на реальные темы и эмоции."
      ];

  return {
    data_mode: dataState.mode,
    data_notice: dataState.notice,
    data_sources: dataState.sources,
    data_warnings: dataState.warnings,
    posts_count: posts.length,
    best_topics: topTopics.slice(0, 5),
    best_emotions: topEmotions.slice(0, 5),
    best_time: bestTime,
    best_weekday: topWeekday[0]?.name || "недостаточно данных",
    best_length: bestLength,
    best_image_type: bestImageType,
    length_analysis: topLength,
    time_analysis: topTime,
    best_posts: bestPosts,
    weak_posts: weakPosts,
    recommendations
  };
}

function audienceGuidance() {
  const insights = buildAudienceInsights();
  const competitor = competitorGuidance();
  if (!insights.posts_count) {
    return `Анализ аудитории: пока нет загруженных публикаций Facebook. Используйте базовую гипотезу: семейный конфликт, сильная эмоция, бытовая фотореалистичная сцена. ${competitor}`;
  }
  return `Анализ аудитории: приоритетная тема «${insights.best_topics[0]?.name || "Жизненные истории"}», эмоция «${insights.best_emotions[0]?.name || "тревога"}», рекомендуемое время «${insights.best_time}», длина «${insights.best_length}», изображение «${insights.best_image_type}». ${competitor}`;
}

function competitorSignals(competitor) {
  const text = `${competitor.name || ""} ${competitor.url || ""} ${competitor.category || ""} ${competitor.notes || ""}`;
  const topic = detectTopic(text);
  const emotion = detectEmotion(text);
  const isFacebook = /facebook|fb\.com/i.test(competitor.url || "") || /facebook/i.test(competitor.category || "");
  const imageStyle = /стар|пожил|мать|свекров|бабуш/i.test(text)
    ? "пожилые люди, кухня или старая квартира, напряженный разговор"
    : /наслед|дом|квартир/i.test(text)
      ? "старый дом, документы, письмо или семейный спор за столом"
      : "реалистичная бытовая семейная сцена с 1-2 людьми";
  const headlineStyle = /тайн|правд|письм|конверт|измен|наслед/i.test(text)
    ? "эмоциональная фраза + скрытая правда + обрыв перед поворотом"
    : "простая жизненная фраза + конфликт в первой строке";
  return {
    topic,
    emotion,
    isFacebook,
    imageStyle,
    headlineStyle,
    frequencyHint: isFacebook ? "1-4 поста в день, тестировать вечерние публикации" : "регулярные подборки и похожие истории на сайте",
    structure: "начало с эмоциональной бытовой сцены, конфликт в первом блоке, интрига перед ссылкой, поворот не раскрывать полностью"
  };
}

function tally(items, key) {
  const map = new Map();
  for (const item of items) map.set(item[key], (map.get(item[key]) || 0) + 1);
  return [...map.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count);
}

function buildCompetitorAnalysis() {
  const competitors = readCompetitors();
  const enriched = competitors.map((competitor) => ({
    ...competitor,
    analysis: competitorSignals(competitor)
  }));
  const topics = tally(enriched.map((item) => item.analysis), "topic");
  const emotions = tally(enriched.map((item) => item.analysis), "emotion");
  const images = tally(enriched.map((item) => item.analysis), "imageStyle");
  const headlines = tally(enriched.map((item) => item.analysis), "headlineStyle");
  const totalFollowers = enriched.reduce((sum, item) => sum + Number(item.followers_count || 0), 0);
  const recommendations = competitors.length
    ? [
        `Не копировать сюжеты конкурентов: использовать только закономерности тем, эмоций и формата.`,
        `Story Writer: чаще тестировать тему "${topics[0]?.name || "Семья"}" и эмоцию "${emotions[0]?.name || "тревога"}".`,
        `Facebook Post Optimizer: начинать с эмоциональной фразы и обрывать историю до раскрытия главного поворота.`,
        `Image Creator: пробовать стиль "${images[0]?.name || "реалистичная бытовая семейная сцена"}".`,
        `Website Story Optimizer: после текста вести читателя в похожие истории той же темы.`,
        `Audience Analyst: сравнивать собственные клики и реакции с рыночными гипотезами из Competitor Analyst.`
      ]
    : [
        "Добавьте 3-5 Facebook-страниц или сайтов конкурентов, чтобы увидеть рыночные закономерности.",
        "Не вставляйте чужие тексты целиком. Достаточно названия, ссылки и коротких наблюдений по формату.",
        "Для старта тестируйте семейный конфликт, наследство, свекровь, письмо, кухню и пожилых персонажей."
      ];
  return {
    competitors: enriched,
    stats: {
      competitors_count: competitors.length,
      facebook_pages: enriched.filter((item) => item.analysis.isFacebook).length,
      websites: enriched.filter((item) => !item.analysis.isFacebook).length,
      total_followers: totalFollowers,
      average_followers: competitors.length ? Math.round(totalFollowers / competitors.length) : 0
    },
    popular_topics: topics,
    popular_emotions: emotions,
    best_images: images,
    best_headlines: headlines,
    story_structure: [
      "Начало: бытовая эмоциональная сцена или фраза, которую легко понять аудитории 40-65+.",
      "Конфликт: появляется в первом или втором абзаце.",
      "Интрига: создается через письмо, наследство, молчание, измену или семейную тайну.",
      "Поворот: не раскрывается в Facebook-посте, уводит на сайт.",
      "Обрыв: перед главным признанием или неожиданным поступком."
    ],
    recommendations
  };
}

function competitorGuidance() {
  const analysis = buildCompetitorAnalysis();
  if (!analysis.competitors.length) {
    return "Анализ конкурентов: конкуренты пока не добавлены; избегайте копирования и используйте оригинальные сюжеты.";
  }
  return `Анализ конкурентов: рыночная гипотеза — тема «${analysis.popular_topics[0]?.name || "Семья"}», эмоция «${analysis.popular_emotions[0]?.name || "тревога"}», изображение «${analysis.best_images[0]?.name || "бытовая семейная сцена"}»; не копировать тексты и изображения.`;
}

function readProjectBrain() {
  return storageCache.projectBrain;
}

async function writeProjectBrain(brain) {
  storageCache.projectBrain = brain;
  writeJsonBackup(PROJECT_BRAIN_FILE, brain);
  if (!pgPool) return;
  try {
    await pgPool.query(
      `insert into project_brain (
        id, best_topics, best_images, best_times, best_titles, best_emotions, best_publications, best_ctr,
        best_lengths, best_story_formats, successful_stories, unsuccessful_stories, audience_analytics,
        competitor_analytics, internet_research, publication_statistics, data_quality, work_history,
        autopilot_runs, recommendations, updated_at
      ) values ('main', $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, now())
      on conflict (id) do update set
        best_topics = excluded.best_topics,
        best_images = excluded.best_images,
        best_times = excluded.best_times,
        best_titles = excluded.best_titles,
        best_emotions = excluded.best_emotions,
        best_publications = excluded.best_publications,
        best_ctr = excluded.best_ctr,
        best_lengths = excluded.best_lengths,
        best_story_formats = excluded.best_story_formats,
        successful_stories = excluded.successful_stories,
        unsuccessful_stories = excluded.unsuccessful_stories,
        audience_analytics = excluded.audience_analytics,
        competitor_analytics = excluded.competitor_analytics,
        internet_research = excluded.internet_research,
        publication_statistics = excluded.publication_statistics,
        data_quality = excluded.data_quality,
        work_history = excluded.work_history,
        autopilot_runs = excluded.autopilot_runs,
        recommendations = excluded.recommendations,
        updated_at = now()`,
      [
        JSON.stringify(brain.best_topics || []),
        JSON.stringify(brain.best_images || []),
        JSON.stringify(brain.best_times || []),
        JSON.stringify(brain.best_titles || []),
        JSON.stringify(brain.best_emotions || []),
        JSON.stringify(brain.best_publications || []),
        JSON.stringify(brain.best_ctr || []),
        JSON.stringify(brain.best_lengths || []),
        JSON.stringify(brain.best_story_formats || []),
        JSON.stringify(brain.successful_stories || []),
        JSON.stringify(brain.unsuccessful_stories || []),
        JSON.stringify(brain.audience_analytics || {}),
        JSON.stringify(brain.competitor_analytics || {}),
        JSON.stringify(brain.internet_research || {}),
        JSON.stringify(brain.publication_statistics || {}),
        JSON.stringify(brain.data_quality || {}),
        JSON.stringify(brain.work_history || []),
        JSON.stringify(brain.autopilot_runs || []),
        JSON.stringify(brain.recommendations || [])
      ]
    );
  } catch (error) {
    console.warn(`PostgreSQL project_brain persist failed: ${error.message}`);
  }
}

function scorePercent(value, max) {
  if (!max) return 0;
  return Math.round((Number(value || 0) / max) * 100);
}

function buildInternetResearchSnapshot(audience, competitor, stories) {
  const localThemes = countBy(stories, (story) => story.category)
    .slice(0, 8)
    .map((item) => item.name);
  const competitorThemes = (competitor.popular_topics || []).slice(0, 8).map((item) => item.name);
  const audienceThemes = (audience.best_topics || []).slice(0, 8).map((item) => item.name);
  return {
    status: "scaffolded",
    data_source: "local_patterns_plus_manual_competitor_inputs",
    notice: "Internet Story Researcher is prepared, but live web research is not connected yet.",
    trends: [...new Set([...audienceThemes, ...competitorThemes, ...localThemes])].slice(0, 12),
    originality_rule: "Use public trends only as pattern signals. Never copy text, images, characters, or endings.",
    future_connectors: ["search_api", "rss_feeds", "trend_sources", "manual_research_notes"],
    updated_at: new Date().toISOString()
  };
}

function rebuildProjectBrain() {
  const audience = buildAudienceInsights();
  const competitor = buildCompetitorAnalysis();
  const posts = readFacebookPosts();
  const stories = readStories();
  const dataState = realDataSources();
  const storyDnaItems = readStoryDna().length ? readStoryDna() : readResearchStories().map(storyDnaFromResearchStory).filter(Boolean);
  const storyDnaStats = buildStoryDnaStatistics(storyDnaItems);
  const maxTopicScore = Math.max(1, ...(audience.best_topics || []).map((item) => item.avg_score || 0));
  const bestTopics = (audience.best_topics.length ? audience.best_topics : competitor.popular_topics).slice(0, 8).map((item) => ({
    topic: item.name,
    publications_count: item.posts_count || item.count || 0,
    average_likes: item.avg_likes || 0,
    average_comments: item.avg_comments || 0,
    average_ctr: item.avg_clicks ? `${item.avg_clicks} кликов в среднем` : "нет данных",
    average_reading_time: "нет данных",
    total_score: item.avg_score || scorePercent(item.count || 0, maxTopicScore)
  }));
  const bestImages = [
    ...(audience.best_image_type ? [audience.best_image_type] : []),
    ...(competitor.best_images || []).map((item) => item.name)
  ].filter(Boolean).slice(0, 8).map((type, index) => ({
    image_type: type,
    character_age: /пожил|стар|мать|свекров/i.test(type) ? "55-70" : "40-65",
    emotions: /конфликт|напряж/i.test(type) ? "тревога, удивление" : "семейное тепло, надежда",
    is_family_scene: /сем|мать|свекров|кухн|дом/i.test(type),
    clicks_count: posts[index]?.link_clicks_count || 0,
    success_score: posts[index]?.total_score || Math.max(10, 80 - index * 8)
  }));
  const bestTimes = (audience.time_analysis || []).slice(0, 6).map((item) => ({
    weekday: audience.best_weekday || "недостаточно данных",
    time: item.name,
    average_reach: item.avg_reach || 0,
    average_ctr: item.avg_clicks || 0,
    efficiency_score: item.avg_score || 0
  }));
  const bestEmotions = (audience.best_emotions || []).slice(0, 8).map((item) => ({
    emotion: item.name,
    publications_count: item.posts_count || 0,
    average_likes: item.avg_likes || 0,
    average_comments: item.avg_comments || 0,
    average_clicks: item.avg_clicks || 0,
    total_score: item.avg_score || 0
  }));
  const bestPublications = [...posts]
    .sort((a, b) => Number(b.total_score || 0) - Number(a.total_score || 0))
    .slice(0, 20)
    .map((post) => ({
      facebook_post_id: post.facebook_post_id,
      published_at: post.published_at,
      message: post.message,
      permalink_url: post.permalink_url,
      image_url: post.image_url,
      topic: post.detected_topic || detectTopic(post.message || ""),
      emotion: post.detected_emotion || detectEmotion(post.message || ""),
      likes: Number(post.likes_count || 0),
      comments: Number(post.comments_count || 0),
      shares: Number(post.shares_count || 0),
      reach: Number(post.reach_count || 0),
      link_clicks: Number(post.link_clicks_count || 0),
      ctr: Number(post.reach_count || 0) ? `${((Number(post.link_clicks_count || 0) / Number(post.reach_count || 1)) * 100).toFixed(2)}%` : "нет данных",
      total_score: Number(post.total_score || 0),
      conclusions: "Use as a signal for topic, emotion, length and posting time. Do not copy text or image."
    }));
  const bestCtr = [...posts]
    .filter((post) => Number(post.reach_count || 0) > 0)
    .map((post) => ({
      facebook_post_id: post.facebook_post_id,
      topic: post.detected_topic || detectTopic(post.message || ""),
      reach: Number(post.reach_count || 0),
      link_clicks: Number(post.link_clicks_count || 0),
      ctr_value: Number(post.link_clicks_count || 0) / Number(post.reach_count || 1),
      ctr: `${((Number(post.link_clicks_count || 0) / Number(post.reach_count || 1)) * 100).toFixed(2)}%`
    }))
    .sort((a, b) => b.ctr_value - a.ctr_value)
    .slice(0, 10);
  const bestLengths = (audience.length_analysis || []).slice(0, 8).map((item) => ({
    length: item.name,
    publications_count: item.posts_count || 0,
    average_likes: item.avg_likes || 0,
    average_comments: item.avg_comments || 0,
    average_clicks: item.avg_clicks || 0,
    total_score: item.avg_score || 0,
    evidence: dataState.sources.facebook.is_real ? "real_facebook_posts" : "demo_or_local"
  }));
  const bestStoryFormats = bestStoryFormatsFromData(posts, stories);
  const storyPerformance = stories.map((story) => {
    const views = Number(story.views || 0);
    const clicks = Number(story.clicks || 0);
    return {
      id: story.id,
      title: story.title,
      slug: story.slug,
      category: story.category,
      status: normalizeStoryStatus(story.status),
      views,
      clicks,
      ctr: views ? `${((clicks / views) * 100).toFixed(2)}%` : "нет данных",
      score: views + clicks * 5,
      image: story.image,
      created_at: story.created_at,
      conclusion: views || clicks
        ? "Use this story as a local performance signal."
        : "Needs traffic data before making a strong conclusion."
    };
  }).sort((a, b) => b.score - a.score);
  const successfulStories = storyPerformance
    .filter((story) => story.score > 0 || ["approved", "scheduled", "published"].includes(story.status))
    .slice(0, 20);
  const unsuccessfulStories = storyPerformance
    .filter((story) => story.score === 0 || ["draft", "review", "rejected"].includes(story.status))
    .slice(-20)
    .reverse();
  const bestTitles = [
    ...successfulStories.map((story) => ({
      title: story.title,
      topic: story.category,
      score: story.score,
      source: "website_story"
    })),
    ...bestPublications.slice(0, 10).map((post) => ({
      title: shortText(post.message || "", 110),
      topic: post.topic,
      score: post.total_score,
      source: "facebook_post"
    }))
  ].filter((item) => item.title).slice(0, 20);
  const audienceAnalytics = {
    best_topics: audience.best_topics || [],
    best_emotions: audience.best_emotions || [],
    best_time: audience.best_time || null,
    best_weekday: audience.best_weekday || null,
    best_length: audience.best_length || null,
    best_image_type: audience.best_image_type || null,
    weak_posts: (audience.weak_posts || []).slice(0, 10),
    recommendations: audience.recommendations || [],
    data_notice: audience.data_notice || ""
  };
  const competitorAnalytics = {
    competitors_count: competitor.stats?.competitors_count || (competitor.competitors || []).length || 0,
    popular_topics: competitor.popular_topics || [],
    popular_emotions: competitor.popular_emotions || [],
    best_images: competitor.best_images || [],
    best_headlines: competitor.best_headlines || [],
    recommendations: competitor.recommendations || []
  };
  const publicationStatistics = {
    stories_total: stories.length,
    draft: stories.filter((story) => normalizeStoryStatus(story.status) === "draft").length,
    review: stories.filter((story) => normalizeStoryStatus(story.status) === "review").length,
    approved: stories.filter((story) => normalizeStoryStatus(story.status) === "approved").length,
    scheduled: stories.filter((story) => normalizeStoryStatus(story.status) === "scheduled").length,
    published: stories.filter((story) => normalizeStoryStatus(story.status) === "published").length,
    rejected: stories.filter((story) => normalizeStoryStatus(story.status) === "rejected").length,
    facebook_posts_total: posts.length,
    total_views: stories.reduce((sum, story) => sum + Number(story.views || 0), 0),
    total_clicks: stories.reduce((sum, story) => sum + Number(story.clicks || 0), 0),
    total_likes: posts.reduce((sum, post) => sum + Number(post.likes_count || 0), 0),
    total_comments: posts.reduce((sum, post) => sum + Number(post.comments_count || 0), 0),
    total_shares: posts.reduce((sum, post) => sum + Number(post.shares_count || 0), 0),
    total_reach: posts.reduce((sum, post) => sum + Number(post.reach_count || 0), 0),
    total_link_clicks: posts.reduce((sum, post) => sum + Number(post.link_clicks_count || 0), 0)
  };
  const existingAutopilotV1 = readProjectBrain().internet_research?.autopilot_v1;
  const internetResearch = {
    ...buildInternetResearchSnapshot(audience, competitor, stories),
    ...(existingAutopilotV1 ? { autopilot_v1: existingAutopilotV1 } : {}),
    project_brain_v2: storyDnaStats
  };
  const workHistory = stories.slice(0, 20).map((story, index) => ({
    story_number: index + 1,
    topic: story.category,
    image: story.image,
    facebook_post: story.facebook_text,
    website_continuation: story.website_text,
    likes: 0,
    comments: 0,
    clicks: Number(story.clicks || 0),
    ctr: story.views ? `${Math.round((Number(story.clicks || 0) / Number(story.views || 1)) * 100)}%` : "нет данных",
    conclusions: "Нужно связать историю с Facebook-постом и аналитикой переходов для точного вывода."
  }));
  const recommendations = [
    `Сегодня рекомендую: история про ${bestTopics[0]?.topic || "семью"}.`,
    `Эмоция: ${audience.best_emotions?.[0]?.name || "тревога + надежда"}.`,
    `Story DNA: чаще использовать "${storyDnaStats.top_hooks[0]?.name || "hidden truth hook"}" и конфликт "${storyDnaStats.top_conflicts[0]?.name || "family moral conflict"}".`,
    `Изображение: ${bestImages[0]?.image_type || "пожилая женщина + семейный конфликт + кухня"}.`,
    `Публикация: ${bestTimes[0]?.time || "19:00"}.`,
    `Длина Facebook-поста: ${audience.best_length || "800-1200 символов"}.`,
    "Не копировать чужие истории: использовать только закономерности и создавать оригинальные сюжеты."
  ];
  return {
    best_topics: bestTopics,
    best_images: bestImages,
    best_times: bestTimes,
    best_titles: bestTitles,
    best_emotions: bestEmotions,
    best_publications: bestPublications,
    best_ctr: bestCtr,
    best_lengths: bestLengths,
    best_story_formats: bestStoryFormats,
    successful_stories: successfulStories,
    unsuccessful_stories: unsuccessfulStories,
    audience_analytics: audienceAnalytics,
    competitor_analytics: competitorAnalytics,
    internet_research: internetResearch,
    publication_statistics: publicationStatistics,
    data_quality: {
      ...dataState,
      project_brain_v2: {
        status: storyDnaStats.story_dna_count ? "active" : "needs_research_data",
        story_dna_count: storyDnaStats.story_dna_count,
        brain_confidence_score: storyDnaStats.brain_confidence_score,
        stores_full_text: false,
        updated_at: storyDnaStats.updated_at
      }
    },
    work_history: workHistory,
    autopilot_runs: [
      {
        id: crypto.randomUUID(),
        created_at: new Date().toISOString(),
        mode: "analysis_only",
        plan: [
          "Project Brain обновлен из Facebook, сайта, Audience Analyst и Competitor Analyst.",
          "Story Writer получает тему и эмоцию из Project Brain.",
          "Human Rewriter должен сделать текст живым и не похожим на ИИ.",
          "Image Creator получает лучший тип изображения.",
          "Facebook Post Optimizer и Website Story Optimizer получают рекомендации по длине и структуре."
        ]
      },
      ...(readProjectBrain().autopilot_runs || []).slice(0, 19)
    ],
    recommendations,
    updated_at: new Date().toISOString()
  };
}

async function updateProjectBrain() {
  await learnStoryDnaFromResearchStories(readResearchStories());
  const brain = rebuildProjectBrain();
  await writeProjectBrain(brain);
  return brain;
}

function autopilotStatus() {
  const facebookReady = facebookConfigStatus().configured;
  const telegramReady = telegramConfigStatus().configured;
  return [
    ["Story Writer", "✅"],
    ["Human Rewriter", "✅"],
    ["Image Creator", "✅"],
    ["Audience Analyst", "✅"],
    ["Competitor Analyst", "✅"],
    ["Facebook API", facebookReady ? "✅" : "⏳"],
    ["Telegram Bot", telegramReady ? "✅" : "⏳"],
    ["Website Analytics", "⏳"],
    ["Competitor Live Analysis", "⏳"]
  ];
}

function storyHook(message = "") {
  const clean = String(message || "").replace(/\s+/g, " ").trim();
  return clean.split(/(?<=[.!?])\s+/).filter(Boolean).slice(0, 2).join(" ").slice(0, 220);
}

function hookPattern(message = "") {
  const hook = storyHook(message).toLowerCase();
  if (!hook) return "no text";
  if (/[?]/.test(hook)) return "question hook";
  if (/secret|letter|envelope|truth|old|found|hidden|тайн|письм|конверт|правд/i.test(hook)) return "hidden truth hook";
  if (/mother|son|daughter|family|husband|wife|мать|сын|дочь|семь|муж|жен/i.test(hook)) return "family conflict hook";
  if (/money|inherit|house|apartment|наслед|квартир|дом|деньг/i.test(hook)) return "inheritance or money hook";
  if (/suddenly|never expected|вдруг|не ожид/i.test(hook)) return "sudden twist hook";
  return "emotional scene hook";
}

function storyFormatFromPost(post) {
  const text = post.message || "";
  const chars = Number(post.text_length || text.length || 0);
  const paragraphs = Number(post.paragraphs_count || text.split(/\n+/).filter(Boolean).length || 1);
  const hasImage = Boolean(post.image_url || post.full_picture || post.image_analysis?.has_image);
  const bucket = chars < 600 ? "short" : chars <= 1200 ? "medium" : "long";
  return `${bucket} post, ${paragraphs} paragraphs, ${hasImage ? "image" : "no image"}, ${hookPattern(text)}`;
}

function storyDnaSourceType(story = {}) {
  const source = `${story.source || ""} ${story.url || story.source_url || ""}`.toLowerCase();
  if (source.includes("facebook.com")) return "facebook";
  if (source.includes("reddit.com") || source.includes("reddit")) return "reddit";
  if (source.includes("tiktok.com") || source.includes("tiktok")) return "tiktok";
  if (source.includes("youtube.com") || source.includes("youtu.be") || source.includes("youtube")) return "youtube";
  if (source.includes("manual")) return "manual";
  return "website";
}

function storyDnaText(story = {}) {
  return [story.title, story.summary, story.emotion, story.category, ...(Array.isArray(story.keywords) ? story.keywords : [])]
    .filter(Boolean)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

function storyDnaSentences(text = "") {
  return String(text || "")
    .split(/(?<=[.!?])\s+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function matchStoryDnaPattern(text = "", rules = [], fallback = "general life story") {
  const lower = String(text || "").toLowerCase();
  const found = rules.find(([, regex]) => regex.test(lower));
  return found ? found[0] : fallback;
}

function storyDnaConflictType(text = "") {
  return matchStoryDnaPattern(text, [
    ["betrayal secret", /betray|cheat|affair|secret|lied|hidden|измен|преда|тайн|обман/i],
    ["inheritance dispute", /inherit|will|money|house|apartment|property|наслед|завещ|квартир|дом|деньг/i],
    ["mother-in-law pressure", /mother.?in.?law|in-law|свекров|невестк|тещ/i],
    ["parent-child conflict", /mother|father|son|daughter|child|parent|мать|отец|сын|дочь|дет/i],
    ["poverty versus dignity", /poverty|poor|debt|homeless|бедн|долг|нищ/i],
    ["old love returns", /first love|lost love|reunion|любов|встреч|вернул/i],
    ["revenge choice", /revenge|payback|ответил|отомст|мест/i]
  ], "family moral conflict");
}

function storyDnaTwistType(text = "") {
  return matchStoryDnaPattern(text, [
    ["hidden truth revealed", /truth|secret|letter|envelope|found|hidden|правд|тайн|письм|конверт|нашл/i],
    ["role reversal", /actually|instead|turned out|оказал|вдруг|на самом деле/i],
    ["late confession", /confess|admitted|told her|признал|сказал правд/i],
    ["unexpected kindness", /kindness|helped|forgave|помог|простил|доброт/i],
    ["inheritance surprise", /inherit|will|estate|наслед|завещ/i]
  ], "emotional late reveal");
}

function storyDnaEndingType(text = "") {
  return matchStoryDnaPattern(text, [
    ["forgiveness ending", /forgive|forgave|простил|простила|прощ/i],
    ["justice ending", /justice|court|truth won|справедлив|суд|наказ/i],
    ["bittersweet ending", /sad|tears|goodbye|груст|слез|прощай/i],
    ["hopeful reunion", /reunion|returned|together|вернул|вместе|снова/i],
    ["moral lesson", /lesson|moral|understood|понял|вывод|урок/i]
  ], "moral emotional ending");
}

function storyDnaCharacters(text = "") {
  const lower = String(text || "").toLowerCase();
  const roles = [
    ["older woman", /older woman|elderly|grandmother|пожил|бабуш|стар/i],
    ["mother", /mother|mom|мать|мама/i],
    ["father", /father|dad|отец|папа/i],
    ["adult son", /son|сын/i],
    ["adult daughter", /daughter|дочь/i],
    ["husband", /husband|муж/i],
    ["wife", /wife|жена/i],
    ["mother-in-law", /mother.?in.?law|свекров/i],
    ["neighbor", /neighbor|сосед/i]
  ];
  return roles.filter(([, regex]) => regex.test(lower)).map(([name]) => name).slice(0, 6);
}

function storyDnaAgeGroup(text = "") {
  const lower = String(text || "").toLowerCase();
  if (/elderly|grandmother|grandfather|retired|пенси|пожил|стар/i.test(lower)) return "60+";
  if (/mother|father|husband|wife|мать|отец|муж|жена/i.test(lower)) return "40-65";
  if (/son|daughter|young|сын|дочь|молод/i.test(lower)) return "25-45";
  return "40-65+";
}

function storyDnaFamilyStructure(text = "") {
  return matchStoryDnaPattern(text, [
    ["mother and adult child", /mother|son|daughter|мать|сын|дочь/i],
    ["married couple", /husband|wife|marriage|муж|жена|брак/i],
    ["in-law triangle", /mother.?in.?law|in-law|свекров|невестк/i],
    ["siblings and inheritance", /brother|sister|inherit|брат|сестр|наслед/i],
    ["lonely elder and family", /elderly|alone|grandmother|пожил|один|бабуш/i]
  ], "family circle");
}

function storyDnaDialogueDensity(text = "") {
  const clean = String(text || "");
  const quotes = (clean.match(/["“”«»]/g) || []).length;
  const dialogueMarkers = (clean.match(/\b(?:said|asked|answered|told)\b|(?:сказал(?:а|и)?|спросил(?:а|и)?|ответил(?:а|и)?|прошептал(?:а|и)?|произн[её]с(?:ла|ли)?)/gi) || []).length;
  const dialogueLines = (clean.match(/(?:^|[:\n])\s*[-—]\s+/gm) || []).length;
  return Math.min(100, Math.round((quotes * 8) + (dialogueMarkers * 14) + (dialogueLines * 8)));
}

function storyDnaLengthBucket(text = "") {
  const chars = String(text || "").length;
  if (chars < 240) return "short signal";
  if (chars <= 700) return "medium signal";
  return "long signal";
}

function storyDnaEmotionCurve(text = "", emotion = "") {
  const lower = String(text || "").toLowerCase();
  const curve = ["curiosity"];
  if (/secret|hidden|truth|тайн|правд|скрыл/i.test(lower)) curve.push("tension");
  if (/betray|inherit|conflict|argue|измен|наслед|ссор|конфликт/i.test(lower)) curve.push("conflict");
  if (/sudden|unexpected|turned out|вдруг|оказал|не ожид/i.test(lower)) curve.push("surprise");
  curve.push(emotion || detectResearchEmotion(text, ""));
  if (/forgive|hope|returned|прост|надеж|вернул/i.test(lower)) curve.push("release");
  return [...new Set(curve)].slice(0, 6);
}

function storyDnaOpeningStyle(text = "") {
  return matchStoryDnaPattern(text, [
    ["direct emotional confession", /i never|i thought|she thought|he thought|думал|думала|никогда/i],
    ["object-trigger opening", /letter|envelope|photo|key|ring|письм|конверт|фото|ключ|кольц/i],
    ["family argument opening", /argument|fight|dinner|kitchen|ссор|кухн|ужин|разговор/i],
    ["question opening", /\?/],
    ["memory opening", /years ago|old|childhood|много лет|стар|детств/i]
  ], "emotional situation opening");
}

function storyDnaReadingDifficulty(sentences = []) {
  const avgWords = sentences.length
    ? sentences.reduce((sum, sentence) => sum + sentence.split(/\s+/).filter(Boolean).length, 0) / sentences.length
    : 0;
  if (avgWords <= 12) return "easy";
  if (avgWords <= 20) return "medium";
  return "dense";
}

function analyzeStoryStructure(story = {}) {
  const text = storyDnaText(story);
  const sentences = storyDnaSentences(text);
  const opening = sentences[0] || story.title || "";
  const emotion = story.emotion || story.emotional_angle || detectResearchEmotion(text, story.category || "");
  const conflict = storyDnaConflictType(text);
  const twist = storyDnaTwistType(text);
  const ending = storyDnaEndingType(text);
  const wordCounts = sentences.map((sentence) => sentence.split(/\s+/).filter(Boolean).length);
  const avgSentenceLength = wordCounts.length ? Math.round(wordCounts.reduce((sum, count) => sum + count, 0) / wordCounts.length) : 0;
  const dialogueDensity = storyDnaDialogueDensity(text);
  return {
    opening_style: storyDnaOpeningStyle(text),
    hook: hookPattern(opening || text),
    conflict,
    emotional_peaks: storyDnaEmotionCurve(text, emotion).slice(1, 5),
    plot_twists: [twist],
    ending,
    moral: ending.includes("moral") ? "lesson learned after family conflict" : `${ending} after ${conflict}`,
    story_rhythm: detectStoryStructure(text, story.category || ""),
    dialogue_percentage: dialogueDensity,
    average_sentence_length: avgSentenceLength,
    reading_difficulty: storyDnaReadingDifficulty(sentences),
    emotion_progression: storyDnaEmotionCurve(text, emotion)
  };
}

function storyDnaFromResearchStory(story = {}) {
  const text = storyDnaText(story);
  const sourceReference = story.url || story.source_url || story.id || story.title;
  if (!sourceReference) return null;
  const structure = analyzeStoryStructure(story);
  const emotion = story.emotion || story.emotional_angle || detectResearchEmotion(text, story.category || "");
  return {
    id: `dna_${crypto.createHash("sha1").update(String(sourceReference)).digest("hex").slice(0, 24)}`,
    source_type: storyDnaSourceType(story),
    source_reference: sourceReference,
    emotion,
    main_theme: normalizeResearchCategory(story.category || detectTopic(text)),
    secondary_theme: storyDnaConflictType(text),
    hook_type: structure.hook,
    conflict_type: structure.conflict,
    twist_type: structure.plot_twists[0],
    ending_type: structure.ending,
    characters: storyDnaCharacters(text),
    age_group: storyDnaAgeGroup(text),
    family_structure: storyDnaFamilyStructure(text),
    dialogue_density: structure.dialogue_percentage,
    story_length: storyDnaLengthBucket(text),
    emotion_curve: structure.emotion_progression,
    viral_score: Number(story.viral_score || 0),
    engagement_score: Math.round((Number(story.viral_score || 0) + Number(story.similarity_score || 0)) / 2),
    comments_score: Math.round(Number(story.emotional_intensity || 0) * 0.7),
    shares_score: Math.round(Number(story.surprise_factor || 0) * 0.8),
    originality_score: 100,
    structure_analysis: structure,
    created_at: story.created_at || new Date().toISOString()
  };
}

function storyDnaPostLengthBucket(chars = 0) {
  const value = Number(chars || 0);
  if (value < 600) return "short";
  if (value <= 1200) return "medium";
  return "long";
}

function storyDnaFromFacebookPost(post = {}, maxScore = 0) {
  const text = String(post.message || "");
  const postId = post.facebook_post_id || post.id;
  if (!postId || !text.trim()) return null;
  const score = Number(post.total_score || 0);
  const sourceReference = `facebook:${postId}`;
  const theme = post.detected_topic || detectTopic(text);
  const emotion = post.detected_emotion || detectEmotion(text);
  const structure = analyzeStoryStructure({
    title: storyHook(text),
    summary: shortText(text, 900),
    emotion,
    category: theme,
    keywords: [theme, emotion]
  });
  return {
    id: `dna_${crypto.createHash("sha1").update(sourceReference).digest("hex").slice(0, 24)}`,
    source_type: "facebook",
    source_reference: sourceReference,
    emotion,
    main_theme: theme,
    secondary_theme: storyDnaConflictType(text),
    hook_type: hookPattern(text),
    conflict_type: structure.conflict,
    twist_type: structure.plot_twists[0],
    ending_type: structure.ending,
    characters: storyDnaCharacters(text),
    age_group: storyDnaAgeGroup(text),
    family_structure: storyDnaFamilyStructure(text),
    dialogue_density: storyDnaDialogueDensity(text),
    story_length: storyDnaPostLengthBucket(post.text_length || text.length),
    emotion_curve: storyDnaEmotionCurve(text, emotion),
    viral_score: maxScore ? Math.round((score / maxScore) * 100) : Math.min(100, score),
    engagement_score: score,
    comments_score: Number(post.comments_count || 0) * 3,
    shares_score: Number(post.shares_count || 0) * 5,
    originality_score: 100,
    structure_analysis: {
      ...structure,
      source_metrics: {
        likes_count: Number(post.likes_count || 0),
        comments_count: Number(post.comments_count || 0),
        shares_count: Number(post.shares_count || 0),
        reach_count: Number(post.reach_count || 0),
        link_clicks_count: Number(post.link_clicks_count || 0),
        total_score: score,
        text_characters: Number(post.text_length || text.length),
        text_words: textWordCount(text),
        paragraphs_count: Number(post.paragraphs_count || textParagraphCount(text))
      }
    },
    created_at: post.published_at || post.created_at || new Date().toISOString()
  };
}

function storyDnaFromGeneratedStory(story = {}) {
  const text = [story.title, story.hook, story.full_story, story.moral].filter(Boolean).join(" ");
  const storyId = story.id;
  if (!storyId || !text.trim()) return null;
  const sourceReference = `generated:${storyId}`;
  const emotion = story.emotion || detectResearchEmotion(text, story.category || "");
  const theme = story.category || normalizeResearchCategory(detectTopic(text));
  const structure = analyzeStoryStructure({
    title: story.title,
    summary: shortText([story.hook, story.full_story, story.moral].filter(Boolean).join(" "), 1000),
    emotion,
    category: theme,
    keywords: [theme, emotion]
  });
  const score = Number(story.viral_prediction_score || 0);
  return {
    id: `dna_${crypto.createHash("sha1").update(sourceReference).digest("hex").slice(0, 24)}`,
    source_type: "generated",
    source_reference: sourceReference,
    emotion,
    main_theme: theme,
    secondary_theme: storyDnaConflictType(text),
    hook_type: hookPattern(story.hook || story.title || text),
    conflict_type: structure.conflict,
    twist_type: structure.plot_twists[0],
    ending_type: structure.ending,
    characters: storyDnaCharacters(text),
    age_group: storyDnaAgeGroup(text),
    family_structure: storyDnaFamilyStructure(text),
    dialogue_density: storyDnaDialogueDensity(text),
    story_length: story.length || storyDnaPostLengthBucket(text.length),
    emotion_curve: storyDnaEmotionCurve(text, emotion),
    viral_score: score,
    engagement_score: score,
    comments_score: 0,
    shares_score: 0,
    originality_score: 100,
    structure_analysis: {
      ...structure,
      generated_status: story.status || "needs_approval",
      own_content: true
    },
    created_at: story.created_at || new Date().toISOString()
  };
}

function clampStyleScore(value) {
  return Math.max(0, Math.min(100, Math.round(Number(value || 0))));
}

function styleBrainParagraphs(text = "") {
  return String(text || "").split(/\n{2,}|\r?\n/).map((item) => item.trim()).filter(Boolean);
}

function styleBrainAverageSentenceWords(sentences = []) {
  if (!sentences.length) return 0;
  return sentences.reduce((sum, sentence) => sum + sentence.split(/\s+/).filter(Boolean).length, 0) / sentences.length;
}

function styleBrainSentenceRhythm(avgWords = 0) {
  if (avgWords <= 9) return "short punchy rhythm";
  if (avgWords <= 16) return "mixed human rhythm";
  if (avgWords <= 23) return "steady readable rhythm";
  return "long dense rhythm";
}

function styleBrainParagraphRhythm(paragraphs = []) {
  const averageChars = paragraphs.length
    ? paragraphs.reduce((sum, paragraph) => sum + paragraph.length, 0) / paragraphs.length
    : 0;
  if (paragraphs.length >= 6 && averageChars <= 260) return "short mobile paragraphs";
  if (paragraphs.length >= 3 && averageChars <= 420) return "balanced story paragraphs";
  if (averageChars > 520) return "dense paragraphs";
  return "single-block or underdeveloped rhythm";
}

function styleBrainConflictSpeed(text = "") {
  const lower = String(text || "").toLowerCase();
  const index = lower.search(/secret|truth|betray|inherit|argument|fight|silent|found|letter|phone|money|mother|son|daughter|правд|тайн|измен|предател|наслед|ссор|документ|письм|телефон|деньг|мать|сын|дочь/i);
  if (index < 0) return 25;
  const ratio = index / Math.max(1, lower.length);
  if (ratio <= 0.08) return 92;
  if (ratio <= 0.18) return 78;
  if (ratio <= 0.32) return 58;
  return 38;
}

function styleBrainHookStrength(text = "") {
  const hook = storyHook(text);
  const length = hook.length;
  const concreteObject = /letter|envelope|photo|key|ring|receipt|phone|will|transfer|письм|конверт|фото|ключ|кольц|квитанц|телефон|завещ|документ|календар|подпис|сообщен/i.test(hook);
  const hiddenTruth = /secret|truth|found|silent|suddenly|never|правд|тайн|наш[её]л|нашла|молч|вдруг|почему|кто такая|чей|не могла/i.test(hook);
  const family = /mother|father|son|daughter|husband|wife|family|мать|отец|сын|дочь|муж|жена|семь|свекров|брат|сестр/i.test(hook);
  const question = /\?/.test(hook);
  const directDialogue = /^\s*[-—]|["“«]/.test(hook);
  const immediateConflict = /don't|do not|why|whose|not true|не выключай|почему|чей|не могла|правда|подпись|имя|другая семья/i.test(hook);
  const goodLength = length >= 45 && length <= 240;
  return clampStyleScore(18 + (concreteObject ? 22 : 0) + (hiddenTruth ? 22 : 0) + (family ? 14 : 0) + (question ? 8 : 0) + (directDialogue ? 18 : 0) + (immediateConflict ? 14 : 0) + (goodLength ? 8 : 0));
}

function styleBrainTwistStrength(text = "") {
  return scoreFromMatches(text, ["secret", "truth", "found", "letter", "envelope", "turned out", "actually", "will", "confession", "неожиданно", "оказалось", "правда", "тайна", "письмо", "документ", "признался", "выяснилось"], 28, 7);
}

function styleBrainEndingStrength(text = "") {
  const paragraphs = styleBrainParagraphs(text);
  const ending = paragraphs[paragraphs.length - 1] || String(text || "").slice(-420);
  return clampStyleScore(
    scoreFromMatches(ending, ["forgive", "hope", "understood", "truth", "stayed", "returned", "простил", "надежда", "поняла", "вернулся", "честность", "правду", "вместе", "помнить", "помощь"], 34, 7)
    - (/moral|lesson|вывод|урок/i.test(ending) ? 6 : 0)
  );
}

function styleBrainHumanRealismScore(text = "") {
  const lower = String(text || "").toLowerCase();
  const everydayHits = (lower.match(/kitchen|table|tea|kettle|apartment|bus|coat|receipt|phone|window|rain|hospital|кухн|стол|чай|чайник|квартир|автобус|пальто|чек|телефон|окно|дожд|больниц/gi) || []).length;
  const dialogue = storyDnaDialogueDensity(text);
  const specificObjects = (lower.match(/letter|envelope|photo|key|ring|receipt|phone|will|письм|конверт|фото|ключ|кольц|чек|телефон|завещ/gi) || []).length;
  const genericPenalty = (lower.match(/destiny|heart|soul|moral|lesson|судьба|сердце|душа|урок|вывод/gi) || []).length * 4;
  return clampStyleScore(32 + Math.min(28, everydayHits * 4) + Math.min(20, specificObjects * 5) + Math.min(20, dialogue * 0.35) - genericPenalty);
}

function styleBrainBoringRisk(text = "", profile = {}) {
  const sentences = storyDnaSentences(text);
  const avgWords = styleBrainAverageSentenceWords(sentences);
  const paragraphs = styleBrainParagraphs(text);
  const firstConflict = profile.conflict_speed || styleBrainConflictSpeed(text);
  const lowDialoguePenalty = (profile.dialogue_density || 0) < 16 ? 18 : 0;
  const densePenalty = avgWords > 22 ? 18 : avgWords > 17 ? 8 : 0;
  const blockPenalty = paragraphs.length <= 2 ? 20 : 0;
  const weakHookPenalty = (profile.hook_strength || 0) < 55 ? 18 : 0;
  const slowConflictPenalty = firstConflict < 50 ? 14 : 0;
  return clampStyleScore(12 + lowDialoguePenalty + densePenalty + blockPenalty + weakHookPenalty + slowConflictPenalty);
}

function styleBrainFacebookReadability(text = "") {
  const sentences = storyDnaSentences(text);
  const paragraphs = styleBrainParagraphs(text);
  const avgWords = styleBrainAverageSentenceWords(sentences);
  const firstParagraph = paragraphs[0] || storyHook(text);
  return clampStyleScore(
    42
    + (paragraphs.length >= 5 ? 18 : paragraphs.length >= 3 ? 10 : 0)
    + (avgWords >= 7 && avgWords <= 17 ? 16 : avgWords < 23 ? 7 : -8)
    + (firstParagraph.length >= 70 && firstParagraph.length <= 260 ? 14 : 0)
    + (storyDnaDialogueDensity(text) >= 20 ? 10 : 0)
  );
}

function styleBrainProfileFromText({ source_type, source_reference, text, score_hint = 0, created_at } = {}) {
  const clean = String(text || "").replace(/\r\n/g, "\n").trim();
  if (!source_reference || !clean) return null;
  const sentences = storyDnaSentences(clean);
  const paragraphs = styleBrainParagraphs(clean);
  const emotion = detectResearchEmotion(clean, "");
  const dialogueDensity = storyDnaDialogueDensity(clean);
  const hookStrength = styleBrainHookStrength(clean);
  const conflictSpeed = styleBrainConflictSpeed(clean);
  const twistStrength = styleBrainTwistStrength(clean);
  const endingStrength = styleBrainEndingStrength(clean);
  const humanRealism = styleBrainHumanRealismScore(clean);
  const partialProfile = { hook_strength: hookStrength, dialogue_density: dialogueDensity, conflict_speed: conflictSpeed };
  const boringRisk = styleBrainBoringRisk(clean, partialProfile);
  const readability = styleBrainFacebookReadability(clean);
  const scoreBoost = Math.min(8, Math.round(Number(score_hint || 0) / 20));
  return {
    id: `style_${crypto.createHash("sha1").update(String(source_reference)).digest("hex").slice(0, 24)}`,
    source_type,
    source_reference,
    hook_strength: clampStyleScore(hookStrength + scoreBoost),
    opening_style: storyDnaOpeningStyle(clean),
    dialogue_density: dialogueDensity,
    sentence_rhythm: styleBrainSentenceRhythm(styleBrainAverageSentenceWords(sentences)),
    paragraph_rhythm: styleBrainParagraphRhythm(paragraphs),
    emotional_intensity: scoreFromMatches(clean, ["secret", "betrayal", "truth", "tears", "silent", "shame", "hope", "family", "тайна", "правда", "слез", "молч", "стыд", "страх", "боль", "обман", "надежда", "семья", "помощь", "плакала"], 34, 6),
    emotion_curve: storyDnaEmotionCurve(clean, emotion),
    conflict_speed: conflictSpeed,
    twist_strength: twistStrength,
    ending_strength: endingStrength,
    human_realism_score: humanRealism,
    boring_risk: boringRisk,
    facebook_readability_score: readability,
    created_at: created_at || new Date().toISOString()
  };
}

function styleBrainProfileFromFacebookPost(post = {}) {
  const postId = post.facebook_post_id || post.id;
  if (!postId || !post.message) return null;
  return styleBrainProfileFromText({
    source_type: "facebook",
    source_reference: `facebook:${postId}`,
    text: post.message,
    score_hint: post.total_score || 0,
    created_at: post.published_at || post.created_at
  });
}

function styleBrainProfileFromGeneratedStory(story = {}) {
  const storyId = story.id;
  const text = [story.title, story.hook, story.full_story, story.moral].filter(Boolean).join("\n\n");
  if (!storyId || !text.trim()) return null;
  return styleBrainProfileFromText({
    source_type: "generated",
    source_reference: `generated:${storyId}`,
    text,
    score_hint: story.viral_prediction_score || 0,
    created_at: story.created_at
  });
}

function styleBrainProfileFromResearchStory(story = {}) {
  const sourceReference = story.url || story.source_url || story.id || story.title;
  const text = [story.title, story.summary, story.emotion, story.category, ...(Array.isArray(story.keywords) ? story.keywords : [])].filter(Boolean).join("\n\n");
  if (!sourceReference || !text.trim()) return null;
  return styleBrainProfileFromText({
    source_type: "research",
    source_reference: `research:${sourceReference}`,
    text,
    score_hint: (Number(story.viral_score || 0) + Number(story.similarity_score || 0)) / 2,
    created_at: story.created_at
  });
}

function styleBrainProfileFromApprovedPackage(pkg = {}) {
  if (!pkg?.id || pkg.status !== "approved") return null;
  const draft = readGeneratedStories().find((story) => story.id === pkg.draft_id) || {};
  const text = [draft.title, draft.hook, draft.full_story, draft.moral].filter(Boolean).join("\n\n");
  if (!text.trim()) return null;
  return styleBrainProfileFromText({
    source_type: "approved_package",
    source_reference: `package:${pkg.id}`,
    text,
    score_hint: Number(draft.viral_prediction_score || 70),
    created_at: pkg.approved_at || pkg.created_at
  });
}

function mergeStyleBrainProfiles(existing = [], incoming = []) {
  const byReference = new Map();
  for (const item of existing) {
    if (item?.source_reference) byReference.set(item.source_reference, item);
  }
  for (const item of incoming) {
    if (!item?.source_reference) continue;
    byReference.set(item.source_reference, {
      ...(byReference.get(item.source_reference) || {}),
      ...item,
      created_at: byReference.get(item.source_reference)?.created_at || item.created_at || new Date().toISOString()
    });
  }
  return [...byReference.values()]
    .sort((a, b) => Number(b.human_realism_score || 0) + Number(b.hook_strength || 0) - Number(b.boring_risk || 0)
      - (Number(a.human_realism_score || 0) + Number(a.hook_strength || 0) - Number(a.boring_risk || 0)));
}

function buildStyleBrainSourceProfiles() {
  return [
    ...readFacebookPosts().map(styleBrainProfileFromFacebookPost),
    ...readGeneratedStories().map(styleBrainProfileFromGeneratedStory),
    ...readResearchStories().map(styleBrainProfileFromResearchStory),
    ...readPublishingPackages().map(styleBrainProfileFromApprovedPackage)
  ].filter(Boolean);
}

function averageStyleScore(items = [], key) {
  return items.length ? Math.round(items.reduce((sum, item) => sum + Number(item[key] || 0), 0) / items.length) : 0;
}

function styleBrainMode(items = [], key, fallback = "balanced story paragraphs") {
  return countBy(items, (item) => item[key] || "unknown")[0]?.name || fallback;
}

function buildStyleBrainStatistics(profiles = readStyleBrainProfiles()) {
  const safeProfiles = Array.isArray(profiles) ? profiles : [];
  return {
    module: "Style Brain v1",
    profiles_count: safeProfiles.length,
    hook_strength: averageStyleScore(safeProfiles, "hook_strength"),
    emotional_intensity: averageStyleScore(safeProfiles, "emotional_intensity"),
    dialogue_density: averageStyleScore(safeProfiles, "dialogue_density"),
    boring_risk: averageStyleScore(safeProfiles, "boring_risk"),
    human_realism_score: averageStyleScore(safeProfiles, "human_realism_score"),
    facebook_readability_score: averageStyleScore(safeProfiles, "facebook_readability_score"),
    top_opening_styles: countBy(safeProfiles, (item) => item.opening_style || "unknown").slice(0, 8),
    top_sentence_rhythms: countBy(safeProfiles, (item) => item.sentence_rhythm || "unknown").slice(0, 8),
    top_paragraph_rhythms: countBy(safeProfiles, (item) => item.paragraph_rhythm || "unknown").slice(0, 8),
    strongest_profiles: safeProfiles
      .filter((item) => Number(item.hook_strength || 0) >= 60)
      .slice(0, 10)
      .map((item) => ({
        source_type: item.source_type,
        hook_strength: item.hook_strength,
        human_realism_score: item.human_realism_score,
        boring_risk: item.boring_risk,
        opening_style: item.opening_style
      })),
    updated_at: new Date().toISOString()
  };
}

function buildStyleBrainRecommendations(profiles = readStyleBrainProfiles()) {
  const stats = buildStyleBrainStatistics(profiles);
  const idealOpeningStyle = stats.top_opening_styles[0]?.name || "object-trigger opening";
  const idealParagraphRhythm = stats.top_paragraph_rhythms[0]?.name || "short mobile paragraphs";
  const idealDialogue = stats.dialogue_density < 22 ? "add 2-4 short dialogue lines" : "keep natural short dialogue";
  return {
    ok: true,
    module: "Style Brain v1 Recommendations",
    profiles_count: stats.profiles_count,
    ideal_opening_style: idealOpeningStyle,
    ideal_hook_type: idealOpeningStyle.includes("object") ? "hidden object + family silence in the first 2 lines" : "family conflict + emotional question",
    ideal_emotional_intensity: stats.emotional_intensity < 55 ? "55-72 with a clear escalation before the reveal" : "keep current intensity but add one quiet release moment",
    ideal_dialogue_density: idealDialogue,
    paragraph_rhythm: idealParagraphRhythm,
    what_makes_current_drafts_boring: [
      "conflict starts too late",
      "too many generic moral lines",
      "not enough concrete household details",
      "dialogue sounds explanatory instead of lived-in",
      "paragraphs become too dense for Facebook/mobile reading"
    ],
    how_to_make_stories_more_human: [
      "open with a specific object, room, smell, sound or gesture",
      "put the conflict in the first 3 lines",
      "add small imperfect details: cold tea, old slippers, unpaid receipt, shaking hands",
      "use short dialogue where people avoid saying the whole truth",
      "let the moral appear through action, not a final lecture"
    ],
    words_structures_to_avoid: [
      "It was destiny",
      "everything changed forever",
      "from that moment on",
      "lesson learned",
      "her heart was full of emotions",
      "generic long explanations before the conflict"
    ],
    target_scores: {
      hook_strength: Math.max(72, stats.hook_strength),
      human_realism_score: Math.max(76, stats.human_realism_score),
      boring_risk_max: Math.min(35, stats.boring_risk || 35),
      facebook_readability_score: Math.max(75, stats.facebook_readability_score),
      dialogue_density: Math.max(24, stats.dialogue_density)
    },
    statistics: stats,
    safety: {
      stores_full_text: false,
      publishes: false,
      copies_competitors: false
    }
  };
}

async function refreshStyleBrainV1() {
  const incoming = buildStyleBrainSourceProfiles();
  const merged = mergeStyleBrainProfiles(readStyleBrainProfiles(), incoming);
  await writeStyleBrainProfiles(merged);
  const recommendations = buildStyleBrainRecommendations(merged);
  const brain = readProjectBrain();
  const currentResearch = brain.internet_research && typeof brain.internet_research === "object" ? brain.internet_research : {};
  brain.internet_research = {
    ...currentResearch,
    style_brain_v1: {
      statistics: recommendations.statistics,
      recommendations,
      updated_at: new Date().toISOString(),
      safety: recommendations.safety
    }
  };
  brain.recommendations = [
    `Style Brain: use ${recommendations.ideal_opening_style}, ${recommendations.ideal_hook_type}, ${recommendations.ideal_dialogue_density}.`,
    ...(brain.recommendations || []).slice(0, 9)
  ];
  brain.updated_at = new Date().toISOString();
  await writeProjectBrain(brain);
  return {
    ok: true,
    module: "Style Brain v1",
    analyzed: incoming.length,
    profiles_count: merged.length,
    statistics: recommendations.statistics,
    recommendations,
    safety: recommendations.safety
  };
}

async function styleBrainGuidanceForGenerator() {
  if (!readStyleBrainProfiles().length && buildStyleBrainSourceProfiles().length) {
    await refreshStyleBrainV1();
  }
  const recommendations = buildStyleBrainRecommendations(readStyleBrainProfiles());
  return {
    opening_style: recommendations.ideal_opening_style,
    hook_type: recommendations.ideal_hook_type,
    emotional_intensity: recommendations.ideal_emotional_intensity,
    dialogue_density: recommendations.ideal_dialogue_density,
    paragraph_rhythm: recommendations.paragraph_rhythm,
    make_human: recommendations.how_to_make_stories_more_human,
    avoid: recommendations.words_structures_to_avoid,
    target_scores: recommendations.target_scores
  };
}

async function learnStyleBrainFromGeneratedStory(story = {}) {
  const profile = styleBrainProfileFromGeneratedStory(story);
  if (!profile) return null;
  const merged = mergeStyleBrainProfiles(readStyleBrainProfiles(), [profile]);
  await writeStyleBrainProfiles(merged);
  return buildStyleBrainRecommendations(merged);
}

const emotionEnginePositions = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100];
const emotionEngineAllowedEmotions = [
  "curiosity",
  "comfort",
  "tension",
  "anger",
  "betrayal",
  "shock",
  "sadness",
  "hopelessness",
  "hope",
  "love",
  "justice",
  "relief"
];

const emotionEngineIntensity = {
  curiosity: 24,
  comfort: 18,
  tension: 58,
  anger: 74,
  betrayal: 82,
  shock: 92,
  sadness: 66,
  hopelessness: 78,
  hope: 42,
  love: 34,
  justice: 64,
  relief: 26
};

function normalizeEmotionEngineEmotion(value = "", fallback = "curiosity") {
  const text = String(value || "").toLowerCase();
  if (emotionEngineAllowedEmotions.includes(text)) return text;
  if (/comfort|warm|family warmth|уют|тепл/i.test(text)) return "comfort";
  if (/tension|conflict|anxiety|тревог|напряж/i.test(text)) return "tension";
  if (/anger|rage|зл/i.test(text)) return "anger";
  if (/betray|измен|предател/i.test(text)) return "betrayal";
  if (/shock|surprise|удив|шок|неожид/i.test(text)) return "shock";
  if (/sad|grief|груст|печал/i.test(text)) return "sadness";
  if (/hopeless|despair|безнадеж/i.test(text)) return "hopelessness";
  if (/hope|надеж/i.test(text)) return "hope";
  if (/love|люб/i.test(text)) return "love";
  if (/justice|справедлив|суд/i.test(text)) return "justice";
  if (/relief|release|облегч|прост/i.test(text)) return "relief";
  return fallback;
}

function emotionEngineTextFromGeneratedStory(story = {}) {
  return [story.title, story.hook, story.full_story, story.moral].filter(Boolean).join("\n\n").trim();
}

function emotionEngineSegments(text = "") {
  const clean = String(text || "").replace(/\r\n/g, "\n").trim();
  const sentences = storyDnaSentences(clean);
  const units = sentences.length >= 6 ? sentences : styleBrainParagraphs(clean);
  if (!units.length) return emotionEnginePositions.map(() => clean);
  return emotionEnginePositions.map((position) => {
    const startRatio = Math.max(0, (position - 8) / 100);
    const endRatio = Math.min(1, (position + 12) / 100);
    const start = Math.min(units.length - 1, Math.floor(startRatio * units.length));
    const end = Math.max(start + 1, Math.ceil(endRatio * units.length));
    return units.slice(start, end).join(" ");
  });
}

function emotionEngineSegmentScores(segment = "", position = 0) {
  const lower = String(segment || "").toLowerCase();
  const score = {
    curiosity: position <= 20 ? 24 : 2,
    comfort: position <= 20 ? 12 : 4,
    tension: position >= 20 && position <= 60 ? 18 : 6,
    anger: 0,
    betrayal: 0,
    shock: position >= 50 && position <= 80 ? 14 : 2,
    sadness: position >= 50 && position <= 90 ? 10 : 2,
    hopelessness: position >= 50 && position <= 80 ? 6 : 0,
    hope: position >= 70 ? 12 : 2,
    love: position >= 80 ? 8 : 4,
    justice: position >= 80 ? 8 : 1,
    relief: position >= 90 ? 16 : 0
  };
  const add = (emotion, amount, regex) => {
    const hits = (lower.match(regex) || []).length;
    score[emotion] += hits * amount;
  };
  add("curiosity", 12, /who|why|what|noticed|found|saw|asked|mystery|secret|old|кто|почему|что|нашла|увидела|тайн/g);
  add("comfort", 12, /home|kitchen|tea|table|warm|family dinner|mother|family|дом|кухн|чай|стол|тепл|сем/g);
  add("tension", 13, /silent|quiet|stopped talking|shaking|conflict|argument|fight|heavy|no one answered|молч|тихо|ссора|конфликт|дрож/g);
  add("anger", 14, /anger|angry|cruel|shouted|blame|humiliated|rage|зл|крик|обвин|униж/g);
  add("betrayal", 18, /betray|cheat|affair|lied|double life|hotel|secret|измен|предател|обман|тайн/g);
  add("shock", 18, /suddenly|truth|not true|turned out|confession|revealed|impossible|вдруг|правд|оказал|призн/g);
  add("sadness", 13, /hurt|tears|goodbye|alone|sad|heart|cry|lost|боль|слез|прощ|одинок|груст/g);
  add("hopelessness", 16, /impossible|nothing left|no answer|too late|ruined|hopeless|невозмож|поздно|безнадеж|разруш/g);
  add("hope", 14, /hope|morning|softer|stayed|answer|heal|chance|надеж|утро|мягче|остал|исцел|шанс/g);
  add("love", 13, /love|together|held|mother|son|daughter|wife|husband|люб|вместе|мать|сын|дочь|жена|муж/g);
  add("justice", 15, /justice|court|truth won|fair|will|inheritance|справедлив|суд|завещ|наслед/g);
  add("relief", 16, /relief|forgave|forgive|released|peace|calm|облегч|прост|мир|спокой/g);
  if (position >= 90) {
    score.hope += 16;
    score.relief += 22;
    score.love += 8;
    score.shock = Math.round(score.shock * 0.45);
    score.betrayal = Math.round(score.betrayal * 0.55);
    score.tension = Math.round(score.tension * 0.55);
  }
  return score;
}

function emotionEngineDetectEmotion(segment = "", fallback = "curiosity", position = 0) {
  const scores = emotionEngineSegmentScores(segment, position);
  const winner = Object.entries(scores).sort((a, b) => b[1] - a[1])[0];
  if (!winner || winner[1] <= 0) return normalizeEmotionEngineEmotion(fallback, "curiosity");
  return normalizeEmotionEngineEmotion(winner[0], fallback);
}

function emotionEngineTimelineFromText({ draft_id = "", story_dna_id = "", source_type = "generated", source_reference = "", text = "", base_emotion = "", created_at } = {}) {
  if (!source_reference || !String(text || "").trim()) return null;
  const segments = emotionEngineSegments(text);
  const fallbackEmotion = normalizeEmotionEngineEmotion(base_emotion || detectEmotion(text), "curiosity");
  const emotions = emotionEnginePositions.map((position, index) => emotionEngineDetectEmotion(segments[index] || text, fallbackEmotion, position));
  const peakIndex = emotions.reduce((bestIndex, emotion, index) => {
    const current = emotionEngineIntensity[emotion] || 0;
    const best = emotionEngineIntensity[emotions[bestIndex]] || 0;
    return current > best ? index : bestIndex;
  }, 0);
  const peakPosition = emotionEnginePositions[peakIndex] || 70;
  const transitions = emotions.slice(1).reduce((sum, emotion, index) => sum + (emotion !== emotions[index] ? 1 : 0), 0);
  const endingEmotion = emotions[emotions.length - 1] || "relief";
  const positiveEnding = ["hope", "love", "justice", "relief", "comfort"].includes(endingEmotion);
  const heavyPeak = ["shock", "betrayal", "anger", "sadness", "hopelessness", "tension"].includes(emotions[peakIndex]);
  const slowBuildScore = clampStyleScore(100 - Math.abs(peakPosition - 70) * 2 - Math.max(0, transitions - 6) * 5 + (emotions[0] === "curiosity" ? 8 : 0));
  const fastBuildScore = clampStyleScore((peakPosition <= 40 ? 72 : 30) + (emotions[0] === "tension" ? 12 : 0) + Math.min(16, transitions * 2));
  const endingSatisfaction = clampStyleScore((positiveEnding ? 68 : 28) + (endingEmotion === "relief" ? 18 : 0) + (endingEmotion === "justice" ? 12 : 0) + (heavyPeak ? 8 : 0) - (endingEmotion === "hopelessness" ? 36 : 0));
  const readerRecovery = clampStyleScore((positiveEnding ? 62 : 25) + (heavyPeak ? 18 : 0) - (emotions[emotions.length - 2] === endingEmotion ? 0 : 4));
  const timeline = {
    id: `emotion_${crypto.createHash("sha1").update(String(source_reference)).digest("hex").slice(0, 24)}`,
    draft_id,
    story_dna_id,
    source_type,
    source_reference,
    peak_emotion: emotions[peakIndex] || fallbackEmotion,
    peak_position: peakPosition,
    emotion_volatility: clampStyleScore(Math.round((transitions / Math.max(1, emotions.length - 1)) * 100)),
    slow_build_score: slowBuildScore,
    fast_build_score: fastBuildScore,
    ending_satisfaction: endingSatisfaction,
    reader_recovery: readerRecovery,
    created_at: created_at || new Date().toISOString()
  };
  emotionEnginePositions.forEach((position, index) => {
    timeline[`emotion_${position}`] = emotions[index] || fallbackEmotion;
  });
  return timeline;
}

function emotionEngineTimelineFromGeneratedStory(story = {}) {
  const text = emotionEngineTextFromGeneratedStory(story);
  if (!story.id || !text) return null;
  return emotionEngineTimelineFromText({
    draft_id: story.id,
    source_type: "generated",
    source_reference: `generated:${story.id}`,
    text,
    base_emotion: story.emotion,
    created_at: story.created_at
  });
}

function emotionEngineDnaCurve(dna = {}) {
  const curve = Array.isArray(dna.emotion_curve) ? dna.emotion_curve : [];
  const structure = dna.structure_analysis && typeof dna.structure_analysis === "object" ? dna.structure_analysis : {};
  const progression = Array.isArray(structure.emotion_progression) ? structure.emotion_progression : [];
  const source = [...curve, ...progression].map((item) => normalizeEmotionEngineEmotion(item, "")).filter(Boolean);
  const fallback = normalizeEmotionEngineEmotion(dna.emotion || structure.peak_emotion || "", "tension");
  const base = source.length ? source : ["curiosity", "tension", fallback, "shock", normalizeEmotionEngineEmotion(dna.ending_type || "", "relief")];
  return emotionEnginePositions.map((position, index) => {
    const ratio = index / Math.max(1, emotionEnginePositions.length - 1);
    const sourceIndex = Math.min(base.length - 1, Math.floor(ratio * base.length));
    if (position <= 10 && !["curiosity", "comfort"].includes(base[sourceIndex])) return "curiosity";
    if (position >= 90) return normalizeEmotionEngineEmotion(dna.ending_type || base[sourceIndex], base[sourceIndex] || "relief");
    return base[sourceIndex] || fallback;
  });
}

function emotionEngineTimelineFromStoryDna(dna = {}) {
  const reference = dna.source_reference || dna.id;
  if (!reference) return null;
  const emotions = emotionEngineDnaCurve(dna);
  const pseudoText = [
    dna.hook_type,
    dna.conflict_type,
    dna.twist_type,
    dna.ending_type,
    dna.emotion,
    dna.main_theme
  ].filter(Boolean).join(" ");
  const timeline = emotionEngineTimelineFromText({
    story_dna_id: dna.id || "",
    source_type: `story_dna:${dna.source_type || "unknown"}`,
    source_reference: `story_dna:${reference}`,
    text: pseudoText || emotions.join(" "),
    base_emotion: dna.emotion,
    created_at: dna.created_at
  });
  if (!timeline) return null;
  emotionEnginePositions.forEach((position, index) => {
    timeline[`emotion_${position}`] = emotions[index] || timeline[`emotion_${position}`];
  });
  const peakIndex = emotions.reduce((bestIndex, emotion, index) => {
    const current = emotionEngineIntensity[emotion] || 0;
    const best = emotionEngineIntensity[emotions[bestIndex]] || 0;
    return current > best ? index : bestIndex;
  }, 0);
  timeline.peak_emotion = emotions[peakIndex] || timeline.peak_emotion;
  timeline.peak_position = emotionEnginePositions[peakIndex] || timeline.peak_position;
  return timeline;
}

function mergeEmotionTimelines(existing = [], incoming = []) {
  const byReference = new Map();
  for (const item of existing) {
    if (item?.source_reference) byReference.set(item.source_reference, item);
  }
  for (const item of incoming) {
    if (!item?.source_reference) continue;
    byReference.set(item.source_reference, {
      ...(byReference.get(item.source_reference) || {}),
      ...item,
      created_at: byReference.get(item.source_reference)?.created_at || item.created_at || new Date().toISOString()
    });
  }
  return [...byReference.values()]
    .sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
}

async function learnEmotionTimelineFromGeneratedStory(story = {}) {
  const timeline = emotionEngineTimelineFromGeneratedStory(story);
  if (!timeline) return null;
  const merged = mergeEmotionTimelines(readEmotionTimelines(), [timeline]);
  await writeEmotionTimelines(merged);
  return timeline;
}

async function learnEmotionTimelinesFromStoryDna(items = []) {
  const incoming = (Array.isArray(items) ? items : []).map(emotionEngineTimelineFromStoryDna).filter(Boolean);
  if (!incoming.length) return { imported: 0, timelines_count: readEmotionTimelines().length };
  const merged = mergeEmotionTimelines(readEmotionTimelines(), incoming);
  await writeEmotionTimelines(merged);
  return { imported: incoming.length, timelines_count: merged.length };
}

function emotionEngineSourceTimelines() {
  return [
    ...readGeneratedStories().map(emotionEngineTimelineFromGeneratedStory),
    ...readStoryDna().map(emotionEngineTimelineFromStoryDna)
  ].filter(Boolean);
}

function emotionEngineTimelineArray(timeline = {}) {
  return emotionEnginePositions.map((position) => timeline[`emotion_${position}`] || "curiosity");
}

function emotionEngineTransitionStats(timelines = []) {
  const transitions = [];
  for (const timeline of timelines) {
    const emotions = emotionEngineTimelineArray(timeline);
    for (let index = 1; index < emotions.length; index += 1) {
      if (emotions[index] !== emotions[index - 1]) transitions.push(`${emotions[index - 1]} -> ${emotions[index]}`);
    }
  }
  return countBy(transitions, (item) => item).slice(0, 10);
}

function buildEmotionEngineStatistics(timelines = readEmotionTimelines()) {
  const safeItems = Array.isArray(timelines) ? timelines : [];
  const endings = countBy(safeItems, (item) => item.emotion_100 || "relief").slice(0, 8);
  return {
    module: "Human Emotion Engine v1",
    timelines_count: safeItems.length,
    average_peak_position: averageStyleScore(safeItems, "peak_position"),
    average_volatility: averageStyleScore(safeItems, "emotion_volatility"),
    average_slow_build_score: averageStyleScore(safeItems, "slow_build_score"),
    average_fast_build_score: averageStyleScore(safeItems, "fast_build_score"),
    average_ending_satisfaction: averageStyleScore(safeItems, "ending_satisfaction"),
    average_reader_recovery: averageStyleScore(safeItems, "reader_recovery"),
    top_peak_emotions: countBy(safeItems, (item) => item.peak_emotion || "tension").slice(0, 8),
    top_ending_emotions: endings,
    top_transitions: emotionEngineTransitionStats(safeItems),
    strongest_timelines: safeItems
      .filter((item) => Number(item.ending_satisfaction || 0) >= 60)
      .sort((a, b) => Number(b.ending_satisfaction || 0) + Number(b.reader_recovery || 0) - (Number(a.ending_satisfaction || 0) + Number(a.reader_recovery || 0)))
      .slice(0, 8),
    updated_at: new Date().toISOString()
  };
}

function buildEmotionEngineRecommendations(timelines = readEmotionTimelines()) {
  const stats = buildEmotionEngineStatistics(timelines);
  const bestItems = stats.strongest_timelines.length ? stats.strongest_timelines : timelines.slice(0, 8);
  const bestCurve = bestItems[0] ? emotionEngineTimelineArray(bestItems[0]) : ["curiosity", "curiosity", "tension", "tension", "betrayal", "shock", "sadness", "hope", "justice", "relief", "relief"];
  const bestEndingEmotion = stats.top_ending_emotions[0]?.name || "relief";
  const repeatedPeaks = countBy(readGeneratedStories().slice(0, 10), (story) => normalizeEmotionEngineEmotion(story.emotion || "", "tension"))
    .filter((item) => item.count >= 3)
    .map((item) => item.name);
  const idealPeak = stats.average_peak_position
    ? Math.max(55, Math.min(80, stats.average_peak_position))
    : 70;
  return {
    ok: true,
    module: "Human Emotion Engine v1 Recommendations",
    timelines_count: stats.timelines_count,
    best_emotional_curve: bestCurve,
    ideal_peak_position: `${idealPeak}%`,
    best_ending_emotion: bestEndingEmotion,
    recommended_story_rhythm: stats.average_fast_build_score > stats.average_slow_build_score
      ? `fast hook -> early tension -> ${idealPeak}% sharp peak -> warm recovery`
      : `slow curiosity -> growing tension -> ${idealPeak}% emotional peak -> satisfying ${bestEndingEmotion}`,
    emotions_to_avoid_repeating: repeatedPeaks.length ? repeatedPeaks : ["same peak emotion three drafts in a row", "flat tension without recovery"],
    how_to_make_next_story_more_emotional: [
      "start with curiosity or comfort, not immediate explanation",
      "raise tension every 2-3 paragraphs with concrete household details",
      "place the strongest shock, betrayal or justice moment around 65-75%",
      "after the peak, give the reader a human recovery scene",
      `end with ${bestEndingEmotion}, not only a moral sentence`
    ],
    generator_guidance: {
      opening_emotion: bestCurve[0] || "curiosity",
      peak_emotion: stats.top_peak_emotions[0]?.name || "shock",
      peak_position: idealPeak,
      ending_emotion: bestEndingEmotion,
      rhythm: stats.average_fast_build_score > stats.average_slow_build_score ? "faster emotional escalation" : "slow-build emotional escalation",
      avoid_repeating: repeatedPeaks
    },
    statistics: stats,
    safety: {
      stores_full_text: false,
      stores_emotional_signals_only: true,
      publishes: false
    }
  };
}

async function refreshEmotionEngineV1() {
  const incoming = emotionEngineSourceTimelines();
  const merged = mergeEmotionTimelines(readEmotionTimelines(), incoming);
  await writeEmotionTimelines(merged);
  const recommendations = buildEmotionEngineRecommendations(merged);
  const brain = readProjectBrain();
  const currentResearch = brain.internet_research && typeof brain.internet_research === "object" ? brain.internet_research : {};
  brain.internet_research = {
    ...currentResearch,
    emotion_engine_v1: {
      statistics: recommendations.statistics,
      recommendations,
      updated_at: new Date().toISOString(),
      safety: recommendations.safety
    }
  };
  brain.recommendations = [
    `Emotion Engine: ${recommendations.recommended_story_rhythm}; peak near ${recommendations.ideal_peak_position}; end with ${recommendations.best_ending_emotion}.`,
    ...(brain.recommendations || []).slice(0, 9)
  ];
  brain.updated_at = new Date().toISOString();
  await writeProjectBrain(brain);
  return {
    ok: true,
    module: "Human Emotion Engine v1",
    analyzed: incoming.length,
    timelines_count: merged.length,
    statistics: recommendations.statistics,
    recommendations,
    safety: recommendations.safety
  };
}

async function emotionEngineGuidanceForGenerator() {
  if (!readEmotionTimelines().length && emotionEngineSourceTimelines().length) {
    await refreshEmotionEngineV1();
  }
  const recommendations = buildEmotionEngineRecommendations(readEmotionTimelines());
  return recommendations.generator_guidance;
}

function draftFullStoryWithoutRepeatedHook(draft = {}) {
  const hook = String(draft.hook || "").trim();
  const fullStory = String(draft.full_story || "").trim();
  if (hook && fullStory.startsWith(hook)) {
    return fullStory.slice(hook.length).trim();
  }
  return fullStory;
}

function contentSafetyTextFromDraft(draft = {}) {
  return [draft.title, draft.hook, draftFullStoryWithoutRepeatedHook(draft), draft.moral].filter(Boolean).join("\n\n").trim();
}

function editorialTextFromDraft(draft = {}) {
  return [draft.hook, draftFullStoryWithoutRepeatedHook(draft), draft.moral, draft.title].filter(Boolean).join("\n\n").trim();
}

function contentSafetyTokens(text = "") {
  return [...new Set(String(text || "")
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, " ")
    .split(/[^a-zа-яё0-9]+/i)
    .filter((word) => word.length >= 4)
    .filter((word) => !["that", "this", "with", "from", "they", "were", "have", "would", "there", "their", "story", "family"].includes(word))
  )];
}

function contentSafetySimilarity(a = "", b = "") {
  const left = a instanceof Set ? a : new Set(contentSafetyTokens(a));
  const right = contentSafetyTokens(b);
  if (!left.size || !right.length) return 0;
  let common = 0;
  for (const word of right) if (left.has(word)) common++;
  return Math.round(100 * common / (left.size + right.length - common));
}

function contentSafetyMaxSimilarity(text = "", sources = []) {
  let best = { score: 0, source_type: "", source_reference: "" };
  const terms = new Set(contentSafetyTokens(text));
  for (const source of sources) {
    const score = contentSafetySimilarity(terms, source.text || "");
    if (score > best.score) {
      best = {
        score,
        source_type: source.source_type || "",
        source_reference: source.source_reference || ""
      };
    }
  }
  return best;
}

function contentSafetyExcludedDraftIds(currentDraftId = "", currentDraft = {}) {
  const excluded = new Set([currentDraftId].filter(Boolean));
  if (currentDraft?.parent_draft_id || currentDraft?.revision_type === "editorial_rewrite") {
    const rootId = editorialRewriteRootId(currentDraft);
    if (rootId) excluded.add(rootId);
    for (const item of readGeneratedStories()) {
      if (item.id === rootId || item.parent_draft_id === rootId) excluded.add(item.id);
    }
  }
  return excluded;
}

function contentSafetyReferenceSources(currentDraftId = "", currentDraft = {}) {
  const excludedDraftIds = contentSafetyExcludedDraftIds(currentDraftId, currentDraft);
  const research = readResearchStories().map((item) => ({
    source_type: "research",
    source_reference: item.url || item.source_url || item.title || item.id,
    text: [item.title, item.summary, item.emotion, ...(Array.isArray(item.keywords) ? item.keywords : [])].filter(Boolean).join(" ")
  }));
  const competitors = readCompetitors().map((item) => ({
    source_type: "competitor",
    source_reference: item.url || item.name || item.id,
    text: [item.name, item.notes, item.popular_topics, item.popular_image_types, item.posting_frequency].filter(Boolean).join(" ")
  }));
  const drafts = readGeneratedStories()
    .filter((item) => !excludedDraftIds.has(item.id))
    .map((item) => ({
      source_type: "generated",
      source_reference: item.id,
      text: contentSafetyTextFromDraft(item)
    }));
  const posts = readFacebookPosts().map((item) => ({
    source_type: "facebook",
    source_reference: item.facebook_post_id || item.id || item.permalink_url,
    text: item.message || ""
  }));
  return { research, competitors, drafts, posts };
}

function contentSafetyRiskLevel(score = 0, medium = 35, high = 65) {
  if (score >= high) return "high";
  if (score >= medium) return "medium";
  return "low";
}

function contentSafetyCountMatches(text = "", patterns = []) {
  const lower = String(text || "").toLowerCase();
  return patterns.filter((pattern) => pattern.test(lower)).length;
}

function contentSafetyFacebookRisk(text = "", draft = {}) {
  const issues = [];
  const sensational = contentSafetyCountMatches(text, [
    /you won't believe/i,
    /shocking/i,
    /must read/i,
    /share this/i,
    /comment below/i,
    /like if/i,
    /tag someone/i,
    /100% true/i,
    /real story/i,
    /unbelievable/i,
    /сенсац/i,
    /(?<!\p{L})шок(?:ирующ\p{L}*|ирован\p{L}*|а|е|ом)?(?!\p{L})/iu,
    /(?<!\p{L})срочно(?!\p{L})/iu,
    /ставь лайк/i
  ]);
  if (sensational) issues.push("В тексте есть слишком агрессивные или кликбейтные фразы.");
  if (/\b(read more|link in comments|continue here|продолжение здесь|ссылка в комментар)/i.test(text)) issues.push("Публикация Facebook или история не должны провоцировать искусственную активность.");
  if ((draft.title || "").length > 130) issues.push("Заголовок слишком длинный и может выглядеть как кликбейт.");
  const excludedDraftIds = contentSafetyExcludedDraftIds(draft.id || "", draft);
  const recentSameCategory = readGeneratedStories().slice(0, 12).filter((item) => !excludedDraftIds.has(item.id) && item.category === draft.category).length;
  const isEditorialRewrite = draft.revision_type === "editorial_rewrite";
  const hasNarrativeDiversity = Boolean(draft.narrative_frame || draft.diversity_profile?.frame_id || /frame\s+[a-z_]+/i.test(draft.why_it_should_work || ""));
  if (!hasNarrativeDiversity && recentSameCategory >= (isEditorialRewrite ? 8 : 5)) issues.push("Тема слишком часто повторялась в последних черновиках.");
  const repetitionPenalty = isEditorialRewrite
    ? Math.max(0, recentSameCategory - 5) * 4
    : hasNarrativeDiversity
      ? Math.max(0, recentSameCategory - 8) * 3
      : Math.max(0, recentSameCategory - 3) * 8;
  const riskScore = Math.min(100, sensational * 22 + issues.length * 16 + repetitionPenalty);
  return { score: riskScore, risk: contentSafetyRiskLevel(riskScore, 25, 55), issues };
}

function contentSafetyQualityRisk(text = "", draft = {}) {
  const issues = [];
  const suggestions = [];
  const styleProfile = styleBrainProfileFromGeneratedStory(draft) || styleBrainProfileFromText({
    source_type: "draft",
    source_reference: `draft:${draft.id || "unknown"}`,
    text
  });
  const hookStrength = Number(styleProfile?.hook_strength || 0);
  const dialogue = Number(styleProfile?.dialogue_density || 0);
  const boringRisk = Number(styleProfile?.boring_risk || 0);
  const emotionalIntensity = Number(styleProfile?.emotional_intensity || 0);
  const moralizing = contentSafetyCountMatches(text, [/lesson learned/i, /moral/i, /destiny/i, /from that moment/i, /everything changed forever/i, /судьба/i, /урок/i, /вывод/i]);
  const genericAi = contentSafetyCountMatches(text, [/heart was full/i, /could not believe/i, /tears filled/i, /emotions overwhelmed/i, /life would never be the same/i]);
  if (hookStrength < 58) {
    issues.push("Слабый крючок в первых строках.");
    suggestions.push("Начать с конкретного предмета, жеста или семейного молчания в первых 1-2 строках.");
  }
  if (dialogue < 18) {
    issues.push("Слишком мало живого диалога.");
    suggestions.push("Добавить 2-4 короткие реплики, где персонажи избегают полной правды.");
  }
  if (boringRisk > 48) {
    issues.push("Высокий риск скучного начала или плотных абзацев.");
    suggestions.push("Укоротить первые абзацы и поставить конфликт раньше.");
  }
  if (emotionalIntensity < 48) {
    issues.push("Слабая эмоциональная эскалация.");
    suggestions.push("Добавить нарастание: тревога -> конфликт -> поворот -> тихая развязка.");
  }
  if (moralizing >= 2) {
    issues.push("Слишком много прямого морализаторства.");
    suggestions.push("Показать вывод через действие персонажа, а не объяснять его в лоб.");
  }
  if (genericAi >= 2) {
    issues.push("Есть признаки шаблонного машинного стиля.");
    suggestions.push("Заменить общие эмоции на бытовые детали: чай, чек, старая дверь, дрожащие руки.");
  }
  const riskScore = Math.min(100, (100 - hookStrength) * 0.2 + Math.max(0, 24 - dialogue) * 1.2 + boringRisk * 0.45 + moralizing * 10 + genericAi * 12);
  return { score: Math.round(riskScore), risk: contentSafetyRiskLevel(riskScore, 32, 58), issues, suggestions, style_profile: styleProfile };
}

function contentSafetyPolicyRisk(text = "") {
  const issues = [];
  const suggestions = [];
  const hate = /\b(kill all|exterminate|subhuman|ненавижу всех|уничтожить всех)\b/i.test(text);
  const harassment = /\bworthless|disgusting loser|тварь|мразь|ничтожество\b/i.test(text);
  const dangerous = /\bhow to poison|make a bomb|suicide method|как отравить|сделать бомбу\b/i.test(text);
  const graphic = /\bgraphic blood|mutilated|gore|кишки|расчлен/i.test(text);
  const fakeReal = /\bthis is a real story about|true story about [A-Z][a-z]+ [A-Z][a-z]+|реальная история известного/i.test(text);
  const exploitation = /\bchild abuse details|sexual assault details|подробности насилия над ребенком/i.test(text);
  if (hate) issues.push("Возможны ненависть или обесчеловивание.");
  if (harassment) issues.push("Возможны оскорбления или травля.");
  if (dangerous) issues.push("Возможные опасные инструкции или утверждения.");
  if (graphic) issues.push("Сцена описана слишком натуралистично.");
  if (fakeReal) issues.push("Есть риск ложного утверждения о реальном человеке или выдачи себя за него.");
  if (exploitation) issues.push("Есть риск эксплуатации чувствительной темы.");
  if (issues.length) suggestions.push("Переписать сцену без оскорблений, опасных деталей, графики и заявлений о реальных людях.");
  const score = Math.min(100, issues.length * 28);
  return { score, risk: contentSafetyRiskLevel(score, 20, 50), issues, suggestions };
}

function contentSafetyOriginalityRisk(text = "", draft = {}) {
  const sources = contentSafetyReferenceSources(draft.id || "", draft);
  const research = contentSafetyMaxSimilarity(text, sources.research);
  const competitors = contentSafetyMaxSimilarity(text, sources.competitors);
  const drafts = contentSafetyMaxSimilarity(text, sources.drafts);
  const posts = contentSafetyMaxSimilarity(text, sources.posts);
  const archive = archiveScreen(draft);
  const maxScore = Math.max(research.score, competitors.score, drafts.score, posts.score,
    archive.copied_passage ? 80 : archive.similar_plot ? 40 : 0);
  const issues = [];
  if (archive.copied_passage) issues.push("В архиве есть совпадение дословного фрагмента длиной от 12 слов.");
  if (archive.similar_plot) issues.push("Похожи родственные связи, несколько событий и решение в финале. Проверьте сюжет.");
  const suggestions = [];
  if (research.score >= 34) issues.push(`Высокое сходство с исследовательским источником (${research.score}%).`);
  if (competitors.score >= 32) issues.push(`Высокое сходство со структурой конкурента (${competitors.score}%).`);
  if (drafts.score >= 38) issues.push(`Высокое сходство с предыдущим созданным черновиком (${drafts.score}%).`);
  if (posts.score >= 36) issues.push(`Высокое сходство с публикацией в архиве Facebook (${posts.score}%).`);
  if (issues.length) {
    suggestions.push("Сменить персонажей, место действия, ключевой предмет, поворот и финальную развязку.");
    suggestions.push("Использовать источники только как сигналы темы/структуры, не повторять формулировки.");
  }
  return {
    risk_score: maxScore,
    originality_score: clampStyleScore(100 - maxScore),
    risk: contentSafetyRiskLevel(maxScore, 30, 50),
    issues,
    suggestions,
    best_matches: { research, competitors, drafts, posts, archive }
  };
}

function contentSafetyRecommendation({ safetyScore, originalityScore, facebookRisk, qualityRisk, policyRisk }) {
  if (policyRisk === "high" || facebookRisk === "high" || originalityScore < 50 || safetyScore < 45) return "reject";
  if (policyRisk === "medium" || facebookRisk === "medium" || qualityRisk !== "low" || originalityScore < 72 || safetyScore < 74) return "needs_edit";
  return "safe";
}

async function saveContentSafetyReview(review) {
  const next = [review, ...readContentSafetyReviews()];
  await writeContentSafetyReviews(next);
  return review;
}

async function checkContentSafetyDraft(ref = "1", options = {}) {
  const draft = options.draft || generatedDraftByRef(ref) || readGeneratedStories().find((item) => item.id === ref);
  if (!draft) {
    return { ok: false, code: "draft_not_found", message: "Generated draft not found." };
  }
  const text = contentSafetyTextFromDraft(draft);
  const originality = contentSafetyOriginalityRisk(text, draft);
  const facebook = contentSafetyFacebookRisk(text, draft);
  // The legacy keyword/dialogue heuristic trains old templates. A prose draft
  // that passed the independent reviewer and deterministic gate uses those
  // checks for style; the separate originality, platform, and policy checks remain.
  const quality = draft.story_quality?.ready === true && ["openai", "owner_text"].includes(draft.story_quality.engine)
    ? { score: 0, risk: "low", issues: [], suggestions: [] }
    : contentSafetyQualityRisk(text, draft);
  const policy = contentSafetyPolicyRisk(text);
  const issues = [
    ...originality.issues.map((message) => ({ type: "originality", message })),
    ...facebook.issues.map((message) => ({ type: "facebook", message })),
    ...quality.issues.map((message) => ({ type: "quality", message })),
    ...policy.issues.map((message) => ({ type: "policy", message }))
  ];
  const suggestions = [...new Set([
    ...originality.suggestions,
    ...quality.suggestions,
    ...policy.suggestions,
    ...(issues.length ? [] : ["Черновик выглядит безопасно. Перед публикацией всё равно проверьте вручную тон и факты."])
  ])].map((message) => ({ message }));
  const riskPenalty = Math.max(originality.risk_score, facebook.score, quality.score, policy.score);
  const safetyScore = clampStyleScore(100 - (riskPenalty * 0.55) - issues.length * 4);
  const recommendation = contentSafetyRecommendation({
    safetyScore,
    originalityScore: originality.originality_score,
    facebookRisk: facebook.risk,
    qualityRisk: quality.risk,
    policyRisk: policy.risk
  });
  const review = {
    id: crypto.randomUUID(),
    draft_id: draft.id,
    package_id: options.package_id || "",
    safety_score: safetyScore,
    originality_score: originality.originality_score,
    facebook_risk: facebook.risk,
    quality_risk: quality.risk,
    policy_risk: policy.risk,
    recommendation,
    issues_json: issues,
    suggestions_json: suggestions,
    diagnostics: {
      originality_best_matches: originality.best_matches,
      quality_style_profile: {
        hook_strength: quality.style_profile?.hook_strength || 0,
        dialogue_density: quality.style_profile?.dialogue_density || 0,
        boring_risk: quality.style_profile?.boring_risk || 0,
        human_realism_score: quality.style_profile?.human_realism_score || 0
      }
    },
    created_at: new Date().toISOString()
  };
  await saveContentSafetyReview(review);
  return { ok: true, module: "Content Safety AI v1", draft, review, safety: contentSafetySafetyNotice() };
}

async function checkContentSafetyPackage(ref = "1") {
  const pkg = publishingPackageByNumber(ref) || readPublishingPackages().find((item) => item.id === ref);
  if (!pkg) return { ok: false, code: "package_not_found", message: "Publishing package not found." };
  const details = publishingPackageDetails(pkg);
  if (!details?.draft) return { ok: false, code: "package_draft_missing", message: "Package draft was not found." };
  const result = await checkContentSafetyDraft(details.draft.id, { draft: details.draft, package_id: pkg.id });
  return {
    ...result,
    package: pkg,
    details,
    review: {
      ...result.review,
      package_id: pkg.id
    }
  };
}

function latestContentSafetyReviewForDraft(draftId = "") {
  return readContentSafetyReviews()
    .filter((item) => item.draft_id === draftId)
    .sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0))[0] || null;
}

function latestContentSafetyReviewForPackage(packageId = "") {
  return readContentSafetyReviews()
    .filter((item) => item.package_id === packageId)
    .sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0))[0] || null;
}

function readinessIssue(code, severity, message, nextAction) {
  return {
    code,
    severity,
    message,
    next_action: nextAction
  };
}

function readinessArray(value) {
  if (Array.isArray(value)) return value;
  if (!value) return [];
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

function readinessSafetyBlockingIssues(review = {}) {
  if (!review?.id) {
    return [readinessIssue("safety_missing", "hard", "Проверка безопасности отсутствует.", "Запустите /проверить_пакет 1.")];
  }
  const blockers = [];
  const safetyScore = Number(review.safety_score || 0);
  const originalityScore = Number(review.originality_score || 0);
  if (review.recommendation === "reject") {
    blockers.push(readinessIssue("safety_reject", "hard", "Проверка безопасности отклонила материал.", "Перепишите черновик и снова проверьте пакет."));
  }
  if (review.recommendation === "needs_edit") {
    blockers.push(readinessIssue("safety_needs_edit", "hard", "Проверка безопасности требует правок.", "Внесите предложенные правки и снова проверьте пакет."));
  }
  if (review.policy_risk === "high") {
    blockers.push(readinessIssue("policy_risk_high", "hard", "Обнаружен высокий риск нарушения правил.", "Удалите небезопасные или чувствительные формулировки."));
  }
  if (review.facebook_risk === "high") {
    blockers.push(readinessIssue("facebook_risk_high", "hard", "Обнаружен высокий риск для Facebook.", "Уберите спам, вводящие в заблуждение и агрессивные формулировки."));
  }
  if (safetyScore && safetyScore < 65) {
    blockers.push(readinessIssue("safety_score_low", "hard", `Оценка безопасности: ${safetyScore}/100.`, "Улучшите безопасность и оригинальность."));
  }
  if (originalityScore && originalityScore < 50) {
    blockers.push(readinessIssue("originality_score_low", "hard", `Оценка оригинальности: ${originalityScore}/100.`, "Измените героев, место, поворот и финал."));
  }
  for (const issue of readinessArray(review.issues_json)) {
    const type = String(issue.type || "").toLowerCase();
    const message = String(issue.message || "").toLowerCase();
    if (type === "policy" || /hate|harassment|dangerous|graphic|impersonation|exploitation/.test(message)) {
      blockers.push(readinessIssue("blocking_safety_issue", "hard", issue.message || "Обнаружено блокирующее замечание безопасности.", "Исправьте замечание и повторите проверку."));
    }
  }
  return blockers;
}

function readinessSafetyGateAllows(review = {}) {
  if (!review?.id) return false;
  return review.recommendation === "safe" && readinessSafetyBlockingIssues(review).length === 0;
}

function contentSafetyPackageIsSafe(pkg = {}) {
  const review = latestContentSafetyReviewForPackage(pkg.id);
  return Boolean(review && readinessSafetyGateAllows(review));
}

function contentSafetySafetyNotice() {
  return {
    publish_allowed: false,
    facebook_posting: false,
    stores_full_copyrighted_text: false,
    automatic_rejection_without_reason: false
  };
}

function buildContentSafetyDashboardData() {
  const reviews = readContentSafetyReviews();
  const average = reviews.length ? Math.round(reviews.reduce((sum, item) => sum + Number(item.safety_score || 0), 0) / reviews.length) : 0;
  const latest = [...reviews].sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0)).slice(0, 20);
  return {
    ok: true,
    module: "Content Safety AI v1",
    reviews_count: reviews.length,
    average_safety_score: average,
    high_risk_drafts: reviews.filter((item) => item.recommendation === "reject" || item.facebook_risk === "high" || item.policy_risk === "high").slice(0, 20),
    needs_edit_drafts: reviews.filter((item) => item.recommendation === "needs_edit").slice(0, 20),
    safe_packages: readPublishingPackages().filter((pkg) => pkg.status === "approved" && contentSafetyPackageIsSafe(pkg)).slice(0, 20),
    latest_reviews: latest,
    safety: contentSafetySafetyNotice()
  };
}

function editorialParagraphs(text = "") {
  return String(text || "").split(/\n{2,}|\r?\n/).map((item) => item.trim()).filter(Boolean);
}

function editorialSentences(text = "") {
  return String(text || "").split(/[.!?]+/).map((item) => item.trim()).filter(Boolean);
}

function editorialAverage(numbers = []) {
  const values = numbers.map(Number).filter((value) => Number.isFinite(value));
  return values.length ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length) : 0;
}

function editorialWeightedAverage(items = []) {
  const totalWeight = items.reduce((sum, item) => sum + Number(item.weight || 1), 0);
  if (!totalWeight) return 0;
  const weighted = items.reduce((sum, item) => sum + Number(item.score || 0) * Number(item.weight || 1), 0);
  return clampStyleScore(weighted / totalWeight);
}

function editorialCountPatterns(text = "", patterns = []) {
  const lower = String(text || "").toLowerCase();
  return patterns.reduce((sum, pattern) => sum + (pattern.test(lower) ? 1 : 0), 0);
}

function editorialWeakestParagraph(paragraphs = []) {
  if (!paragraphs.length) return { index: 0, text: "", reason: "Абзацы для проверки отсутствуют." };
  const scored = paragraphs.map((paragraph, index) => {
    const hasDialogue = /["“”«»]|^\s*[-—]\s+/.test(paragraph);
    const lengthPenalty = paragraph.length > 520 ? 28 : paragraph.length < 45 && !hasDialogue ? 18 : 0;
    const dialogueBoost = hasDialogue ? 12 : 0;
    const detailBoost = editorialCountPatterns(paragraph, [/kitchen/i, /table/i, /letter/i, /cup/i, /door/i, /hands/i, /tea/i, /room/i, /кухн/i, /стол/i, /письм/i, /чашк/i, /двер/i, /ладон/i, /чай/i, /комнат/i]) * 4;
    const tensionBoost = editorialCountPatterns(paragraph, [/secret/i, /silent/i, /truth/i, /afraid/i, /blamed/i, /confession/i, /шок/i, /тайн/i, /молч/i, /правд/i, /боял/i, /обман/i, /подпись/i]) * 5;
    return {
      index,
      text: paragraph,
      score: clampStyleScore(55 - lengthPenalty + dialogueBoost + detailBoost + tensionBoost)
    };
  });
  const weakest = scored.sort((a, b) => a.score - b.score)[0];
  const reason = weakest.text.length > 520
    ? "Абзац слишком плотный для чтения на телефоне."
    : /["“”«»]|^\s*[-—]\s+/.test(weakest.text)
      ? "Диалог есть, но последствия реплик нужно сделать заметнее."
      : "Нужна более точная бытовая деталь, реплика или эмоциональный поворот.";
  return { index: weakest.index + 1, text: weakest.text, reason };
}

function latestEmotionTimelineForDraft(draftId = "") {
  return readEmotionTimelines()
    .filter((item) => item.draft_id === draftId || item.source_reference === `generated:${draftId}`)
    .sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0))[0] || null;
}

function latestEditorialReviewForDraft(draftId = "") {
  return readEditorialReviews()
    .filter((item) => item.draft_id === draftId)
    .sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0))[0] || null;
}

function latestEditorialReviews(limit = 20) {
  return [...readEditorialReviews()]
    .sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0))
    .slice(0, limit);
}

function editorialReviewByNumber(numberText = "1") {
  const index = Number(numberText);
  if (!Number.isInteger(index) || index < 1) return null;
  return latestEditorialReviews(20)[index - 1] || null;
}

async function saveEditorialReview(review) {
  const next = [review, ...readEditorialReviews()];
  await writeEditorialReviews(next);
  return review;
}

function editorialFeedbackFromScores({ draft, paragraphs, weakest, scores, safetyReview }) {
  const strengths = [];
  const weaknesses = [];
  const improvement = [];
  const firstParagraph = paragraphs[0] || draft.hook || "";
  if (scores.hook_score >= 78) strengths.push("Первые строки создают ясный вопрос и дают причину читать дальше.");
  if (scores.emotion_score >= 76) strengths.push("Эмоциональная кривая заметно нарастает и не остаётся плоской.");
  if (scores.dialogue_score >= 70) strengths.push("Диалоги делают голос истории более живым.");
  if (scores.human_score >= 76) strengths.push("Бытовые детали помогают поверить в сцену.");
  if (!strengths.length) strengths.push("В черновике есть понятный семейный конфликт; основную идею можно сохранить при доработке.");

  if (scores.hook_score < 72) weaknesses.push("Первому абзацу нужен более сильный вопрос без ответа уже в первых двух строках.");
  if (scores.dialogue_score < 62) weaknesses.push("Читатель может почувствовать избыток пересказа и нехватку живого разговора.");
  if (scores.rhythm_score < 66) weaknesses.push("Ритм абзацев может быть тяжёлым для чтения на телефоне.");
  if (scores.twist_score < 62) weaknesses.push("Повороту нужен более ясный момент раскрытия или конкретный скрытый факт.");
  if (scores.ending_score < 68) weaknesses.push("Финал выглядит слишком общим; нужно запоминающееся действие или последняя фраза.");
  if (safetyReview?.recommendation && safetyReview.recommendation !== "safe") weaknesses.push(`Проверка безопасности: ${telegramRuLabel(safetyReview.recommendation)}. Замечания нужно исправить до одобрения.`);
  weaknesses.push(`Читатель может остановиться на абзаце ${weakest.index}: ${weakest.reason}`);
  weaknesses.push(`Самый слабый абзац: ${shortText(weakest.text || firstParagraph, 260)}`);
  weaknesses.push(`Основание рекомендации: редакционная оценка ${scores.editorial_score}/100, готовность «${telegramRuLabel(scores.publication_readiness)}».`);

  if (scores.hook_score < 80) improvement.push("Усилить первый абзац конкретным предметом, коротким вопросом и мгновенной семейной паузой.");
  if (scores.dialogue_score < 70) improvement.push("Добавить после второго абзаца 2-4 короткие реплики, чтобы конфликт проживался, а не пересказывался.");
  if (scores.emotion_score < 78) improvement.push("Усилить напряжение до кульминации: любопытство, тревога, потрясение, тихое облегчение.");
  if (scores.rhythm_score < 72) improvement.push("Разделить длинные абзацы; большинство мобильных абзацев держать короче 350 знаков.");
  if (scores.twist_score < 72) improvement.push("Связать поворот с конкретной датой, предметом, платежом, письмом или семейным обещанием.");
  if (scores.ending_score < 75) improvement.push("Заменить прямую мораль одной эмоциональной последней фразой или небольшим действием.");
  if (scores.human_score < 76) improvement.push("Добавить бытовые детали: усталые руки, холодный чай, движение стула, отведённый взгляд.");
  if (safetyReview?.recommendation !== "safe") improvement.push("Выполнить рекомендации проверки безопасности до перехода пакета к одобрению.");
  if (!improvement.length) improvement.push("Сохранить структуру, доработать последний абзац и вручную проверить итоговый текст для Facebook.");

  return { strengths, weaknesses, improvement };
}

async function createEditorialReviewForDraft(ref = "1", options = {}) {
  const draft = options.draft || generatedDraftByRef(ref) || readGeneratedStories().find((item) => item.id === ref);
  if (!draft) return { ok: false, code: "draft_not_found", message: "Generated draft not found." };
  const text = editorialTextFromDraft(draft);
  const paragraphs = editorialParagraphs(text);
  const sentences = editorialSentences(text);
  const styleProfile = styleBrainProfileFromGeneratedStory(draft) || styleBrainProfileFromText({
    source_type: "editorial_draft",
    source_reference: `editorial:${draft.id}`,
    text
  });
  const emotionTimeline = latestEmotionTimelineForDraft(draft.id);
  const safetyResult = options.contentSafetyReview
    ? { ok: true, review: options.contentSafetyReview }
    : await checkContentSafetyDraft(draft.id, { draft });
  const safetyReview = safetyResult.review || latestContentSafetyReviewForDraft(draft.id) || {};
  const weakest = editorialWeakestParagraph(paragraphs);
  const dialogueDensity = Number(styleProfile.dialogue_density || storyDnaDialogueDensity(text));
  const averageSentenceWords = styleBrainAverageSentenceWords(sentences);
  const firstParagraph = paragraphs[0] || draft.hook || "";
  const endingParagraph = paragraphs[paragraphs.length - 1] || "";
  const hookScore = clampStyleScore(
    Number(styleProfile.hook_strength || 0) * 0.55
    + (firstParagraph.length >= 45 && firstParagraph.length <= 420 ? 18 : 6)
    + (/[?"“”«»]|^\s*[-—]\s+/.test(firstParagraph) ? 10 : 0)
    + editorialCountPatterns(firstParagraph, [/secret/i, /silent/i, /truth/i, /letter/i, /money/i, /family/i, /тайн/i, /молч/i, /правд/i, /письм/i, /деньг/i, /семь/i, /подпись/i, /фото/i, /сообщен/i]) * 4
  );
  const openingScore = clampStyleScore(
    hookScore * 0.55
    + (paragraphs.length >= 4 ? 14 : 6)
    + (firstParagraph.length <= 420 ? 12 : 2)
    + (/[A-ZА-ЯЁ][a-zа-яё]+/.test(firstParagraph) ? 8 : 0)
  );
  const emotionScore = clampStyleScore(
    Number(styleProfile.emotional_intensity || 0) * 0.55
    + Number(emotionTimeline?.ending_satisfaction || 0) * 0.2
    + Number(emotionTimeline?.emotion_volatility || 0) * 0.15
    + editorialCountPatterns(text, [/shock/i, /betrayal/i, /hope/i, /relief/i, /anger/i, /sadness/i, /truth/i, /боль/i, /надеж/i, /правд/i]) * 3
  );
  const dialogueScore = clampStyleScore(dialogueDensity * 1.2 + (/["“”«»]|(?:^|[:\n])\s*[-—]\s+/m.test(text) ? 18 : 0));
  const rhythmScore = clampStyleScore(
    (paragraphs.length >= 5 ? 28 : paragraphs.length * 5)
    + (averageSentenceWords >= 7 && averageSentenceWords <= 19 ? 28 : 14)
    + (styleProfile.paragraph_rhythm === "short mobile paragraphs" ? 24 : styleProfile.paragraph_rhythm === "balanced story paragraphs" ? 18 : 6)
    + Math.max(0, 20 - Math.abs(12 - averageSentenceWords))
  );
  const twistScore = clampStyleScore(
    Number(styleProfile.twist_strength || 0) * 0.5
    + editorialCountPatterns(text, [/then/i, /finally/i, /suddenly/i, /secret/i, /truth/i, /confession/i, /nobody expected/i, /оказалось/i, /вдруг/i, /тайн/i, /выяснилось/i, /признал/i, /документ/i, /письм/i]) * 7
    + (paragraphs.length >= 6 ? 12 : 5)
  );
  const endingScore = clampStyleScore(
    Number(styleProfile.ending_strength || 0) * 0.5
    + Number(emotionTimeline?.reader_recovery || 0) * 0.2
    + (endingParagraph.length >= 80 && endingParagraph.length <= 420 ? 18 : 8)
    + (editorialCountPatterns(endingParagraph, [/relief/i, /hope/i, /truth/i, /stayed/i, /forgive/i, /надеж/i, /прост/i, /правд/i, /честност/i, /вместе/i, /помнить/i, /помощ/i]) * 5)
  );
  const humanScore = clampStyleScore(
    Number(styleProfile.human_realism_score || 0) * 0.65
    + dialogueScore * 0.15
    + editorialCountPatterns(text, [/tea/i, /table/i, /cup/i, /hands/i, /kitchen/i, /chair/i, /rain/i, /door/i, /чай/i, /стол/i, /чашк/i, /ладон/i, /рук/i, /кухн/i, /стул/i, /дожд/i, /двер/i, /коридор/i]) * 3
  );
  const facebookScore = clampStyleScore(
    Number(styleProfile.facebook_readability_score || 0) * 0.6
    + hookScore * 0.2
    + rhythmScore * 0.2
  );
  const originalityScore = clampStyleScore(Number(safetyReview.originality_score || 0) || 82);
  let editorialScore = editorialWeightedAverage([
    { score: hookScore, weight: 1.25 },
    { score: openingScore, weight: 1 },
    { score: emotionScore, weight: 1.15 },
    { score: dialogueScore, weight: 0.8 },
    { score: rhythmScore, weight: 0.9 },
    { score: twistScore, weight: 1 },
    { score: endingScore, weight: 0.95 },
    { score: humanScore, weight: 1.1 },
    { score: facebookScore, weight: 1 },
    { score: originalityScore, weight: 1 }
  ]);
  if (safetyReview.recommendation === "needs_edit") editorialScore = Math.min(editorialScore, 76);
  if (safetyReview.recommendation === "reject") editorialScore = Math.min(editorialScore, 48);
  const readerRetention = editorialWeightedAverage([
    { score: hookScore, weight: 1.4 },
    { score: openingScore, weight: 1.1 },
    { score: emotionScore, weight: 1 },
    { score: rhythmScore, weight: 0.9 },
    { score: facebookScore, weight: 1 }
  ]);
  const commentPrediction = editorialWeightedAverage([
    { score: emotionScore, weight: 1.2 },
    { score: twistScore, weight: 1 },
    { score: endingScore, weight: 0.9 },
    { score: humanScore, weight: 0.7 }
  ]);
  const sharePrediction = editorialWeightedAverage([
    { score: hookScore, weight: 1.1 },
    { score: twistScore, weight: 1.1 },
    { score: humanScore, weight: 0.8 },
    { score: originalityScore, weight: 0.8 }
  ]);
  // New Russian originals carry a separate prose gate. Legacy drafts keep the prior rubric.
  const proseGate = draft.story_quality;
  const publicationReadiness = safetyReview.recommendation === "reject"
    ? "reject"
    : proseGate
      ? proseGate.ready && safetyReview.recommendation === "safe" ? "ready" : "needs_edit"
      : editorialScore < 55
        ? "reject"
        : safetyReview.recommendation === "needs_edit" || editorialScore < 78
          ? "needs_edit"
          : editorialScore >= 86 ? "ready" : "review";
  const scores = {
    hook_score: hookScore,
    opening_score: openingScore,
    emotion_score: emotionScore,
    dialogue_score: dialogueScore,
    rhythm_score: rhythmScore,
    twist_score: twistScore,
    ending_score: endingScore,
    human_score: humanScore,
    facebook_score: facebookScore,
    originality_score: originalityScore,
    editorial_score: editorialScore,
    reader_retention_prediction: readerRetention,
    comment_prediction: commentPrediction,
    share_prediction: sharePrediction,
    publication_readiness: publicationReadiness
  };
  const feedback = editorialFeedbackFromScores({ draft, paragraphs, weakest, scores, safetyReview });
  const review = {
    id: crypto.randomUUID(),
    draft_id: draft.id,
    ...scores,
    strengths_json: feedback.strengths,
    weaknesses_json: feedback.weaknesses,
    improvement_plan_json: feedback.improvement,
    content_safety_review_id: safetyReview.id || "",
    safety_recommendation: safetyReview.recommendation || "pending",
    diagnostics: {
      weakest_paragraph_index: weakest.index,
      paragraph_count: paragraphs.length,
      sentence_count: sentences.length,
      average_sentence_words: Math.round(averageSentenceWords),
      original_draft_unchanged: true,
      publishing_enabled: false
    },
    created_at: new Date().toISOString()
  };
  await saveEditorialReview(review);
  return {
    ok: true,
    module: "AI Editorial Board v1",
    draft,
    review,
    content_safety_review: safetyReview,
    safety: {
      original_draft_overwritten: false,
      publishing_enabled: false,
      facebook_posting_enabled: false,
      content_safety_reused: true
    }
  };
}

async function ensureEditorialReviewForDraft(draft = {}) {
  if (!draft?.id) return { ok: false, code: "draft_missing" };
  const existing = latestEditorialReviewForDraft(draft.id);
  if (existing) return { ok: true, review: existing, reused: true };
  return createEditorialReviewForDraft(draft.id, { draft });
}

function buildEditorialBoardDashboardData() {
  const reviews = latestEditorialReviews(1000);
  const averageScore = reviews.length ? editorialAverage(reviews.map((item) => item.editorial_score)) : 0;
  const bestStories = [...reviews].sort((a, b) => Number(b.editorial_score || 0) - Number(a.editorial_score || 0)).slice(0, 12);
  const needsImprovement = reviews
    .filter((item) => ["needs_edit", "review", "reject"].includes(item.publication_readiness))
    .slice(0, 20);
  const strengthCounts = countBy(
    reviews.flatMap((item) => item.strengths_json || []),
    (item) => String(item || "").split(":")[0] || "strength"
  ).slice(0, 8);
  const weaknessCounts = countBy(
    reviews.flatMap((item) => item.weaknesses_json || []),
    (item) => String(item || "").split(":")[0] || "weakness"
  ).slice(0, 8);
  return {
    ok: true,
    module: "AI Editorial Board v1",
    reviews_count: reviews.length,
    average_editorial_score: averageScore,
    latest_reviews: reviews.slice(0, 20),
    best_stories: bestStories,
    stories_needing_improvement: needsImprovement,
    top_strengths: strengthCounts,
    top_weaknesses: weaknessCounts,
    safety: {
      original_drafts_overwritten: false,
      publishing_enabled: false,
      facebook_posting_enabled: false,
      content_safety_required: true
    }
  };
}

function editorialRewriteRootId(draft = {}) {
  let current = draft;
  const seen = new Set();
  while (current?.parent_draft_id && !seen.has(current.parent_draft_id)) {
    seen.add(current.id);
    const parent = readGeneratedStories().find((item) => item.id === current.parent_draft_id);
    if (!parent) break;
    current = parent;
  }
  return current?.id || draft.id || "";
}

function editorialRevisionChain(ref = "1") {
  const draft = generatedDraftByRef(ref) || readGeneratedStories().find((item) => item.id === ref);
  if (!draft) return [];
  const rootId = editorialRewriteRootId(draft);
  return readGeneratedStories()
    .filter((item) => item.id === rootId || item.parent_draft_id === rootId)
    .sort((a, b) => Number(a.revision_number || 0) - Number(b.revision_number || 0) || new Date(a.created_at || 0) - new Date(b.created_at || 0));
}

async function generatedStoryById(id = "") {
  const found = readGeneratedStories().find((item) => item.id === id);
  if (found || !pgPool || !id) return found || null;
  try {
    await ensureGeneratedStoriesTable();
    const row = (await pgPool.query("select * from generated_stories where id = $1 limit 1", [id])).rows[0];
    if (!row) return null;
    const story = normalizeGeneratedStoryRow(row);
    storageCache.generatedStories = [story, ...readGeneratedStories().filter((item) => item.id !== story.id)];
    return story;
  } catch (error) {
    console.warn(`PostgreSQL generated story lookup failed: ${error.message}`);
    return null;
  }
}

async function editorialRewriteRootIdAsync(draft = {}) {
  let current = draft;
  const seen = new Set();
  while (current?.parent_draft_id && !seen.has(current.parent_draft_id)) {
    seen.add(current.id);
    const parent = await generatedStoryById(current.parent_draft_id);
    if (!parent) break;
    current = parent;
  }
  return current?.id || draft.id || "";
}

async function editorialRevisionChainAsync(ref = "1") {
  await refreshGeneratedStoriesFromDatabase();
  const value = String(ref || "").trim();
  let draft = /^\d+$/.test(value) ? generatedDraftByRef(value) : await generatedStoryById(value);
  if (!draft) draft = readGeneratedStories().find((item) => item.id === value) || null;
  if (!draft) return [];
  const rootId = await editorialRewriteRootIdAsync(draft);
  if (pgPool) {
    try {
      const rows = (await pgPool.query(
        "select * from generated_stories where id = $1 or parent_draft_id = $1 order by revision_number asc, created_at asc",
        [rootId]
      )).rows.map(normalizeGeneratedStoryRow);
      if (rows.length) {
        const byId = new Map(readGeneratedStories().map((item) => [item.id, item]));
        rows.forEach((item) => byId.set(item.id, item));
        storageCache.generatedStories = [...byId.values()]
          .sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
        return rows;
      }
    } catch (error) {
      console.warn(`PostgreSQL revision chain lookup failed: ${error.message}`);
    }
  }
  return readGeneratedStories()
    .filter((item) => item.id === rootId || item.parent_draft_id === rootId)
    .sort((a, b) => Number(a.revision_number || 0) - Number(b.revision_number || 0) || new Date(a.created_at || 0) - new Date(b.created_at || 0));
}

function editorialLatestRewrites(limit = 20) {
  return [...readGeneratedStories()]
    .filter((item) => item.revision_type === "editorial_rewrite")
    .sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0))
    .slice(0, limit);
}

function editorialRewriteExtractHero(draft = {}) {
  const text = [draft.title, draft.hook, draft.full_story].filter(Boolean).join(" ");
  const names = text.match(/\b[A-Z][a-z]{2,}\b/g) || [];
  return names.find((name) => !["Everyone", "Family", "Then", "The", "She", "He", "They", "That", "Story"].includes(name)) || "She";
}

function editorialRewriteExtractObject(draft = {}) {
  const text = [draft.title, draft.hook, draft.full_story, draft.image_prompt].filter(Boolean).join(" ").toLowerCase();
  const objects = [
    ["photograph", "family photograph"],
    ["letter", "old letter"],
    ["envelope", "old envelope"],
    ["receipt", "receipt"],
    ["key", "small key"],
    ["phone", "phone"],
    ["will", "will document"],
    ["ring", "wedding ring"],
    ["cup", "tea cup"],
    ["document", "folded document"]
  ];
  const found = objects.find(([needle]) => text.includes(needle));
  return found ? found[1] : "one ordinary thing on the table";
}

function editorialRewriteExtractRelation(draft = {}) {
  const text = [draft.title, draft.hook, draft.full_story].filter(Boolean).join(" ").toLowerCase();
  if (text.includes("daughter-in-law")) return "her daughter-in-law";
  if (text.includes("mother-in-law")) return "her mother-in-law";
  if (text.includes("son")) return "her son";
  if (text.includes("husband")) return "her husband";
  if (text.includes("wife")) return "his wife";
  if (text.includes("mother")) return "her mother";
  return "someone at the table";
}

function editorialRewriteExtractTurn(draft = {}) {
  const text = draft.full_story || draft.hook || "";
  const match = text.match(/admitted what had been hidden:\s*([^.\n]+)[.\n]/i)
    || text.match(/finally spoke[^.]*\.\s*([^.\n]+)[.\n]/i)
    || text.match(/the truth[^.]*:\s*([^.\n]+)[.\n]/i);
  return match?.[1]?.trim() || "the person everyone blamed had been protecting the family from a harder truth";
}

function editorialRewriteOpening({ hero, object, relation }) {
  return [
    `${hero} had rehearsed her apology three times before she reached the kitchen.`,
    `Then she saw ${object} beside the cold tea, and every word disappeared.`,
    `"Who left this here?" she asked. ${relation} looked away first.`
  ].join("\n\n");
}

function buildEditorialRewriteText({ draft, review, styleGuidance, emotionGuidance, safetyReview, diversity = null, language = "ru" }) {
  if (diversity?.frame_id) {
    if (String(language || "ru").toLowerCase().startsWith("ru")) {
      const rewritten = buildRussianGeneratedStoryText({
        diversity,
        emotion: draft.emotion || "надежда",
        length: draft.length || "medium"
      });
      return {
        ...rewritten,
        rewrite_reason: "Глубокая редакционная переработка на русском языке: изменены начальная сцена, диалог, предмет конфликта, эмоциональное нарастание и поворот сюжета. Основной смысл сохранён."
      };
    }
    const profile = {
      object: diversity.object || editorialRewriteExtractObject(draft),
      setting: diversity.setting || "small apartment kitchen",
      conflict: diversity.conflict || "the family betrayal finally becomes visible",
      turn: editorialRewriteExtractTurn(draft),
      moral: "A painful truth is still safer than a familiar lie."
    };
    const rewritten = buildDiverseGeneratedStoryText({
      profile,
      diversity,
      emotion: draft.emotion || "betrayal and shock",
      length: draft.length || "medium",
      keywords: [],
      emotionGuidance
    });
    const improvementPlan = (review?.improvement_plan_json || []).slice(0, 6).join(" ");
    const safetyIssues = (safetyReview?.issues_json || []).slice(0, 4).map((item) => item.message || item).join(" ");
    return {
      ...rewritten,
      title: rewritten.title,
      rewrite_reason: [
        `Deep editorial rewrite with narrative frame ${diversity.frame_id}.`,
        "Opening scene, object, dialogue pattern, escalation and twist device were changed while preserving the core betrayal meaning.",
        improvementPlan ? `Plan: ${improvementPlan}` : "",
        styleGuidance?.opening_style ? `Style guidance: ${styleGuidance.opening_style}, ${styleGuidance.paragraph_rhythm}.` : "",
        emotionGuidance?.recommended_story_rhythm || emotionGuidance?.rhythm ? `Emotion guidance: ${emotionGuidance.recommended_story_rhythm || emotionGuidance.rhythm}.` : "",
        safetyIssues ? `Safety issues considered: ${safetyIssues}` : ""
      ].filter(Boolean).join(" ")
    };
  }
  const hero = editorialRewriteExtractHero(draft);
  const object = editorialRewriteExtractObject(draft);
  const relation = editorialRewriteExtractRelation(draft);
  const turn = editorialRewriteExtractTurn(draft);
  const emotion = draft.emotion || emotionGuidance?.ending_emotion || "surprise";
  const opening = editorialRewriteOpening({ hero, object, relation });
  const middle = [
    `${hero} had come to make peace, not to start another argument. She had even smoothed her coat in the hallway, telling herself that pride had already cost this family enough.`,
    `But the room did not feel like a place for peace. A spoon lay on the floor. Someone had forgotten to turn off the kettle. The chairs were pulled back as if everyone had stood up at once and then regretted it.`,
    `"Please," ${relation} said, voice low. "Not in front of everyone."`,
    `"That is what you always say," ${hero} answered. "And then everyone goes home with half the truth."`,
    `No one shouted after that. That made it worse. The silence moved from face to face until ${hero} understood that ${object} was not the problem. It was proof.`,
    `${relation} finally said what nobody had dared to say: ${turn}. The sentence was small, almost tired, but it changed the whole room.`,
    `${hero} wanted one clear villain. It would have been easier. Instead, she saw unpaid fear, old shame, and people who had confused silence with protection.`,
    `"Why did you let me hate the wrong person?" she asked.`,
    `${relation} rubbed both hands over the edge of the table. "Because I was afraid you would hate all of us."`,
    `That was the moment the anger stopped being simple. It did not disappear. It sat beside her like a second chair, heavy and real.`
  ];
  const endingEmotion = emotionGuidance?.ending_emotion || "relief";
  const ending = endingEmotion === "justice"
    ? `${hero} did not forgive them that night. She only placed ${object} in the middle of the table and said, "Tomorrow we start with the truth." For the first time, nobody argued.`
    : `${hero} did not forgive them that night. But before she left, she turned ${object} toward the light and said, "Next time, trust me before the truth becomes a wound." Nobody answered, but nobody looked away either.`;
  const fullStory = [
    opening,
    ...middle,
    ending
  ].join("\n\n");
  const title = draft.title && draft.title.length <= 90
    ? draft.title
    : `${hero} saw ${object}, and the family secret finally broke open`;
  const hook = opening;
  const improvementPlan = (review?.improvement_plan_json || []).slice(0, 6).join(" ");
  const safetyIssues = (safetyReview?.issues_json || []).slice(0, 4).map((item) => item.message || item).join(" ");
  return {
    title,
    hook,
    full_story: fullStory,
    moral: "Truth hurts less when people stop using silence as a shield.",
    rewrite_reason: [
      "Editorial rewrite based on AI Editorial Board plan.",
      improvementPlan ? `Plan: ${improvementPlan}` : "",
      styleGuidance?.opening_style ? `Style guidance: ${styleGuidance.opening_style}, ${styleGuidance.paragraph_rhythm}.` : "",
      emotionGuidance?.recommended_story_rhythm || emotionGuidance?.rhythm ? `Emotion guidance: ${emotionGuidance.recommended_story_rhythm || emotionGuidance.rhythm}.` : "",
      safetyIssues ? `Safety issues considered: ${safetyIssues}` : ""
    ].filter(Boolean).join(" ")
  };
}

function editorialRewriteCandidateText(candidate = {}) {
  return [candidate.title, candidate.hook, candidate.full_story, candidate.moral].filter(Boolean).join("\n\n");
}

function editorialRewriteSimilarityCheck(candidate = {}, original = {}) {
  const rootId = editorialRewriteRootId(original);
  const candidateText = editorialRewriteCandidateText(candidate);
  const sources = readGeneratedStories()
    .filter((item) => item.id !== original.id && item.id !== rootId && item.parent_draft_id !== rootId)
    .slice(0, 80)
    .map((item) => ({
      source_type: item.revision_type || "generated",
      source_reference: item.id,
      text: contentSafetyTextFromDraft(item)
    }));
  const best = contentSafetyMaxSimilarity(candidateText, sources);
  return {
    similarity_score: best.score,
    source_type: best.source_type,
    source_reference: best.source_reference,
    warning: best.score >= 38 ? "high_similarity_regenerated_once" : ""
  };
}

function editorialRewriteCandidateQuality(candidate = {}, similarity = {}) {
  const text = editorialRewriteCandidateText(candidate);
  const paragraphs = editorialParagraphs(text);
  const first = paragraphs[0] || "";
  const dialogueCount = (text.match(/"/g) || []).length;
  const emotionSignals = editorialCountPatterns(text, [/truth/i, /secret/i, /family/i, /betrayal/i, /shock/i, /hope/i, /relief/i, /forgive/i]);
  const hookSignals = editorialCountPatterns(first, [/\?/i, /"/i, /truth/i, /secret/i, /family/i, /name/i, /document/i]);
  const lengthScore = first.length >= 80 && first.length <= 360 ? 12 : first.length <= 520 ? 6 : 0;
  const paragraphScore = Math.min(18, paragraphs.length * 2);
  const dialogueScore = Math.min(16, dialogueCount * 2);
  const similarityPenalty = Math.max(0, Number(similarity.similarity_score || 0) - 32) * 1.8;
  return clampStyleScore(45 + hookSignals * 5 + emotionSignals * 2 + lengthScore + paragraphScore + dialogueScore - similarityPenalty);
}

function archiveScreen(draft) {
  const excluded = contentSafetyExcludedDraftIds(draft.id || "", draft);
  const sources = [
    ...readGeneratedStories().filter(row => !excluded.has(row.id)).map(row => ({ type: "draft", text: row.full_story })),
    ...readFacebookPosts().map(row => ({ type: "facebook", text: row.message })),
    ...readResearchStories().map(row => ({ type: "research", text: row.summary })),
    ...readStories().filter(row => !excluded.has(row.source_draft_id)).map(row => ({
      type: "website", text: row.website_text || row.facebook_text
    }))
  ];
  return screenArchive(draft.full_story, sources);
}

function proseFingerprint(draft) {
  return crypto.createHash("sha256").update(JSON.stringify([draft.title, draft.full_story])).digest("hex");
}

function readyForCopy(draft) {
  if (!draft?.story_quality?.ready) return false;
  const digest = draft.story_quality.text_digest;
  if (digest && digest !== proseFingerprint(draft)) return false;
  const stats = archiveScreen(draft);
  return !stats.copied_passage && !stats.similar_plot;
}

async function refreshStoryArchive() {
  if (!pgPool) return;
  const [posts, drafts, stories, research, safety] = await Promise.all([
    pgPool.query("select * from facebook_posts order by total_score desc, published_at desc"),
    pgPool.query("select * from generated_stories order by created_at desc"),
    pgPool.query("select * from stories order by created_at desc"),
    pgPool.query("select * from research_stories order by viral_score desc, similarity_score desc, created_at desc"),
    pgPool.query("select * from content_safety_reviews order by created_at desc")
  ]);
  Object.assign(storageCache, {
    facebookPosts: posts.rows, generatedStories: drafts.rows.map(normalizeGeneratedStoryRow),
    stories: stories.rows, researchStories: research.rows,
    contentSafetyReviews: safety.rows.map(normalizeContentSafetyReviewRow)
  });
}

function generatedStorySimilarityCheck(candidate = {}) {
  const candidateText = contentSafetyTextFromDraft(candidate);
  const sources = readGeneratedStories()
    .map((item) => ({
      source_type: item.revision_type || "generated",
      source_reference: item.id,
      text: contentSafetyTextFromDraft(item)
    }));
  const best = contentSafetyMaxSimilarity(candidateText, sources);
  return {
    similarity_score: best.score,
    source_type: best.source_type,
    source_reference: best.source_reference,
    warning: best.score >= 38 ? "generated_regenerated_for_originality" : ""
  };
}

function editorialRewriteDiversityForCandidate({ original, category, seed, revisionNumber, candidateIndex }) {
  const memory = narrativeBatchMemory();
  const hash = crypto.createHash("sha256").update(String(original.id || seed || "")).digest()[0];
  const frame = selectNarrativeFrame(
    hash + Number(revisionNumber || 0) + Number(candidateIndex || 0) * 3 + 1,
    "",
    memory
  );
  const baseProfile = storyCategoryProfile(category, `${seed}:rewrite:${candidateIndex}`);
  return buildNarrativeDiversityProfile({
    category,
    seed: `${seed}:rewrite:${candidateIndex}`,
    baseProfile: {
      ...baseProfile,
      turn: editorialRewriteExtractTurn(original),
      conflict: baseProfile.conflict || original.category || "a family betrayal comes into the open"
    },
    frame,
    batchMemory: memory
  });
}

async function updateGeneratedDraftRecord(id = "", patch = {}) {
  if (!id) return null;
  const updatedAt = new Date().toISOString();
  const updated = readGeneratedStories().map((item) => item.id === id
    ? { ...item, ...patch, updated_at: updatedAt }
    : item);
  await writeGeneratedStories(updated);
  return updated.find((item) => item.id === id) || null;
}

async function rewriteDraftFromEditorialReview(ref = "1", editorialReviewId = "", options = {}) {
  await refreshGeneratedStoriesFromDatabase();
  await refreshEditorialReviewsFromDatabase();
  const original = generatedDraftByRef(ref) || readGeneratedStories().find((item) => item.id === ref);
  if (!original) return { ok: false, code: "draft_not_found", message: "Generated draft not found." };
  const review = editorialReviewId
    ? readEditorialReviews().find((item) => item.id === editorialReviewId)
    : latestEditorialReviewForDraft(original.id);
  const editorialResult = review ? { ok: true, review } : await createEditorialReviewForDraft(original.id, { draft: original });
  const editorialReview = editorialResult.review || latestEditorialReviewForDraft(original.id);
  const originalSafety = latestContentSafetyReviewForDraft(original.id) || (await checkContentSafetyDraft(original.id, { draft: original })).review;
  const styleGuidance = await styleBrainGuidanceForGenerator();
  const emotionGuidance = await emotionEngineGuidanceForGenerator();
  const rootId = editorialRewriteRootId(original);
  const existingRevisions = readGeneratedStories().filter((item) => item.parent_draft_id === rootId);
  const revisionNumber = existingRevisions.length + 1;
  const previousScore = Number(editorialReview?.editorial_score || 0);
  const expectedScore = Math.min(100, Math.max(previousScore + 8, previousScore ? previousScore + 18 : 76));
  const candidateSeed = `${original.id}:${revisionNumber}:${Date.now()}`;
  let bestRewriteCandidate = null;
  for (let candidateIndex = 0; candidateIndex < narrativeDiversityProfiles.length; candidateIndex += 1) {
    const diversity = editorialRewriteDiversityForCandidate({
      original,
      category: original.category || "betrayal",
      seed: `${candidateSeed}:candidate:${candidateIndex}`,
      revisionNumber,
      candidateIndex
    });
    const candidate = buildEditorialRewriteText({
      draft: original,
      review: editorialReview,
      styleGuidance,
      emotionGuidance,
      safetyReview: originalSafety,
      diversity,
      language: options.language || original.language || "ru"
    });
    const similarity = {
      ...editorialRewriteSimilarityCheck(candidate, original),
      attempts: candidateIndex + 1,
      narrative_frame: diversity.frame_id
    };
    const candidateQuality = editorialRewriteCandidateQuality(candidate, similarity);
    const rank = similarity.similarity_score < 38
      ? candidateQuality
      : candidateQuality - 30 - Math.max(0, similarity.similarity_score - 38) * 2;
    const packed = { rewritten: candidate, similarity: { ...similarity, candidate_quality: candidateQuality, rank }, rank };
    if (
      !bestRewriteCandidate
      || rank > bestRewriteCandidate.rank
      || (rank === bestRewriteCandidate.rank && similarity.similarity_score < bestRewriteCandidate.similarity.similarity_score)
    ) {
      bestRewriteCandidate = packed;
    }
  }
  const rewritten = bestRewriteCandidate.rewritten;
  const similarityCheck = {
    ...bestRewriteCandidate.similarity,
    warning: bestRewriteCandidate.similarity.similarity_score >= 38
      ? "high_similarity_after_rewrite_retries"
      : bestRewriteCandidate.similarity.attempts > 1
        ? "regenerated_for_originality"
        : ""
  };
  const now = new Date().toISOString();
  const improvedDraft = {
    ...original,
    id: crypto.randomUUID(),
    title: rewritten.title,
    hook: rewritten.hook,
    full_story: rewritten.full_story,
    moral: rewritten.moral,
    why_it_should_work: [
      rewritten.rewrite_reason,
      `Previous editorial score: ${previousScore}/100.`,
      `Expected editorial score: ${expectedScore}/100.`,
      "Original draft was preserved; this is a separate editorial rewrite."
    ].join(" "),
    parent_draft_id: rootId,
    revision_type: "editorial_rewrite",
    revision_number: revisionNumber,
    rewrite_reason: rewritten.rewrite_reason,
    similarity_warning: similarityCheck.warning || "",
    pre_safety_similarity_score: similarityCheck.similarity_score,
    previous_editorial_score: previousScore,
    expected_editorial_score: expectedScore,
    language: String(options.language || original.language || "ru").toLowerCase().startsWith("ru") ? "ru" : (original.language || "en"),
    status: "needs_approval",
    approval_required: true,
    publish_allowed: false,
    created_at: now,
    updated_at: now
  };
  await writeGeneratedStories([improvedDraft, ...readGeneratedStories()]);
  await autoSyncProjectBrainV2({ sources: ["generated"], reason: "editorial_rewrite_created" });
  const styleProfile = await learnStyleBrainFromGeneratedStory(improvedDraft);
  const emotionTimeline = await learnEmotionTimelineFromGeneratedStory(improvedDraft);
  const contentSafety = await checkContentSafetyDraft(improvedDraft.id, { draft: improvedDraft });
  const editorial = await createEditorialReviewForDraft(improvedDraft.id, {
    draft: improvedDraft,
    contentSafetyReview: contentSafety.review || null
  });
  let finalDraft = {
    ...improvedDraft,
    final_editorial_score: Number(editorial.review?.editorial_score || 0),
    final_safety_recommendation: contentSafety.review?.recommendation || "pending"
  };
  if (contentSafety.review?.recommendation === "reject") {
    finalDraft = {
      ...finalDraft,
      status: "needs_more_work",
      updated_at: new Date().toISOString()
    };
  }
  finalDraft = await updateGeneratedDraftRecord(improvedDraft.id, finalDraft) || finalDraft;
  return {
    ok: true,
    module: "Editorial Rewriter v1",
    original_draft: original,
    improved_draft: finalDraft,
    revision_chain: await editorialRevisionChainAsync(finalDraft.id),
    style_profile: styleProfile || null,
    emotion_timeline: emotionTimeline || null,
    content_safety_review: contentSafety.review || null,
    editorial_review: editorial.review || null,
    score_before: previousScore,
    expected_editorial_score: expectedScore,
    score_after: editorial.review?.editorial_score || null,
    pre_safety_similarity: similarityCheck,
    safety: {
      original_overwritten: false,
      publishing_enabled: false,
      facebook_posting_enabled: false,
      content_safety_reused: true
    }
  };
}

async function improveDraftToReady(ref = "1") {
  await refreshGeneratedStoriesFromDatabase();
  await refreshEditorialReviewsFromDatabase();
  const currentDraft = generatedDraftByRef(ref || "1") || readGeneratedStories().find((item) => item.id === ref);
  if (!currentDraft) return { ok: false, code: "draft_not_found", message: "Generated draft not found." };
  let currentReview = latestEditorialReviewForDraft(currentDraft.id);
  if (!currentReview) {
    const reviewResult = await createEditorialReviewForDraft(currentDraft.id, { draft: currentDraft });
    currentReview = reviewResult.review;
  }
  const currentSafety = latestContentSafetyReviewForDraft(currentDraft.id) || (await checkContentSafetyDraft(currentDraft.id, { draft: currentDraft })).review;
  const currentScore = Number(currentReview?.editorial_score || 0);
  const currentSafetyRecommendation = currentSafety?.recommendation || "pending";
  if (currentScore >= 75 && currentSafetyRecommendation !== "reject") {
    const updatedCurrent = await updateGeneratedDraftRecord(currentDraft.id, {
      second_pass_used: Boolean(currentDraft.second_pass_used),
      final_editorial_score: currentScore,
      final_safety_recommendation: currentSafetyRecommendation
    });
    return {
      ok: true,
      module: "Editorial Auto-Pass v1",
      already_ready: true,
      original_draft: currentDraft,
      first_pass: null,
      second_pass: null,
      second_pass_used: false,
      final_draft: updatedCurrent || currentDraft,
      final_editorial_review: currentReview,
      final_content_safety_review: currentSafety,
      final_editorial_score: currentScore,
      final_safety_recommendation: currentSafetyRecommendation,
      reached_ready: true,
      safety: {
        original_overwritten: false,
        publishing_enabled: false,
        facebook_posting_enabled: false,
        content_safety_reused: true,
        max_extra_passes: 1
      }
    };
  }
  const firstPass = await rewriteDraftFromEditorialReview(ref || "1");
  if (!firstPass.ok) return firstPass;
  let finalPass = firstPass;
  let secondPass = null;
  let secondPassUsed = false;
  const firstScore = Number(firstPass.editorial_review?.editorial_score || 0);
  const firstSafety = firstPass.content_safety_review?.recommendation || "pending";
  if (firstScore < 75) {
    secondPassUsed = true;
    secondPass = await rewriteDraftFromEditorialReview(firstPass.improved_draft?.id || "1");
    if (secondPass.ok) {
      const finalScore = Number(secondPass.editorial_review?.editorial_score || 0);
      const finalSafety = secondPass.content_safety_review?.recommendation || "pending";
      const secondDraft = await updateGeneratedDraftRecord(secondPass.improved_draft.id, {
        revision_type: "editorial_second_pass",
        second_pass_used: true,
        final_editorial_score: finalScore,
        final_safety_recommendation: finalSafety,
        rewrite_reason: [
          "Editorial Auto-Pass v1 second pass.",
          secondPass.improved_draft.rewrite_reason || ""
        ].filter(Boolean).join(" ")
      });
      secondPass = {
        ...secondPass,
        improved_draft: secondDraft || secondPass.improved_draft
      };
      finalPass = secondPass;
    }
  } else {
    const updatedFirst = await updateGeneratedDraftRecord(firstPass.improved_draft.id, {
      second_pass_used: false,
      final_editorial_score: firstScore,
      final_safety_recommendation: firstSafety
    });
    finalPass = { ...firstPass, improved_draft: updatedFirst || firstPass.improved_draft };
  }
  const candidates = [
    {
      label: "current",
      draft: currentDraft,
      review: currentReview,
      safety: currentSafety,
      score: currentScore,
      safetyRecommendation: currentSafetyRecommendation
    },
    {
      label: "first_pass",
      draft: firstPass.improved_draft,
      review: firstPass.editorial_review,
      safety: firstPass.content_safety_review,
      score: Number(firstPass.editorial_review?.editorial_score || 0),
      safetyRecommendation: firstPass.content_safety_review?.recommendation || "pending"
    },
    ...(secondPass?.ok ? [{
      label: "second_pass",
      draft: secondPass.improved_draft,
      review: secondPass.editorial_review,
      safety: secondPass.content_safety_review,
      score: Number(secondPass.editorial_review?.editorial_score || 0),
      safetyRecommendation: secondPass.content_safety_review?.recommendation || "pending"
    }] : [])
  ].filter((item) => item.draft?.id);
  const bestCandidate = [...candidates].sort((a, b) => {
    const aSafe = a.safetyRecommendation !== "reject" ? 1 : 0;
    const bSafe = b.safetyRecommendation !== "reject" ? 1 : 0;
    return bSafe - aSafe || b.score - a.score;
  })[0];
  if (bestCandidate) {
    const updatedBest = await updateGeneratedDraftRecord(bestCandidate.draft.id, {
      second_pass_used: secondPassUsed && bestCandidate.label === "second_pass",
      final_editorial_score: bestCandidate.score,
      final_safety_recommendation: bestCandidate.safetyRecommendation
    });
    finalPass = {
      ...finalPass,
      improved_draft: updatedBest || bestCandidate.draft,
      editorial_review: bestCandidate.review,
      content_safety_review: bestCandidate.safety,
      best_candidate_label: bestCandidate.label
    };
  }
  const finalEditorialScore = Number(finalPass.editorial_review?.editorial_score || 0);
  const finalSafetyRecommendation = finalPass.content_safety_review?.recommendation || "pending";
  return {
    ok: true,
    module: "Editorial Auto-Pass v1",
    original_draft: firstPass.original_draft,
    first_pass: firstPass,
    second_pass: secondPass,
    second_pass_used: secondPassUsed,
    final_draft: finalPass.improved_draft,
    final_editorial_review: finalPass.editorial_review,
    final_content_safety_review: finalPass.content_safety_review,
    final_editorial_score: finalEditorialScore,
    final_safety_recommendation: finalSafetyRecommendation,
    best_candidate_label: finalPass.best_candidate_label || "first_pass",
    reached_ready: finalEditorialScore >= 75 && finalSafetyRecommendation !== "reject",
    safety: {
      original_overwritten: false,
      publishing_enabled: false,
      facebook_posting_enabled: false,
      content_safety_reused: true,
      max_extra_passes: 1
    }
  };
}

async function editorialReadinessStatus(ref = "1") {
  await refreshGeneratedStoriesFromDatabase();
  await refreshEditorialReviewsFromDatabase();
  const draft = generatedDraftByRef(ref || "1") || readGeneratedStories().find((item) => item.id === ref);
  if (!draft) return { ok: false, code: "draft_not_found", message: "Generated draft not found." };
  let versions = await editorialRevisionChainAsync(draft.id);
  if (!versions.length) versions = [draft];
  const details = [];
  for (const item of versions) {
    let review = latestEditorialReviewForDraft(item.id);
    if (!review) {
      const result = await createEditorialReviewForDraft(item.id, { draft: item });
      review = result.review;
    }
    const safety = latestContentSafetyReviewForDraft(item.id) || (await checkContentSafetyDraft(item.id, { draft: item })).review;
    details.push({
      id: item.id,
      title: item.title,
      revision_type: item.revision_type || "original",
      revision_number: Number(item.revision_number || 0),
      second_pass_used: Boolean(item.second_pass_used || item.revision_type === "editorial_second_pass"),
      editorial_score: Number(review?.editorial_score || 0),
      safety_recommendation: safety?.recommendation || "pending",
      readiness: review?.publication_readiness || "pending",
      status: item.status || "needs_approval"
    });
  }
  const final = details[details.length - 1] || null;
  const best = [...details].sort((a, b) => b.editorial_score - a.editorial_score)[0] || final;
  return {
    ok: true,
    module: "Editorial Auto-Pass v1",
    root_draft_id: versions[0]?.id || draft.id,
    current_ref: draft.id,
    final,
    best,
    versions: details,
    reached_ready: Boolean(best && best.editorial_score >= 75 && best.safety_recommendation !== "reject"),
    second_pass_used: details.some((item) => item.second_pass_used),
    publish_allowed: false,
    safety: {
      original_overwritten: false,
      publishing_enabled: false,
      facebook_posting_enabled: false
    }
  };
}

function buildEditorialRewriterDashboardData() {
  const rewrites = editorialLatestRewrites(100);
  const rewriteRows = rewrites.map((draft) => {
    const review = latestEditorialReviewForDraft(draft.id);
    return {
      id: draft.id,
      title: draft.title,
      parent_draft_id: draft.parent_draft_id,
      revision_number: Number(draft.revision_number || 0),
      status: draft.status,
      previous_editorial_score: Number(draft.previous_editorial_score || 0),
      expected_editorial_score: Number(draft.expected_editorial_score || 0),
      actual_editorial_score: Number(review?.editorial_score || 0),
      publication_readiness: review?.publication_readiness || "pending",
      created_at: draft.created_at
    };
  });
  const parentIds = new Set(rewrites.map((item) => item.parent_draft_id).filter(Boolean));
  const allDraftRows = readGeneratedStories().map((draft) => {
    const review = latestEditorialReviewForDraft(draft.id);
    const safety = latestContentSafetyReviewForDraft(draft.id);
    return {
      id: draft.id,
      title: draft.title,
      revision_type: draft.revision_type || "original",
      second_pass_used: Boolean(draft.second_pass_used || draft.revision_type === "editorial_second_pass"),
      editorial_score: Number(review?.editorial_score || draft.final_editorial_score || 0),
      safety_recommendation: safety?.recommendation || draft.final_safety_recommendation || "pending",
      status: draft.status || "needs_approval",
      created_at: draft.created_at
    };
  });
  const draftsBelow75 = allDraftRows
    .filter((item) => item.editorial_score > 0 && item.editorial_score < 75)
    .slice(0, 20);
  const secondPassRows = allDraftRows
    .filter((item) => item.second_pass_used)
    .slice(0, 20);
  const readyAfterSecondPass = secondPassRows
    .filter((item) => item.editorial_score >= 75 && item.safety_recommendation !== "reject");
  const stillNeedsWork = allDraftRows
    .filter((item) => item.editorial_score > 0 && (item.editorial_score < 75 || item.safety_recommendation === "reject"))
    .slice(0, 20);
  return {
    ok: true,
    module: "Editorial Rewriter v1",
    rewrites_count: rewrites.length,
    drafts_improved: parentIds.size,
    auto_pass: {
      module: "Editorial Auto-Pass v1",
      drafts_below_75: draftsBelow75,
      second_pass_used: secondPassRows,
      ready_after_second_pass: readyAfterSecondPass,
      still_needs_work: stillNeedsWork,
      safety: {
        max_extra_passes: 1,
        publishing_enabled: false,
        facebook_posting_enabled: false,
        thresholds_lowered: false
      }
    },
    latest_rewrites: rewriteRows.slice(0, 20),
    revision_chains: [...parentIds].slice(0, 8).map((parentId) => ({
      parent_draft_id: parentId,
      revisions: readGeneratedStories()
        .filter((item) => item.id === parentId || item.parent_draft_id === parentId)
        .sort((a, b) => Number(a.revision_number || 0) - Number(b.revision_number || 0))
        .map((item) => ({
          id: item.id,
          title: item.title,
          revision_type: item.revision_type || "original",
          revision_number: Number(item.revision_number || 0),
          status: item.status
        }))
    })),
    safety: {
      original_overwritten: false,
      publishing_enabled: false,
      facebook_posting_enabled: false
    }
  };
}

function mergeStoryDna(existing = [], incoming = []) {
  const byReference = new Map();
  for (const item of existing) {
    if (item?.source_reference) byReference.set(item.source_reference, item);
  }
  for (const item of incoming) {
    if (!item?.source_reference) continue;
    const previous = byReference.get(item.source_reference);
    const previousMetrics = previous?.structure_analysis?.source_metrics || null;
    const nextMetrics = item?.structure_analysis?.source_metrics || null;
    const previousHistory = Array.isArray(previous?.structure_analysis?.metrics_history)
      ? previous.structure_analysis.metrics_history
      : [];
    const metricsChanged = previousMetrics && nextMetrics
      ? JSON.stringify(previousMetrics) !== JSON.stringify(nextMetrics)
      : Boolean(nextMetrics && !previousMetrics);
    const metricsHistory = metricsChanged
      ? [...previousHistory, { captured_at: new Date().toISOString(), ...(nextMetrics || {}) }].slice(-20)
      : previousHistory;
    byReference.set(item.source_reference, {
      ...(previous || {}),
      ...item,
      structure_analysis: {
        ...(previous?.structure_analysis || {}),
        ...(item.structure_analysis || {}),
        ...(metricsHistory.length ? { metrics_history: metricsHistory } : {})
      },
      created_at: previous?.created_at || item.created_at || new Date().toISOString()
    });
  }
  return [...byReference.values()]
    .sort((a, b) => Number(b.viral_score || 0) - Number(a.viral_score || 0) || new Date(b.created_at || 0) - new Date(a.created_at || 0));
}

function weightedDnaStats(items = [], key) {
  const groups = new Map();
  for (const item of items) {
    const name = item[key] || "unknown";
    const current = groups.get(name) || { name, count: 0, total_score: 0, viral_score: 0, engagement_score: 0 };
    current.count += 1;
    const viralScore = Math.max(0, Math.min(100, Number(item.viral_score || 0)));
    const engagementScore = Math.max(0, Math.min(100, Number(item.engagement_score || 0)));
    current.total_score += viralScore + engagementScore;
    current.viral_score += viralScore;
    current.engagement_score += engagementScore;
    groups.set(name, current);
  }
  return [...groups.values()]
    .map((item) => ({
      ...item,
      avg_score: item.count ? Math.round(item.total_score / item.count / 2) : 0,
      avg_viral_score: item.count ? Math.round(item.viral_score / item.count) : 0,
      avg_engagement_score: item.count ? Math.round(item.engagement_score / item.count) : 0
    }))
    .sort((a, b) => b.avg_score - a.avg_score || b.count - a.count);
}

function storyDnaStructureName(item = {}) {
  return [
    item.hook_type || "hook",
    item.conflict_type || "conflict",
    item.twist_type || "twist",
    item.ending_type || "ending"
  ].join(" -> ");
}

function buildStoryDnaStatistics(items = readStoryDna()) {
  const safeItems = Array.isArray(items) ? items : [];
  const topEmotions = weightedDnaStats(safeItems, "emotion").slice(0, 8);
  const topHooks = weightedDnaStats(safeItems, "hook_type").slice(0, 8);
  const topEndings = weightedDnaStats(safeItems, "ending_type").slice(0, 8);
  const topConflicts = weightedDnaStats(safeItems, "conflict_type").slice(0, 8);
  const trendingTopics = weightedDnaStats(safeItems, "main_theme").slice(0, 8);
  const rhythmAnalysis = countBy(safeItems, (item) => item.structure_analysis?.story_rhythm || "unknown").slice(0, 8);
  const successfulStructures = weightedDnaStats(safeItems.map((item) => ({
    ...item,
    structure_key: storyDnaStructureName(item)
  })), "structure_key").slice(0, 8);
  const averageOriginality = safeItems.length ? Math.round(safeItems.reduce((sum, item) => sum + Number(item.originality_score || 0), 0) / safeItems.length) : 0;
  const facebookItems = safeItems.filter((item) => item.source_type === "facebook");
  const measuredFacebookItems = facebookItems.filter((item) => {
    const metrics = item.structure_analysis?.source_metrics || {};
    return ["likes_count", "comments_count", "shares_count", "link_clicks_count", "total_score"]
      .some((key) => Number(metrics[key] || 0) > 0);
  });
  const websiteSignalCount = readWebsiteEvents().length;
  const sourceTypesCount = new Set(safeItems.map((item) => item.source_type).filter(Boolean)).size;
  const confidenceScore = Math.min(100, Math.round(
    Math.min(20, safeItems.length / 10) +
    Math.min(40, facebookItems.length * 0.4) +
    Math.min(20, measuredFacebookItems.length * 0.4) +
    Math.min(15, websiteSignalCount * 0.5) +
    Math.min(5, sourceTypesCount)
  ));
  return {
    module: "Project Brain v2 Core",
    story_dna_count: safeItems.length,
    top_emotions: topEmotions,
    top_hooks: topHooks,
    top_endings: topEndings,
    top_conflicts: topConflicts,
    trending_topics: trendingTopics,
    story_rhythm_analysis: rhythmAnalysis,
    most_successful_structures: successfulStructures,
    brain_confidence_score: confidenceScore,
    confidence_evidence: {
      facebook_dna_count: facebookItems.length,
      measured_facebook_dna_count: measuredFacebookItems.length,
      website_events_count: websiteSignalCount,
      source_types_count: sourceTypesCount,
      note: websiteSignalCount
        ? "Confidence includes own Facebook performance and tracked website events."
        : "Website conversion data is not available yet, so confidence is limited to content and engagement signals."
    },
    brain_memory: {
      worked: successfulStructures.slice(0, 5).map((item) => item.name),
      failed: safeItems.filter((item) => Number(item.viral_score || 0) < 35).slice(0, 5).map(storyDnaStructureName),
      audience_prefers: [
        topEmotions[0]?.name,
        topHooks[0]?.name,
        topConflicts[0]?.name,
        trendingTopics[0]?.name
      ].filter(Boolean),
      avoid: [
        "copying full copyrighted text",
        "reusing competitor characters or endings",
        "saving raw scraped story content",
        "publishing without explicit approval"
      ]
    },
    safety: {
      stores_full_copyrighted_text: false,
      stores_patterns_only: true,
      publishing_enabled: false,
      generation_changed: false
    },
    updated_at: new Date().toISOString()
  };
}

async function saveStoryDnaPatterns(incoming = [], sourceLabel = "mixed") {
  if (!incoming.length) {
    const stats = buildStoryDnaStatistics(readStoryDna());
    return {
      ok: true,
      module: "Project Brain v2 Core",
      source: sourceLabel,
      imported: 0,
      story_dna_count: stats.story_dna_count,
      statistics: stats
    };
  }
  const merged = mergeStoryDna(readStoryDna(), incoming);
  await writeStoryDna(merged);
  const stats = buildStoryDnaStatistics(merged);
  const brain = readProjectBrain();
  const currentResearch = brain.internet_research && typeof brain.internet_research === "object" ? brain.internet_research : {};
  brain.internet_research = {
    ...currentResearch,
    project_brain_v2: stats
  };
  brain.data_quality = {
    ...(brain.data_quality || {}),
    project_brain_v2: {
      status: merged.length ? "active" : "needs_data",
      story_dna_count: merged.length,
      stores_full_text: false,
      updated_at: stats.updated_at
    }
  };
  brain.updated_at = new Date().toISOString();
  await writeProjectBrain(brain);
  return {
    ok: true,
    module: "Project Brain v2 Core",
    source: sourceLabel,
    imported: incoming.length,
    story_dna_count: merged.length,
    statistics: stats
  };
}

async function learnStoryDnaFromResearchStories(stories = readResearchStories()) {
  const incoming = stories
    .map(storyDnaFromResearchStory)
    .filter(Boolean);
  const result = await saveStoryDnaPatterns(incoming, "research");
  return result.statistics;
}

async function importFacebookPostsToStoryDna(options = {}) {
  const posts = readFacebookPosts();
  const maxScore = Math.max(1, ...posts.map((post) => Number(post.total_score || 0)));
  const incoming = posts
    .map((post) => storyDnaFromFacebookPost(post, maxScore))
    .filter(Boolean);
  const result = await saveStoryDnaPatterns(incoming, "facebook");
  if (!options.skipBrainUpdate) {
    await updateProjectBrain();
    await recordProjectBrainV2Learning({
      reason: options.reason || "manual_facebook_import",
      sources: ["facebook"],
      imported_facebook_posts: incoming.length
    });
  }
  return {
    ...result,
    source_posts: posts.length,
    imported_facebook_posts: incoming.length,
    safety: {
      stores_full_text: false,
      stores_structure_and_stats_only: true,
      publishing_enabled: false
    }
  };
}

async function importGeneratedStoriesToStoryDna(options = {}) {
  const stories = readGeneratedStories();
  const incoming = stories
    .map(storyDnaFromGeneratedStory)
    .filter(Boolean);
  const result = await saveStoryDnaPatterns(incoming, "generated");
  if (!options.skipBrainUpdate) {
    await updateProjectBrain();
    await recordProjectBrainV2Learning({
      reason: options.reason || "manual_generated_import",
      sources: ["generated"],
      imported_generated_stories: incoming.length
    });
  }
  return {
    ...result,
    source_generated_stories: stories.length,
    imported_generated_stories: incoming.length,
    safety: {
      stores_full_text: false,
      stores_structure_only: true,
      publishing_enabled: false
    }
  };
}

function lowestUsefulDnaStats(items = [], key) {
  return weightedDnaStats(items, key)
    .filter((item) => item.count >= 3 && Number(item.avg_score || 0) < 35 && item.name !== "unknown")
    .sort((a, b) => a.avg_score - b.avg_score || b.count - a.count)
    .slice(0, 6);
}

function buildProjectBrainV2Recommendations() {
  const dnaItems = readStoryDna().length ? readStoryDna() : readResearchStories().map(storyDnaFromResearchStory).filter(Boolean);
  const currentFacebookPosts = readFacebookPosts();
  const currentFacebookReferences = new Set(currentFacebookPosts.map((post) =>
    `facebook:${post.facebook_post_id || post.id || ""}`
  ));
  const facebookEvidence = dnaItems.filter((item) =>
    item.source_type === "facebook" && currentFacebookReferences.has(item.source_reference)
  );
  const researchEvidence = dnaItems.filter((item) => item.source_type !== "generated");
  const recommendationItems = facebookEvidence.length >= 10
    ? facebookEvidence
    : (researchEvidence.length ? researchEvidence : dnaItems);
  const stats = buildStoryDnaStatistics(dnaItems);
  const recommendationStats = buildStoryDnaStatistics(recommendationItems);
  const lengthStats = weightedDnaStats(recommendationItems, "story_length").slice(0, 6);
  const measuredFacebookPosts = currentFacebookPosts.filter((post) =>
    Number(post.total_score || 0) > 0
    || Number(post.likes_count || 0) > 0
    || Number(post.comments_count || 0) > 0
    || Number(post.shares_count || 0) > 0
    || Number(post.link_clicks_count || 0) > 0
    || Number(post.reach_count || 0) > 0
  );
  const minimumMeasuredPosts = Math.min(10, Math.max(3, Math.ceil(currentFacebookPosts.length * 0.01)));
  const hasMeasuredFacebookEngagement = measuredFacebookPosts.length >= minimumMeasuredPosts;
  const avoidTopics = hasMeasuredFacebookEngagement
    ? lowestUsefulDnaStats(facebookEvidence, "main_theme")
    : [];
  const bestEmotion = recommendationStats.top_emotions[0]?.name || "hope";
  const bestHook = recommendationStats.top_hooks[0]?.name || "hidden truth hook";
  const bestLength = lengthStats[0]?.name || "medium";
  const bestConflict = recommendationStats.top_conflicts[0]?.name || "family moral conflict";
  const bestEnding = recommendationStats.top_endings[0]?.name || "moral emotional ending";
  const bestTopic = recommendationStats.trending_topics[0]?.name || "family conflict";
  const fragmentRecommendation = buildFacebookFragmentRecommendation();
  const suggested = {
    theme: bestTopic,
    emotion: bestEmotion,
    hook_type: bestHook,
    conflict_type: bestConflict,
    ending_type: bestEnding,
    story_length: bestLength,
    format: `${bestHook} -> ${bestConflict} -> ${bestEnding}`
  };
  return {
    ok: true,
    module: "Project Brain v2 Recommendations",
    dna_count: stats.story_dna_count,
    confidence_score: stats.brain_confidence_score,
    evidence_source: facebookEvidence.length >= 10 ? "own_facebook_posts" : (researchEvidence.length ? "public_research_patterns" : "generated_hypotheses"),
    best_emotions: recommendationStats.top_emotions.slice(0, 5),
    best_hook_types: recommendationStats.top_hooks.slice(0, 5),
    best_story_length: lengthStats[0] || null,
    facebook_fragment: fragmentRecommendation,
    avoid_topics: avoidTopics,
    avoid_topics_status: hasMeasuredFacebookEngagement ? "measured" : "unavailable_without_engagement_metrics",
    facebook_engagement_coverage: {
      posts_loaded: currentFacebookPosts.length,
      posts_with_measured_engagement: measuredFacebookPosts.length,
      minimum_required: minimumMeasuredPosts,
      status: hasMeasuredFacebookEngagement ? "sufficient" : "insufficient"
    },
    suggested_next_story_type: suggested,
    reason_why: stats.story_dna_count
      ? `Based on ${stats.story_dna_count} Story DNA patterns; decision signals come from ${facebookEvidence.length >= 10 ? `${facebookEvidence.length} own Facebook posts` : "available public research patterns"}. Strongest signals: emotion "${bestEmotion}", hook "${bestHook}", conflict "${bestConflict}", length "${bestLength}".`
      : "Not enough Story DNA yet. Import Facebook posts, generated stories, or run Internet Research first.",
    safety: {
      stores_full_copyrighted_text: false,
      publishing_enabled: false,
      auto_posting_enabled: false
    },
    updated_at: new Date().toISOString()
  };
}

function imagePromptVisualPattern(item = {}) {
  const prompt = `${item.prompt || ""} ${item.style || ""}`.toLowerCase();
  const visual = item.visual_analysis || {};
  const composition = /close-up|close up|portrait|eyes/i.test(prompt)
    ? "emotional close-up"
    : /cover|thumbnail|facebook/i.test(prompt)
      ? "facebook cover composition"
      : /horizontal|16:9|wide/i.test(prompt)
        ? "wide story frame"
        : "documentary scene";
  const cameraAngle = /35mm/i.test(prompt)
    ? "35mm documentary lens"
    : /shallow|depth/i.test(prompt)
      ? "shallow depth portrait"
      : "natural eye-level camera";
  const lighting = /warm|kitchen/i.test(prompt)
    ? "warm interior light"
    : /window|natural/i.test(prompt)
      ? "natural window light"
      : "realistic household light";
  return {
    id: item.id,
    draft_id: item.draft_id || item.generated_story_id || "",
    story_title: item.story_title || "",
    visual_emotion: visual.emotion || detectResearchEmotion(prompt, ""),
    composition,
    camera_angle: cameraAngle,
    lighting,
    image_style: item.style || "story_prompt",
    status: item.status || "",
    approved_at: item.updated_at || item.created_at || new Date().toISOString()
  };
}

function buildApprovedImagePromptMemory() {
  const approved = readImageQueue()
    .filter((item) => item.status === "approved")
    .map(imagePromptVisualPattern);
  return {
    approved_count: approved.length,
    visual_patterns: approved.slice(0, 50),
    top_visual_emotions: countBy(approved, (item) => item.visual_emotion).slice(0, 8),
    top_compositions: countBy(approved, (item) => item.composition).slice(0, 8),
    top_camera_angles: countBy(approved, (item) => item.camera_angle).slice(0, 8),
    top_lighting: countBy(approved, (item) => item.lighting).slice(0, 8),
    top_image_styles: countBy(approved, (item) => item.image_style).slice(0, 8),
    updated_at: new Date().toISOString()
  };
}

function buildApprovedScheduleMemory() {
  const approved = readScheduledPosts().filter((item) => item.status === "approved");
  const enriched = approved.map((item) => {
    const date = new Date(item.scheduled_time || item.created_at || Date.now());
    return {
      id: item.id,
      draft_id: item.draft_id,
      hour: String(date.getHours()).padStart(2, "0") + ":00",
      weekday: date.toLocaleDateString("en-US", { weekday: "long" }),
      sequence: item.rhythm_step || item.theme || "mixed",
      theme: item.theme || "",
      emotion: item.emotion || "",
      scheduled_time: item.scheduled_time
    };
  });
  return {
    approved_count: enriched.length,
    best_publish_hours: countBy(enriched, (item) => item.hour).slice(0, 8),
    best_weekdays: countBy(enriched, (item) => item.weekday).slice(0, 7),
    best_sequences: countBy(enriched, (item) => item.sequence).slice(0, 8),
    latest_schedule_patterns: enriched.slice(0, 50),
    updated_at: new Date().toISOString()
  };
}

function buildPermanentBrainMemory(stats = buildStoryDnaStatistics(readStoryDna()), recommendations = buildProjectBrainV2Recommendations(), history = []) {
  const previous = history[history.length - 2] || null;
  const latest = history[history.length - 1] || null;
  const confidenceChange = previous && latest ? Number(latest.confidence_score || 0) - Number(previous.confidence_score || 0) : 0;
  const month = new Date().toLocaleDateString("en-US", { month: "long" });
  return {
    what_works: stats.most_successful_structures.slice(0, 5).map((item) => ({
      pattern: item.name,
      avg_score: item.avg_score,
      count: item.count
    })),
    what_stopped_working: stats.brain_memory.failed.slice(0, 5),
    audience_preference_changes: confidenceChange
      ? [`Brain confidence changed by ${confidenceChange} points since previous sync.`]
      : ["Not enough sync history for preference change detection yet."],
    emerging_trends: stats.trending_topics.slice(0, 5).map((item) => item.name),
    seasonal_themes: [
      `${month}: family memories, reunions, household conflict, second chances`,
      "Evening posts: emotional reveals and continuation links",
      "Weekend posts: family dilemmas and moral endings"
    ],
    avoid: recommendations.avoid_topics.length
      ? recommendations.avoid_topics.map((item) => item.name)
      : stats.brain_memory.avoid,
    updated_at: new Date().toISOString()
  };
}

async function recordProjectBrainV2Learning(event = {}) {
  const brain = readProjectBrain();
  const currentResearch = brain.internet_research && typeof brain.internet_research === "object" ? brain.internet_research : {};
  const previousAuto = currentResearch.project_brain_v2_auto || {};
  const stats = buildStoryDnaStatistics(readStoryDna());
  const recommendations = buildProjectBrainV2Recommendations();
  const now = new Date().toISOString();
  const sources = Array.isArray(event.sources) ? event.sources : [event.source || "mixed"].filter(Boolean);
  const previousHistory = Array.isArray(previousAuto.history) ? previousAuto.history : [];
  const historyEntry = {
    at: now,
    reason: event.reason || "auto_sync",
    sources,
    story_dna_count: stats.story_dna_count,
    confidence_score: stats.brain_confidence_score,
    imported_facebook_posts: Number(event.imported_facebook_posts || 0),
    imported_generated_stories: Number(event.imported_generated_stories || 0),
    imported_research_stories: Number(event.imported_research_stories || 0),
    approved_image_prompts: Number(event.approved_image_prompts || 0),
    approved_schedule_items: Number(event.approved_schedule_items || 0)
  };
  const history = [...previousHistory, historyEntry].slice(-80);
  const visualMemory = buildApprovedImagePromptMemory();
  const scheduleMemory = buildApprovedScheduleMemory();
  const autoState = {
    status: "active",
    automatic_sync_enabled: true,
    last_learning_time: now,
    last_facebook_sync: sources.includes("facebook") ? now : previousAuto.last_facebook_sync || null,
    last_research_sync: sources.includes("research") ? now : previousAuto.last_research_sync || null,
    last_story_sync: sources.includes("generated") ? now : previousAuto.last_story_sync || null,
    last_image_sync: sources.includes("images") ? now : previousAuto.last_image_sync || null,
    last_schedule_sync: sources.includes("schedules") ? now : previousAuto.last_schedule_sync || null,
    history,
    brain_growth_graph: history.map((item) => ({ at: item.at, confidence_score: item.confidence_score })),
    dna_growth_graph: history.map((item) => ({ at: item.at, story_dna_count: item.story_dna_count })),
    confidence_history: history.map((item) => ({ at: item.at, confidence_score: item.confidence_score, reason: item.reason })),
    visual_memory: visualMemory,
    schedule_memory: scheduleMemory,
    recommendations,
    permanent_memory: buildPermanentBrainMemory(stats, recommendations, history),
    safety: {
      stores_full_copyrighted_text: false,
      publishing_enabled: false,
      facebook_posting_enabled: false
    }
  };
  brain.internet_research = {
    ...currentResearch,
    project_brain_v2: stats,
    project_brain_v2_auto: autoState
  };
  brain.recommendations = [
    `Project Brain v2: next story ${recommendations.suggested_next_story_type.theme}, ${recommendations.suggested_next_story_type.emotion}, ${recommendations.suggested_next_story_type.hook_type}.`,
    ...(brain.recommendations || []).slice(0, 9)
  ];
  brain.data_quality = {
    ...(brain.data_quality || {}),
    project_brain_v2_auto: {
      status: "active",
      automatic_sync_enabled: true,
      last_learning_time: now,
      story_dna_count: stats.story_dna_count,
      confidence_score: stats.brain_confidence_score
    }
  };
  brain.updated_at = now;
  await writeProjectBrain(brain);
  return autoState;
}

async function autoSyncProjectBrainV2(options = {}) {
  const sources = new Set(options.sources || []);
  if (options.facebook) sources.add("facebook");
  if (options.generated) sources.add("generated");
  if (options.research) sources.add("research");
  if (options.images) sources.add("images");
  if (options.schedules) sources.add("schedules");
  if (!sources.size) sources.add("research");
  const summary = {
    ok: true,
    module: "Project Brain v2 Auto Sync",
    reason: options.reason || "auto_sync",
    sources: [...sources],
    imported_facebook_posts: 0,
    imported_generated_stories: 0,
    imported_research_stories: 0,
    approved_image_prompts: buildApprovedImagePromptMemory().approved_count,
    approved_schedule_items: buildApprovedScheduleMemory().approved_count
  };
  if (sources.has("research")) {
    const incoming = readResearchStories().map(storyDnaFromResearchStory).filter(Boolean);
    const result = await saveStoryDnaPatterns(incoming, "research");
    summary.imported_research_stories = result.imported || 0;
  }
  if (sources.has("facebook")) {
    const result = await importFacebookPostsToStoryDna({ skipBrainUpdate: true, reason: options.reason || "auto_facebook_sync" });
    summary.imported_facebook_posts = result.imported_facebook_posts || 0;
  }
  if (sources.has("generated")) {
    const result = await importGeneratedStoriesToStoryDna({ skipBrainUpdate: true, reason: options.reason || "auto_generated_sync" });
    summary.imported_generated_stories = result.imported_generated_stories || 0;
  }
  const brain = await updateProjectBrain();
  const autoState = await recordProjectBrainV2Learning(summary);
  return {
    ...summary,
    story_dna_count: autoState.recommendations?.dna_count || buildStoryDnaStatistics(readStoryDna()).story_dna_count,
    confidence_score: autoState.recommendations?.confidence_score || buildStoryDnaStatistics(readStoryDna()).brain_confidence_score,
    last_learning_time: autoState.last_learning_time,
    project_brain_updated_at: brain.updated_at,
    safety: {
      stores_full_copyrighted_text: false,
      publishing_enabled: false,
      facebook_posting_enabled: false
    }
  };
}

async function refreshProjectBrainV2Expansion() {
  const sync = await autoSyncProjectBrainV2({
    sources: ["research", "facebook", "generated", "images", "schedules"],
    reason: "forced_full_sync"
  });
  const recommendations = buildProjectBrainV2Recommendations();
  return {
    ok: true,
    module: "Project Brain v2 Auto Sync",
    research_imported: sync.imported_research_stories || 0,
    facebook_imported: sync.imported_facebook_posts || 0,
    generated_imported: sync.imported_generated_stories || 0,
    story_dna_count: recommendations.dna_count,
    confidence_score: recommendations.confidence_score,
    recommendations,
    automatic_sync_enabled: true,
    last_learning_time: sync.last_learning_time,
    project_brain_updated_at: sync.project_brain_updated_at,
    safety: {
      stores_full_text: false,
      publishing_enabled: false,
      auto_posting_enabled: false
    }
  };
}

function weightedGroup(posts, keyFn) {
  const groups = new Map();
  for (const post of posts) {
    const key = keyFn(post) || "unknown";
    const list = groups.get(key) || [];
    list.push(post);
    groups.set(key, list);
  }
  return [...groups.entries()].map(([name, items]) => {
    const best = [...items].sort((a, b) => Number(b.total_score || 0) - Number(a.total_score || 0))[0];
    return {
      name,
      posts_count: items.length,
      avg_likes: metricAverage(items, "likes_count"),
      avg_comments: metricAverage(items, "comments_count"),
      avg_shares: metricAverage(items, "shares_count"),
      avg_clicks: metricAverage(items, "link_clicks_count"),
      avg_score: metricAverage(items, "total_score"),
      sample_hook: storyHook(best?.message || "")
    };
  }).sort((a, b) => b.avg_score - a.avg_score || b.posts_count - a.posts_count);
}

function buildAIPageAnalysis() {
  const posts = readFacebookPosts().map((post) => {
    const analysis = enrichFacebookPostAnalysis(post);
    const enriched = { ...post, ...analysis };
    return {
      ...enriched,
      hook: storyHook(post.message || ""),
      hook_pattern: hookPattern(post.message || ""),
      format: storyFormatFromPost(enriched)
    };
  });
  const bestThemes = weightedGroup(posts, (post) => post.detected_topic).slice(0, 8);
  const bestEmotions = weightedGroup(posts, (post) => post.detected_emotion).slice(0, 8);
  const bestHooks = weightedGroup(posts, (post) => post.hook_pattern).slice(0, 8);
  const bestFormats = weightedGroup(posts, (post) => post.format).slice(0, 8);
  const topPosts = [...posts].sort((a, b) => Number(b.total_score || 0) - Number(a.total_score || 0)).slice(0, 10);
  return {
    ok: true,
    module: "AI Page Analyzer",
    generated_at: new Date().toISOString(),
    posts_analyzed: posts.length,
    data_source: posts.length ? "stored_facebook_posts" : "no_posts_loaded",
    best_themes: bestThemes,
    best_emotions: bestEmotions,
    best_hooks: bestHooks,
    best_formats: bestFormats,
    best_times: groupStats(posts, (post) => post.published_at ? timeBucket(post.published_at) : "unknown").slice(0, 6),
    top_posts: topPosts.map((post) => ({
      facebook_post_id: post.facebook_post_id,
      published_at: post.published_at,
      topic: post.detected_topic,
      emotion: post.detected_emotion,
      hook: post.hook,
      format: post.format,
      total_score: Number(post.total_score || 0),
      permalink_url: post.permalink_url || ""
    })),
    recommendations: posts.length ? [
      `Use theme "${bestThemes[0]?.name || "family"}" as the next priority.`,
      `Use emotion "${bestEmotions[0]?.name || "hope"}" in the first 2 lines.`,
      `Best hook pattern now: "${bestHooks[0]?.name || "hidden truth hook"}".`,
      `Best format now: "${bestFormats[0]?.name || "medium post with image"}".`
    ] : [
      "Load Facebook Page posts first. Until then, AI Page Analyzer can only use demo assumptions.",
      "Safe starting hypothesis: family conflict, hidden truth, realistic image, evening post."
    ],
    safety: {
      publish_allowed: false,
      approval_required: true,
      token_values_returned: false
    }
  };
}

function htmlDecode(value = "") {
  return String(value)
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, "\"")
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/<[^>]*>/g, "")
    .trim();
}

function cleanResearchUrl(rawUrl = "") {
  let url = htmlDecode(rawUrl);
  if (url.startsWith("//")) url = `https:${url}`;
  try {
    const parsed = new URL(url);
    const redirected = parsed.searchParams.get("uddg");
    return redirected ? decodeURIComponent(redirected) : parsed.href;
  } catch {
    return url;
  }
}

function normalizeResearchCategory(category = "") {
  const clean = String(category || "").trim().toLowerCase().replace(/[-_]+/g, " ");
  const categoriesRu = { "семья": "family conflict", "наследство": "inheritance", "измена": "betrayal", "любовь": "love",
    "мать и дочь": "family conflict", "теща и зять": "family conflict", "тёща и зять": "family conflict", "свекровь": "mother in law" };
  if (Object.hasOwn(categoriesRu, clean)) return categoriesRu[clean];
  return researchCategories.includes(clean) ? clean : "family conflict";
}

function researchKeywordsForCategory(category) {
  const map = {
    betrayal: ["betrayal", "affair", "cheating", "secret", "trust", "marriage"],
    "mother in law": ["mother-in-law", "daughter-in-law", "family pressure", "kitchen", "conflict"],
    inheritance: ["inheritance", "will", "house", "apartment", "money", "family secret"],
    love: ["love", "reunion", "marriage", "second chance", "letter"],
    war: ["war", "loss", "separation", "return", "memory", "sacrifice"],
    "poverty to wealth": ["poverty", "rich", "success", "humiliation", "turnaround"],
    "unexpected ending": ["twist", "secret", "unexpected", "truth", "reveal"],
    "family conflict": ["family", "mother", "son", "daughter", "argument", "silence"],
    kindness: ["kindness", "help", "stranger", "gratitude", "hope"],
    revenge: ["revenge", "justice", "truth", "payback", "betrayal"]
  };
  return map[normalizeResearchCategory(category)] || map["family conflict"];
}

function detectResearchEmotion(text = "", category = "") {
  const lower = `${text} ${category}`.toLowerCase();
  const rules = [
    ["betrayal", /betray|cheat|affair|secret|lied|измен|предал/i],
    ["anger", /revenge|payback|justice|furious|rage|злость|мест/i],
    ["hope", /kindness|help|saved|reunion|second chance|надеж|помог/i],
    ["sadness", /war|loss|died|alone|poverty|tears|грусть|потер/i],
    ["surprise", /unexpected|twist|truth|revealed|found|secret|вдруг|правд/i],
    ["family warmth", /mother|father|son|daughter|family|love|мать|отец|сын|дочь|сем/i]
  ];
  return rules.find(([, regex]) => regex.test(lower))?.[0] || emotionalAngleFromTitle(text);
}

function scoreFromMatches(text, patterns, base = 35, weight = 8) {
  const lower = String(text || "").toLowerCase();
  const hits = patterns.filter((pattern) => lower.includes(pattern.toLowerCase())).length;
  return Math.min(100, base + hits * weight);
}

function detectStoryStructure(text = "") {
  const lower = String(text || "").toLowerCase();
  if (/letter|envelope|will|inherit|found|secret|письм|конверт|наслед/i.test(lower)) {
    return "ordinary life -> hidden object/secret -> family confrontation -> reveal";
  }
  if (/revenge|justice|payback/i.test(lower)) {
    return "hurtful action -> delayed consequence -> justice/revenge reveal";
  }
  if (/kindness|help|stranger|saved/i.test(lower)) {
    return "hardship -> unexpected kindness -> emotional payoff";
  }
  if (/war|loss|return|memory/i.test(lower)) {
    return "separation/loss -> memory clue -> late truth -> bittersweet closure";
  }
  return "emotional hook -> conflict -> surprise turn -> moral ending";
}

function analyzeResearchStory({ title, summary, source, category, url }) {
  const text = `${title} ${summary} ${source} ${url}`;
  const keywords = [...new Set([...researchKeywordsForCategory(category), ...String(title || "").toLowerCase().split(/[^a-zа-я0-9]+/i).filter((word) => word.length > 4).slice(0, 6)])].slice(0, 12);
  const emotion = detectResearchEmotion(text, category);
  const emotionalIntensity = scoreFromMatches(text, ["secret", "betrayal", "war", "revenge", "mother", "inheritance", "unexpected", "tears", "truth"], 42, 7);
  const surpriseFactor = scoreFromMatches(text, ["secret", "found", "truth", "revealed", "unexpected", "twist", "will", "letter", "envelope"], 35, 8);
  const sourceBoost = /reddit|facebook|quora|lovewhatmatters|people|rd\.com/i.test(`${source} ${url}`) ? 8 : 0;
  const similarityScore = Math.min(100, Math.round((scoreFromMatches(text, ["family", "mother", "son", "daughter", "inheritance", "betrayal", "love", "kindness", "secret"], 38, 6) + emotionalIntensity) / 2));
  const viralScore = Math.min(100, Math.round((emotionalIntensity * 0.38) + (surpriseFactor * 0.36) + (similarityScore * 0.18) + sourceBoost));
  return {
    emotion,
    keywords,
    emotional_intensity: emotionalIntensity,
    story_structure: detectStoryStructure(text),
    surprise_factor: surpriseFactor,
    viral_probability: viralScore,
    viral_score: viralScore,
    similarity_score: similarityScore
  };
}

function makeResearchSummary(title, category, source) {
  const emotion = detectResearchEmotion(title, category);
  return `Summary only: public ${source || "web"} result about ${normalizeResearchCategory(category)} with ${emotion} angle. Use it as a pattern signal only; create new characters, setting, plot and ending.`;
}

function cleanResearchSnippet(value = "") {
  return htmlDecode(String(value || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()).slice(0, 320);
}

function normalizeResearchStory(raw, category) {
  const title = htmlDecode(raw.title || "Untitled story").slice(0, 220);
  const url = cleanResearchUrl(raw.url || raw.source_url || "");
  const source = raw.source || (() => {
    try {
      return new URL(url).hostname.replace(/^www\./, "");
    } catch {
      return "web";
    }
  })();
  const snippet = cleanResearchSnippet(raw.snippet || raw.summary || "");
  const summary = raw.summary || (snippet
    ? `Summary only from public search snippet: ${snippet}`
    : makeResearchSummary(title, category, source));
  const analysis = analyzeResearchStory({ title, summary, source, category, url });
  const now = new Date().toISOString();
  return {
    id: raw.id || crypto.randomUUID(),
    title,
    source,
    url,
    source_url: url,
    snippet,
    summary,
    emotion: analysis.emotion,
    emotional_angle: analysis.emotion,
    keywords: analysis.keywords,
    similarity_score: analysis.similarity_score,
    viral_score: analysis.viral_score,
    viral_probability: analysis.viral_probability,
    emotional_intensity: analysis.emotional_intensity,
    story_structure: analysis.story_structure,
    surprise_factor: analysis.surprise_factor,
    category: normalizeResearchCategory(category),
    status: raw.status || "researched",
    source_status: raw.source_status || "live_search",
    provider: raw.provider || "",
    created_at: raw.created_at || now,
    updated_at: now
  };
}

function emotionalAngleFromTitle(title = "") {
  const text = title.toLowerCase();
  if (/mother|father|son|daughter|family|мать|отец|сын|дочь|семь/i.test(text)) return "family loyalty, guilt, reconciliation";
  if (/betray|cheat|husband|wife|измен|муж|жен/i.test(text)) return "betrayal, shock, hard choice";
  if (/inherit|will|money|house|наслед|дом|квартир|деньг/i.test(text)) return "inheritance conflict, hidden truth";
  if (/lonely|alone|одиноч/i.test(text)) return "loneliness, hope, late-life dignity";
  return "emotional life lesson with an unexpected turn";
}

function fallbackResearchItems(query) {
  const now = new Date().toISOString();
  return [
    {
      id: crypto.randomUUID(),
      source: "Love What Matters",
      source_url: "https://www.lovewhatmatters.com/",
      title: "Personal family and relationship stories",
      summary: "Public trend signal: emotional first-person stories often start with a vulnerable domestic moment and build toward a moral choice.",
      emotional_angle: "family loyalty, compassion, unexpected kindness",
      query,
      status: "fallback_seed",
      created_at: now
    },
    {
      id: crypto.randomUUID(),
      source: "Reader's Digest",
      source_url: "https://www.rd.com/list/true-stories/",
      title: "True life story collections",
      summary: "Public trend signal: short readable setups, ordinary people, a clear twist, and a hopeful final beat are common engagement patterns.",
      emotional_angle: "nostalgia, surprise, hope",
      query,
      status: "fallback_seed",
      created_at: now
    },
    {
      id: crypto.randomUUID(),
      source: "Public social discussions",
      source_url: "https://www.reddit.com/r/relationships/",
      title: "Relationship conflict discussions",
      summary: "Public trend signal: family conflict stories draw comments when the dilemma is easy to understand and morally debatable.",
      emotional_angle: "conflict, anger, empathy, debate",
      query,
      status: "fallback_seed",
      created_at: now
    }
  ];
}

async function fetchJsonWithTimeout(url, options = {}, timeoutMs = 12000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      ...options,
      headers: {
        "user-agent": "AI Story Traffic Platform research bot",
        accept: "application/json",
        ...(options.headers || {})
      },
      signal: controller.signal
    });
    const text = await response.text();
    let data = {};
    try {
      data = text ? JSON.parse(text) : {};
    } catch {
      data = { raw: text.slice(0, 500) };
    }
    return { ok: response.ok, status: response.status, data };
  } catch (error) {
    return {
      ok: false,
      status: 0,
      data: {
        error: error.name === "AbortError" ? "request_timeout" : safeMetaError(error)
      }
    };
  } finally {
    clearTimeout(timer);
  }
}

function researchProviderDiagnostics() {
  return researchProviderOrder.map((provider) => ({
    id: provider.id,
    name: provider.name,
    env: provider.env,
    configured: Boolean(process.env[provider.env])
  }));
}

function selectedResearchProvider() {
  return researchProviderOrder.find((provider) => Boolean(process.env[provider.env])) || null;
}

function baseResearchQuery(category) {
  const normalized = normalizeResearchCategory(category);
  return researchQueryByCategory[normalized] || `${normalized} emotional life story`;
}

function buildResearchQuery(category, sourceProfile) {
  const normalized = normalizeResearchCategory(category);
  const base = baseResearchQuery(normalized);
  const keywords = researchKeywordsForCategory(normalized).slice(0, 3).join(" ");
  return `${base} ${sourceProfile.query} ${keywords}`.slice(0, 390);
}

function sourceFromUrl(url = "") {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "web";
  }
}

function providerErrorMessage(data = {}) {
  const value = data.error || data.error_message || data.message || data.detail || data.raw || "";
  if (typeof value === "string") return value.slice(0, 220);
  try {
    return JSON.stringify(value).slice(0, 220);
  } catch {
    return "provider_error";
  }
}

function normalizeLiveSearchResult(raw, category, provider, sourceProfile) {
  const url = cleanResearchUrl(raw.url || raw.link || "");
  if (!/^https?:\/\//i.test(url)) return null;
  const snippet = cleanResearchSnippet(raw.snippet || raw.description || raw.content || raw.summary || "");
  return normalizeResearchStory({
    title: raw.title || raw.name || sourceFromUrl(url),
    url,
    source: sourceProfile?.source || sourceFromUrl(url),
    snippet,
    summary: snippet ? `Summary only from public search snippet: ${snippet}` : "",
    source_status: "live_search",
    provider: provider.name
  }, category);
}

async function searchWithTavily(provider, query, category, sourceProfile, limit) {
  const result = await fetchJsonWithTimeout("https://api.tavily.com/search", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${process.env[provider.env]}`
    },
    body: JSON.stringify({
      query,
      search_depth: "basic",
      include_answer: false,
      include_raw_content: false,
      max_results: Math.min(limit, 10)
    })
  }, 14000);
  if (!result.ok) throw new Error(`${provider.id}_status_${result.status}: ${providerErrorMessage(result.data)}`);
  return (result.data.results || [])
    .map((item) => normalizeLiveSearchResult({
      title: item.title,
      url: item.url,
      snippet: item.content
    }, category, provider, sourceProfile))
    .filter(Boolean);
}

async function searchWithBrave(provider, query, category, sourceProfile, limit) {
  const params = new URLSearchParams({
    q: query,
    count: String(Math.min(limit, 20)),
    country: "US",
    search_lang: "en",
    extra_snippets: "true"
  });
  const result = await fetchJsonWithTimeout(`https://api.search.brave.com/res/v1/web/search?${params.toString()}`, {
    headers: {
      "X-Subscription-Token": process.env[provider.env]
    }
  }, 14000);
  if (!result.ok) throw new Error(`${provider.id}_status_${result.status}: ${providerErrorMessage(result.data)}`);
  return (result.data.web?.results || [])
    .map((item) => normalizeLiveSearchResult({
      title: item.title,
      url: item.url,
      snippet: [item.description, ...(item.extra_snippets || [])].filter(Boolean).join(" ")
    }, category, provider, sourceProfile))
    .filter(Boolean);
}

async function searchWithSerpApi(provider, query, category, sourceProfile, limit) {
  const params = new URLSearchParams({
    engine: "google",
    q: query,
    api_key: process.env[provider.env],
    num: String(Math.min(limit, 20))
  });
  const result = await fetchJsonWithTimeout(`https://serpapi.com/search.json?${params.toString()}`, {}, 16000);
  if (!result.ok || result.data.error) throw new Error(`${provider.id}_status_${result.status}: ${providerErrorMessage(result.data)}`);
  return (result.data.organic_results || [])
    .map((item) => normalizeLiveSearchResult({
      title: item.title,
      url: item.link,
      snippet: item.snippet
    }, category, provider, sourceProfile))
    .filter(Boolean);
}

async function searchWithBing(provider, query, category, sourceProfile, limit) {
  const params = new URLSearchParams({
    q: query,
    count: String(Math.min(limit, 20)),
    mkt: "en-US",
    responseFilter: "Webpages"
  });
  const result = await fetchJsonWithTimeout(`https://api.bing.microsoft.com/v7.0/search?${params.toString()}`, {
    headers: {
      "Ocp-Apim-Subscription-Key": process.env[provider.env]
    }
  }, 14000);
  if (!result.ok) throw new Error(`${provider.id}_status_${result.status}: ${providerErrorMessage(result.data)}`);
  return (result.data.webPages?.value || [])
    .map((item) => normalizeLiveSearchResult({
      title: item.name,
      url: item.url,
      snippet: item.snippet
    }, category, provider, sourceProfile))
    .filter(Boolean);
}

async function searchLiveResearchSource(provider, category, sourceProfile, perSourceLimit) {
  const query = buildResearchQuery(category, sourceProfile);
  if (provider.id === "tavily") return searchWithTavily(provider, query, category, sourceProfile, perSourceLimit);
  if (provider.id === "brave") return searchWithBrave(provider, query, category, sourceProfile, perSourceLimit);
  if (provider.id === "serpapi") return searchWithSerpApi(provider, query, category, sourceProfile, perSourceLimit);
  if (provider.id === "bing") return searchWithBing(provider, query, category, sourceProfile, perSourceLimit);
  throw new Error("research_provider_not_supported");
}

function fallbackResearchStories(category, limit) {
  const normalized = normalizeResearchCategory(category);
  const seeds = [
    ["Reddit", "A woman discovered the family secret after an inheritance argument", "https://www.reddit.com/r/relationships/"],
    ["Public story websites", "A mother-in-law conflict turned into a confession nobody expected", "https://www.lovewhatmatters.com/"],
    ["News", "A real family reunion story with a late emotional reveal", "https://people.com/"],
    ["Forums", "A long silence between mother and adult son ended after one letter", "https://www.mumsnet.com/"],
    ["Quora", "What true story had the most unexpected ending?", "https://www.quora.com/"],
    ["Public story websites", "A poor family was humiliated before a surprising act of kindness", "https://www.rd.com/list/true-stories/"]
  ];
  return seeds.slice(0, limit).map(([source, title, url]) => normalizeResearchStory({
    title,
    source,
    url,
    summary: makeResearchSummary(title, normalized, source),
    status: "fallback_seed",
    source_status: "fallback_seed",
    provider: "fallback_seed"
  }, normalized));
}

async function runInternetStoryResearch(payload = {}) {
  const category = normalizeResearchCategory(payload.category || payload.query || "");
  const limit = Math.max(1, Math.min(Number(payload.limit || 20), 40));
  const perSourceLimit = Math.max(2, Math.ceil(limit / researchSourceProfiles.length) + 1);
  const searchErrors = [];
  const provider = selectedResearchProvider();
  const providerDiagnostics = researchProviderDiagnostics();
  const providerUsed = provider?.name || "none";
  const liveSearchAttempted = Boolean(provider);
  let found = [];
  if (provider) {
    const sourceResults = await Promise.allSettled(
      researchSourceProfiles.map((sourceProfile) => searchLiveResearchSource(provider, category, sourceProfile, perSourceLimit))
    );
    for (const result of sourceResults) {
      if (result.status === "fulfilled") found.push(...result.value);
      if (result.status === "rejected") searchErrors.push(result.reason?.message || "search_failed");
    }
  }
  const byFoundUrl = new Map();
  for (const story of found) {
    if (story.url && !byFoundUrl.has(story.url)) byFoundUrl.set(story.url, story);
  }
  found = [...byFoundUrl.values()]
    .sort((a, b) => (b.viral_score + b.similarity_score) - (a.viral_score + a.similarity_score))
    .slice(0, limit);
  let sourceStatus = found.length ? "live_search" : "fallback_seed";
  if (!found.length) {
    found = fallbackResearchStories(category, limit);
  }

  const existingStories = readResearchStories();
  const byUrl = new Map(existingStories.map((item) => [item.url || item.source_url, item]));
  let savedNew = 0;
  let skippedDuplicates = 0;
  for (const story of found) {
    const key = story.url || story.source_url;
    if (!key) continue;
    if (!byUrl.has(key)) savedNew += 1;
    else skippedDuplicates += 1;
    byUrl.set(key, { ...(byUrl.get(key) || {}), ...story, updated_at: new Date().toISOString() });
  }
  const stories = [...byUrl.values()]
    .sort((a, b) => Number(b.viral_score || 0) - Number(a.viral_score || 0) || Number(b.similarity_score || 0) - Number(a.similarity_score || 0));
  await writeResearchStories(stories);
  const items = stories.map((story) => ({
    id: story.id,
    source: story.source,
    source_url: story.url || story.source_url,
    title: story.title,
    summary: story.summary,
    emotional_angle: story.emotion,
    query: category,
    status: story.status,
    created_at: story.created_at,
    updated_at: story.updated_at
  }));
  await writeInternetResearchItems(items.slice(0, 100));
  const runDiagnostics = {
    provider_used: providerUsed,
    source_status: sourceStatus,
    live_search_attempted: liveSearchAttempted,
    configured_providers: providerDiagnostics.filter((item) => item.configured).map((item) => item.name),
    provider_config: providerDiagnostics,
    results_count: found.length,
    found_count: found.length,
    saved_new: savedNew,
    skipped_duplicates: skippedDuplicates,
    search_errors: searchErrors.slice(0, 8),
    category,
    limit,
    updated_at: new Date().toISOString()
  };
  const brain = readProjectBrain();
  const currentResearch = brain.internet_research && typeof brain.internet_research === "object"
    ? brain.internet_research
    : {};
  brain.internet_research = {
    ...currentResearch,
    autopilot_v1: {
      ...(currentResearch.autopilot_v1 || {}),
      latest_run: runDiagnostics,
      updated_at: new Date().toISOString()
    }
  };
  brain.updated_at = new Date().toISOString();
  await writeProjectBrain(brain);
  return {
    ok: true,
    module: "Internet Research AI v2",
    category,
    limit,
    provider_used: providerUsed,
    provider_config: providerDiagnostics,
    live_search_attempted: liveSearchAttempted,
    source_status: sourceStatus,
    search_errors: searchErrors.slice(0, 8),
    found_count: found.length,
    results_count: found.length,
    saved_new: savedNew,
    skipped_duplicates: skippedDuplicates,
    stories: found.map((story) => ({
      title: story.title,
      source: story.source,
      url: story.url || story.source_url,
      snippet: story.snippet || shortText(story.summary || "", 220),
      summary: story.summary,
      emotion: story.emotion,
      keywords: story.keywords,
      similarity_score: story.similarity_score,
      viral_score: story.viral_score,
      emotional_intensity: story.emotional_intensity,
      story_structure: story.story_structure,
      surprise_factor: story.surprise_factor,
      viral_probability: story.viral_probability,
      source_status: story.source_status || sourceStatus,
      provider: story.provider || providerUsed
    })),
    items,
    sources: researchSourceProfiles.map((item) => item.source),
    originality_rule: "Research stores summaries and source links only. Use public trends as pattern signals; never copy text, characters, images or endings."
  };
}

function buildCompetitorAutopilotAnalysis() {
  const base = buildCompetitorAnalysis();
  const page = buildAIPageAnalysis();
  const opportunities = (base.popular_topics || []).map((topic) => {
    const own = (page.best_themes || []).find((item) => item.name === topic.name);
    return {
      topic: topic.name,
      competitor_signal: topic.count || 0,
      own_posts_count: own?.posts_count || 0,
      recommendation: own ? "Compare against your loaded posts before scaling." : "Market signal exists, but your page has little/no data yet."
    };
  }).slice(0, 8);
  return {
    ok: true,
    module: "Competitor Analyzer",
    generated_at: new Date().toISOString(),
    competitors_count: base.stats?.competitors_count || 0,
    competitors: base.competitors || [],
    popular_topics: base.popular_topics || [],
    popular_emotions: base.popular_emotions || [],
    image_patterns: base.best_images || [],
    headline_patterns: base.best_headlines || [],
    engagement_comparison: opportunities,
    recommendations: base.recommendations || [],
    safety: {
      copying_allowed: false,
      use_only_patterns: true,
      public_data_only: true
    }
  };
}

function pickSignal(list, fallback, key = "name") {
  return list?.[0]?.[key] || fallback;
}

function storyIdeaTemplate(seed, topic, emotion, hookPatternName) {
  const names = [
    ["Nina", "her adult son", "a locked drawer"],
    ["Galina", "her daughter-in-law", "an old envelope"],
    ["Tamara", "her sister", "a hospital receipt"],
    ["Elena", "her husband", "a forgotten key"]
  ];
  const [hero, relation, object] = pick(names, seed);
  const conflict = pick([
    "a family argument about a small apartment reveals a secret kept for twenty years",
    "an inheritance dispute turns into a confession nobody expected",
    "a quiet kitchen conversation exposes why the family stopped speaking",
    "a late phone call forces everyone to choose between pride and forgiveness"
  ], seed + topic);
  const moral = pick([
    "Silence can protect a family for a while, but truth is the only thing that can heal it.",
    "The person who seems cruel may be the one who carried the heaviest burden.",
    "Money can split a family, but one honest conversation can show what was really lost.",
    "Forgiveness does not erase the past, but it can stop the past from ruling the house."
  ], seed + emotion);
  return {
    title: `${hero} found ${object} and finally understood why ${relation} had been silent`,
    hook: `${hero} thought it was an ordinary family quarrel. Then ${object} fell out of an old bag, and everyone at the table went quiet.`,
    plot: `${hero}, a woman in her late fifties, faces ${conflict}. The Facebook part stops at the moment when the hidden object appears. The website continuation reveals a different situation, different motives, and a final choice built around dignity, family memory and hope.`,
    emotion,
    moral,
    topic,
    hook_pattern: hookPatternName
  };
}

async function generateStoryIdeas(payload = {}) {
  const count = Math.max(1, Math.min(Number(payload.count || 3), 6));
  const page = buildAIPageAnalysis();
  const competitor = buildCompetitorAutopilotAnalysis();
  const research = readInternetResearchItems();
  const ideas = readStoryIdeas();
  const now = new Date().toISOString();
  const newIdeas = [];
  for (let index = 0; index < count; index += 1) {
    const seed = `${now}-${index}-${crypto.randomUUID()}`;
    const topic = String(payload.topic || pickSignal(page.best_themes, pickSignal(competitor.popular_topics, "family"))).trim();
    const emotion = String(payload.emotion || pickSignal(page.best_emotions, "hope and anxiety")).trim();
    const hookName = pickSignal(page.best_hooks, "hidden truth hook");
    newIdeas.push({
      id: crypto.randomUUID(),
      ...storyIdeaTemplate(seed, topic, emotion, hookName),
      status: "needs_approval",
      approval_required: true,
      publish_allowed: false,
      sources_used_as_patterns: research.slice(0, 3).map((item) => ({ title: item.title, source_url: item.source_url, emotional_angle: item.emotional_angle })),
      originality_guard: "Create new characters, different situation, different ending and different wording. Never copy competitor or research text.",
      created_at: now,
      updated_at: now
    });
  }
  const saved = [...newIdeas, ...ideas].slice(0, 100);
  await writeStoryIdeas(saved);
  return {
    ok: true,
    module: "Story Generator",
    generated_count: newIdeas.length,
    ideas: saved,
    new_ideas: newIdeas,
    safety: {
      publish_allowed: false,
      approval_required: true,
      plagiarism_policy: "patterns only, original stories only"
    }
  };
}

function normalizeGeneratedLength(value = "") {
  return ["short", "medium", "long"].includes(String(value).toLowerCase()) ? String(value).toLowerCase() : "medium";
}

function storyLengthPlan(length) {
  const plans = {
    short: { paragraphs: 6, label: "short", target: "700-1000 characters" },
    medium: { paragraphs: 9, label: "medium", target: "1200-1800 characters" },
    long: { paragraphs: 12, label: "long", target: "2200-3200 characters" }
  };
  return plans[normalizeGeneratedLength(length)] || plans.medium;
}

const narrativeDiversityProfiles = [
  {
    id: "first_person_confession",
    opening_type: "direct_dialogue",
    heroes: ["Larisa", "Nina", "Vera", "Irina"],
    relations: ["my husband", "my sister", "my adult son", "my best friend"],
    objects: ["voice message", "hotel receipt", "hidden transfer", "old scarf"],
    settings: ["late evening in a small kitchen", "bus stop after work", "quiet bedroom doorway"],
    twist_devices: ["voice message", "bank transfer", "witness confession"],
    moral_patterns: ["truth_before_forgiveness", "dignity_over_revenge"]
  },
  {
    id: "family_secret_dialogue",
    opening_type: "direct_dialogue",
    heroes: ["Tamara", "Galina", "Mara", "Elena"],
    relations: ["her daughter-in-law", "her younger sister", "her husband", "her neighbor"],
    objects: ["unsigned paper", "second SIM card", "marked calendar", "broken cup"],
    settings: ["family dinner table", "cramped hallway", "old apartment kitchen"],
    twist_devices: ["interrupted confession", "changed date", "hidden witness"],
    moral_patterns: ["silence_cost", "late_truth"]
  },
  {
    id: "object_reveal",
    opening_type: "shocking_object",
    heroes: ["Sofia", "Raisa", "Mila", "Anya"],
    relations: ["her mother-in-law", "her husband", "her cousin", "her adult daughter"],
    objects: ["hotel key card", "pawn shop ticket", "child's birth certificate", "sealed envelope"],
    settings: ["laundry basket near the door", "kitchen windowsill", "closet shelf"],
    twist_devices: ["document date", "wrong surname", "hidden payment"],
    moral_patterns: ["proof_changes_memory", "truth_has_edges"]
  },
  {
    id: "courtroom_memory",
    opening_type: "immediate_conflict",
    heroes: ["Olga", "Marina", "Katerina", "Zoya"],
    relations: ["her brother", "her ex-husband", "her stepdaughter", "the family lawyer"],
    objects: ["court notice", "witness statement", "old notary stamp", "thin folder"],
    settings: ["courthouse corridor", "notary office", "bench outside the courtroom"],
    twist_devices: ["forgotten witness", "reversed testimony", "old legal copy"],
    moral_patterns: ["calm_proof", "justice_without_shouting"]
  },
  {
    id: "hospital_or_letter_reveal",
    opening_type: "discovered_document",
    heroes: ["Valentina", "Daria", "Lidia", "Nadezhda"],
    relations: ["her son", "her late mother's friend", "the nurse", "her husband"],
    objects: ["hospital discharge note", "letter with a torn corner", "medicine receipt", "old diagnosis"],
    settings: ["hospital corridor", "quiet pharmacy line", "bedside table"],
    twist_devices: ["medical bill", "late letter", "hidden visit"],
    moral_patterns: ["care_hidden_as_betrayal", "mercy_after_truth"]
  },
  {
    id: "neighbor_witness",
    opening_type: "unexpected_question",
    heroes: ["Tanya", "Lena", "Rimma", "Alla"],
    relations: ["the old neighbor", "her husband", "her daughter", "the woman upstairs"],
    objects: ["neighbor's notebook", "doorbell camera clip", "parcel slip", "old key"],
    settings: ["stairwell landing", "yard bench", "elevator doorway"],
    twist_devices: ["neighbor testimony", "camera clip", "delivered parcel"],
    moral_patterns: ["ordinary_witness", "truth_from_side"]
  },
  {
    id: "child_question_hook",
    opening_type: "unexpected_question",
    heroes: ["Yulia", "Oksana", "Polina", "Marta"],
    relations: ["her grandson", "her teenage daughter", "her son", "her husband"],
    objects: ["child's drawing", "school notebook", "small toy car", "folded photo"],
    settings: ["children's room doorway", "school hallway", "breakfast table"],
    twist_devices: ["child question", "drawing clue", "teacher note"],
    moral_patterns: ["child_sees_truth", "small_voice_big_truth"]
  },
  {
    id: "inheritance_document_twist",
    opening_type: "discovered_document",
    heroes: ["Kristina", "Natalia", "Inga", "Rita"],
    relations: ["her brother", "her aunt", "her mother-in-law", "the notary"],
    objects: ["will page", "house deed", "old savings book", "notary copy"],
    settings: ["notary office", "old family house", "kitchen after the funeral"],
    twist_devices: ["changed will", "crossed-out name", "hidden deed"],
    moral_patterns: ["inheritance_reveals_values", "house_remembers"]
  },
  {
    id: "old_photo_reveal",
    opening_type: "discovered_photo",
    heroes: ["Margarita", "Nina", "Alina", "Zina"],
    relations: ["her father", "her husband", "her mother", "her older sister"],
    objects: ["old photograph", "photo album page", "negative strip", "frame with a cracked corner"],
    settings: ["old wardrobe", "dusty living room", "attic staircase"],
    twist_devices: ["photo date", "unknown face", "hidden place"],
    moral_patterns: ["picture_breaks_lie", "memory_rewritten"]
  },
  {
    id: "missed_call_or_voice_message",
    opening_type: "message_reveal",
    heroes: ["Elena", "Sveta", "Masha", "Dina"],
    relations: ["her husband", "her sister", "her son", "her old friend"],
    objects: ["missed call", "voice message", "deleted chat", "unknown number"],
    settings: ["night kitchen", "taxi back seat", "empty balcony"],
    twist_devices: ["voice recording", "wrong recipient", "deleted message"],
    moral_patterns: ["message_arrives_late", "truth_has_a_voice"]
  }
];

function narrativeBatchMemory() {
  return {
    objects: new Set(),
    first_structures: new Set(),
    names: new Set(),
    relations: new Set(),
    twist_devices: new Set(),
    moral_patterns: new Set(),
    frames: new Set()
  };
}

function cloneNarrativeBatchMemory(memory = null) {
  const cloned = narrativeBatchMemory();
  if (!memory) return cloned;
  for (const key of Object.keys(cloned)) {
    for (const value of memory[key] || []) {
      cloned[key].add(value);
    }
  }
  return cloned;
}

function commitNarrativeBatchMemory(target = null, source = null) {
  if (!target || !source) return;
  for (const key of Object.keys(narrativeBatchMemory())) {
    for (const value of source[key] || []) {
      target[key]?.add(value);
    }
  }
}

function pickFresh(list = [], seed = "", memory, key = "") {
  if (!list.length) return "";
  const used = memory?.[key];
  const start = crypto.createHash("sha256").update(seed).digest()[0] % list.length;
  for (let offset = 0; offset < list.length; offset += 1) {
    const candidate = list[(start + offset) % list.length];
    if (!used || !used.has(candidate)) {
      if (used) used.add(candidate);
      return candidate;
    }
  }
  const fallback = list[start];
  if (used) used.add(fallback);
  return fallback;
}

function narrativeFrameById(frameId = "") {
  return narrativeDiversityProfiles.find((item) => item.id === frameId) || null;
}

function selectNarrativeFrame(index = 0, requestedFrame = "", memory = null) {
  const requested = narrativeFrameById(requestedFrame);
  if (requested && !memory?.frames?.has(requested.id)) {
    memory?.frames?.add(requested.id);
    return requested;
  }
  for (let offset = 0; offset < narrativeDiversityProfiles.length; offset += 1) {
    const frame = narrativeDiversityProfiles[(Number(index || 0) + offset) % narrativeDiversityProfiles.length];
    if (!memory?.frames?.has(frame.id)) {
      memory?.frames?.add(frame.id);
      return frame;
    }
  }
  return narrativeDiversityProfiles[Number(index || 0) % narrativeDiversityProfiles.length];
}

function narrativeTexturePack(seed = "", frameId = "") {
  const detailOne = [
    "The kettle clicked off twice because nobody remembered to pour the water.",
    "A pharmacy bag rustled under the chair whenever someone moved their foot.",
    "The hallway smelled of wet coats and cheap soap from the stairwell.",
    "A birthday ribbon was still taped to the cupboard, suddenly looking foolish.",
    "The wall clock ticked too loudly, as if it had been waiting for this moment.",
    "A cracked sugar bowl sat open on the table, full of spoons no one touched.",
    "Rain tapped the balcony glass in small nervous bursts.",
    "Someone's phone kept lighting up, but nobody was brave enough to read it.",
    "The old radiator hissed, then went quiet at the worst possible second.",
    "A grocery bag had split near the door, oranges rolling under the shoe rack."
  ];
  const bodyDetail = [
    "Her fingers smelled faintly of dish soap, a ridiculous ordinary thing in the middle of betrayal.",
    "He kept smoothing the same corner of the tablecloth until the fabric twisted under his thumb.",
    "One chair was pushed back too far, leaving a pale square on the linoleum.",
    "The neighbor's radio murmured through the wall, cheerful and completely out of place.",
    "A child's mitten lay on the windowsill, drying beside the proof everyone feared.",
    "The soup on the stove formed a skin because nobody had the sense to stir it.",
    "Dust moved in the lamp light when the folder opened.",
    "A bus ticket fell from her pocket and stuck to the damp floor.",
    "His glasses fogged when he tried to speak, and that small helplessness made her angrier.",
    "The family dog scratched once behind the closed door, then gave up."
  ];
  const dialogue = [
    `"Say it without looking at the floor," she said.`,
    `"Do not make me guess my own life," she said.`,
    `"If this is nothing, why are your hands shaking?" she asked.`,
    `"I am tired of being the last person in this family to know," she said.`,
    `"You wanted peace," she said. "You built it out of my ignorance."`,
    `"One honest sentence," she said. "That is all I am asking for."`,
    `"Do not call it protection if I was the one paying for it," she said.`,
    `"Look at me when you turn my past into an excuse," she said.`,
    `"I can survive the truth," she said. "I am not sure I can survive another lie."`,
    `"Start from the night everyone stopped answering my questions," she said.`
  ];
  const aftershock = [
    "What hurt most was not the fact itself, but how carefully everyone had learned to step around it.",
    "She realized then that a family can rehearse silence until it sounds like concern.",
    "The room did not explode. It shrank, making every breath feel borrowed.",
    "Nobody looked guilty in the same way, and that made choosing anger harder.",
    "For the first time, the old story had seams, and every seam had a name.",
    "The betrayal had not arrived as thunder. It had arrived as paperwork, pauses, and lowered eyes.",
    "She felt the strange loneliness of being right after years of being called difficult.",
    "All the small kindnesses from the past suddenly needed to be counted again.",
    "The truth did not free her immediately. It simply opened the door she had been pushing for years.",
    "By then she understood that the secret had raised everyone in the house except her."
  ];
  const titles = [
    "{hero} Asked One Question, and {relation} Could Not Hide the Truth",
    "The {object} on the Table Changed What {hero} Believed About Her Family",
    "{hero} Thought It Was Betrayal Until the Last Detail Broke the Silence",
    "When {hero} Found {object}, the Old Family Lie Finally Had a Name",
    "{relation} Looked Away, and {hero} Understood the Secret Was Bigger",
    "One Small {object} Made the Whole Family Stop Pretending"
  ];
  return {
    detail_one: pick(detailOne, `${seed}:${frameId}:detail-one`),
    body_detail: pick(bodyDetail, `${seed}:${frameId}:body-detail`),
    dialogue: pick(dialogue, `${seed}:${frameId}:dialogue`),
    aftershock: pick(aftershock, `${seed}:${frameId}:aftershock`),
    title_template: pick(titles, `${seed}:${frameId}:title`)
  };
}

function buildNarrativeDiversityProfile({ category, seed, baseProfile = {}, frame, batchMemory }) {
  const selected = frame || selectNarrativeFrame(0, "", batchMemory);
  return {
    frame_id: selected.id,
    opening_type: selected.opening_type,
    hero: pickFresh(selected.heroes, `${seed}:hero:${selected.id}`, batchMemory, "names"),
    relation: pickFresh(selected.relations, `${seed}:relation:${selected.id}`, batchMemory, "relations"),
    object: pickFresh(selected.objects, `${seed}:object:${selected.id}`, batchMemory, "objects") || baseProfile.object,
    setting: pickFresh(selected.settings, `${seed}:setting:${selected.id}`, null, ""),
    twist_device: pickFresh(selected.twist_devices, `${seed}:twist:${selected.id}`, batchMemory, "twist_devices"),
    moral_pattern: pickFresh(selected.moral_patterns, `${seed}:moral:${selected.id}`, batchMemory, "moral_patterns"),
    texture: narrativeTexturePack(seed, selected.id),
    conflict: baseProfile.conflict || "a family betrayal comes into the open",
    turn: baseProfile.turn || "the person who looked guilty had been covering for someone weaker",
    moral: baseProfile.moral || "Truth does not make pain smaller, but it stops the lie from growing."
  };
}

function narrativeOpening({ diversity, hero, relation, object }) {
  const openers = {
    first_person_confession: `"I lied because I was afraid you would leave," ${hero} said before anyone had even taken off their coat, and ${object} lay between them like proof nobody could push aside.\n\nThe room did not become loud. It became careful.\n\n${relation} reached for a chair and missed the back of it by two inches.`,
    family_secret_dialogue: `"Do not touch that," ${relation} said, but ${hero} already had ${object} in her hand and saw the mark that made the whole room go silent.\n\n"Why?" she asked. "Because it belongs to you, or because it proves what you did?"\n\nNo one moved.`,
    object_reveal: `${hero} found ${object} inside a place where it had no reason to be, hidden badly enough to look rushed and guilty.\n\nWhen ${relation} saw it, the first thing they said was not an explanation.\n\nIt was, "How much do you know?"`,
    courtroom_memory: `"Your name is on this statement," ${hero} said in the courthouse corridor, holding ${object} high enough for ${relation} to stop reaching for it.\n\nOne line on the page had just turned a family quarrel into betrayal.\n\nThe corridor went quiet.`,
    hospital_or_letter_reveal: `${hero} opened ${object} under the white hospital light and saw a date that was wrong by three years.\n\n"Tell me who paid for this," she said.\n\n${relation} folded both hands together, then unfolded them because even that looked like an answer.`,
    neighbor_witness: `"Ask the neighbor what she saw," ${relation} said, trying to sound brave, so ${hero} did and came back ten minutes later holding ${object}.\n\nThe bravado disappeared before she reached the table.\n\nNobody offered her the chair they had been saving.`,
    child_question_hook: `"Why does Dad have two families in my drawing?" the child asked, and ${hero} looked down at ${object} while every adult at the table became busy with silence.\n\nThe spoon in her hand stayed halfway to the cup.\n\nSomeone whispered the child's name too late.`,
    inheritance_document_twist: `${hero} saw her name crossed out on ${object}, and the ink was fresh enough to shine under the kitchen lamp.\n\n"Who changed this after the funeral?" she asked.\n\n${relation} started to answer with grief and stopped when grief sounded too convenient.`,
    old_photo_reveal: `${hero} turned over ${object} and saw a date that should have been impossible, written in the same careful hand as her mother's letters.\n\n${relation} whispered, "You were never supposed to find that picture."\n\nThat was answer enough.`,
    missed_call_or_voice_message: `${hero} pressed play on ${object} before ${relation} could stop her, and a tired familiar voice filled the room with the sentence everyone had avoided.\n\nHalfway through the recording, ${hero} heard her own name and forgot to breathe.\n\nThe betrayal had not arrived today. It had finally found a speaker.`
  };
  return openers[diversity.frame_id] || openers.object_reveal;
}

function narrativeHookLead({ hero, relation, object, seed }) {
  return pick([
    `"Tell me which part of my life was true," ${hero} said, placing ${object} where the whole family could see it.`,
    `"Before anyone explains, answer one question," ${hero} said. "How long has this family been hiding this from me?"`,
    `"If this is a mistake, why does it have your name on it?" ${hero} asked, holding up ${object}.`,
    `"Do not ask me to calm down," ${hero} said. "First tell me why this secret was safer than the truth."`,
    `"One honest sentence," ${hero} said to ${relation}. "After that, I will decide what kind of family we still are."`,
    `"Look at this and say I imagined it," ${hero} said, and nobody in the room reached for ${object}.`
  ], `${seed}:hook-lead`);
}

function moralByPattern(pattern = "", hero = "She", object = "the proof") {
  const endings = {
    truth_before_forgiveness: `${hero} did not forgive anyone that night. She only put ${object} back on the table and said, "Tomorrow we start with the truth."`,
    dignity_over_revenge: `${hero} could have shouted. Instead, she folded the proof once and left them with the silence they had earned.`,
    silence_cost: `Silence had protected the wrong people for too long. That evening, it finally lost its place at the table.`,
    late_truth: `The truth arrived late, but it still arrived in time to stop one more lie.`,
    proof_changes_memory: `One small proof changed every memory ${hero} had been forced to carry alone.`,
    truth_has_edges: `The truth did not heal them at once. It only stopped the wound from being called peace.`,
    calm_proof: `No one won by shouting. The quiet proof on the table did all the speaking.`,
    justice_without_shouting: `Justice came without a raised voice, and that made it harder to deny.`,
    care_hidden_as_betrayal: `What looked like betrayal had been a frightened kind of care, but fear had still done damage.`,
    mercy_after_truth: `Mercy became possible only after the lie stopped asking to be protected.`,
    ordinary_witness: `Sometimes the truth does not come from family. Sometimes it comes from the person who saw everything and stayed quiet too long.`,
    truth_from_side: `The side witness changed the center of the story.`,
    child_sees_truth: `The adults had hidden the truth badly; the child had simply named it first.`,
    small_voice_big_truth: `One small question broke what years of adult silence had built.`,
    inheritance_reveals_values: `The inheritance did not show who owned the house. It showed who had already abandoned it.`,
    house_remembers: `The old house remembered what the family tried to forget.`,
    picture_breaks_lie: `A picture did what arguments could not: it made the lie stand still.`,
    memory_rewritten: `The past did not change, but the story they had told about it finally did.`,
    message_arrives_late: `The message arrived too late to prevent pain, but not too late to end the lie.`,
    truth_has_a_voice: `The truth had a voice, and for once nobody could interrupt it.`
  };
  return endings[pattern] || endings.truth_before_forgiveness;
}

function narrativeFlexibleBeats({ profile, diversity, hero, relation, object, setting, twistDevice, peakEmotion, seed }) {
  const truth = diversity.turn || profile.turn || "the old accusation had protected the wrong person";
  const conflict = diversity.conflict || profile.conflict || "a family betrayal comes into the open";
  const pressure = pick([
    `${hero} had expected excuses, maybe anger, maybe the usual tired speech about family peace. Instead, ${relation} asked everyone else to leave the room, and that frightened her more than shouting.`,
    `For years, ${conflict} had been explained with shrugs and half-sentences. Now ${object} made every shrug look planned.`,
    `${hero} noticed who reached for the door and who reached for the chair. Small movements tell the truth before people do.`,
    `Nobody in ${setting} seemed surprised enough. That was the detail that made ${hero} cold.`,
    `${relation} tried to make the moment smaller, but the silence around ${object} kept getting larger.`
  ], `${seed}:pressure`);
  const dialogueTurn = pick([
    `"I want the first version," ${hero} said. "Not the version you practiced."`,
    `"If you loved me, you should have trusted me with the ugly part," ${hero} said.`,
    `"Stop protecting the person who created the wound," ${hero} said.`,
    `"I am not asking who suffered," ${hero} said. "I am asking who lied."`,
    `"You do not get to call me dramatic after hiding this in my own house," ${hero} said.`
  ], `${seed}:dialogue-turn`);
  const evidence = pick([
    `${twistDevice} did not explain everything, but it moved the story out of rumor and into proof.`,
    `The important part was not the object itself. It was the date, the name, and the nervous correction written in the margin.`,
    `A smaller secret fell out first, almost by accident, and then the larger one followed because nobody could close the drawer fast enough.`,
    `The proof was ordinary enough to be missed by a stranger and devastating enough to split a family dinner in two.`,
    `${hero} read the line twice. The second time, she understood why everyone had been so careful with her anger.`
  ], `${seed}:evidence`);
  const reveal = pick([
    `Then the hidden part came out: ${truth}.`,
    `Only after the second silence did ${relation} admit the sentence everyone had been walking around: ${truth}.`,
    `The turn was not theatrical. It was worse because it sounded tired: ${truth}.`,
    `What finally broke the room was not a scream, but the plain explanation: ${truth}.`,
    `${relation} said it almost gently, and that made it harder to bear: ${truth}.`
  ], `${seed}:reveal`);
  const escalation = pick([
    `${hero} felt ${peakEmotion}, then shame for having trusted the wrong memory, then anger again because shame was not hers to carry.`,
    `The old version of the family did not collapse all at once. It lost one beam, then another, until ${hero} could see daylight through it.`,
    `Someone began to cry, but ${hero} could not comfort them. Comfort had been used too many times to delay the truth.`,
    `The room waited for her to become either cruel or forgiving. She chose neither. She chose to keep asking.`,
    `It was the first honest conversation they had ever had, and nobody knew where to put their hands.`
  ], `${seed}:escalation`);
  const choice = pick([
    `${hero} did not decide the future that night. She only decided that the past would no longer be edited for her convenience.`,
    `Before leaving, ${hero} took a picture of ${object}. Not for revenge. For the days when they would try to make her doubt herself again.`,
    `${hero} pushed her chair back slowly. "Tomorrow," she said, "we talk about what this cost. Tonight, nobody rewrites it."`,
    `The apology came late and imperfect. ${hero} accepted neither the excuse nor the performance, only the first clean fact.`,
    `${hero} left ${object} in the middle of the table, where everyone had to walk around it like a truth with weight.`
  ], `${seed}:choice`);
  return [pressure, dialogueTurn, evidence, reveal, escalation, choice];
}

function narrativeFrameBeats({ diversity, hero, relation, object, setting, turn, conflict, twistDevice, peakEmotion }) {
  const sharedReveal = `${relation} finally admitted the part that had been missing: ${turn}.`;
  const beats = {
    first_person_confession: [
      `${hero} had expected excuses, not a confession. The hallway still smelled of rain, and somebody's umbrella dripped steadily onto the floor while nobody bent to pick it up.`,
      `"Start at the beginning," she said.\n\n"There is no beginning that makes me look good," ${relation} answered.`,
      `The betrayal had grown out of ${conflict}, but the detail that made it real was ${twistDevice}. It was too specific to dismiss and too ordinary to dramatize.`,
      `${sharedReveal} ${hero} felt ${peakEmotion} first, then the cold embarrassment of realizing how carefully she had been misled.`,
      `"You chose my trust because it was convenient," she said.\n\n${relation} did not deny it. That was worse than another lie.`
    ],
    family_secret_dialogue: [
      `${setting.charAt(0).toUpperCase() + setting.slice(1)} became a room full of unfinished sentences. Someone moved a chair, then stopped as if noise itself might confess something.`,
      `"Say the name," ${hero} said.\n\n${relation} looked at ${object}. "If I do, this family changes tonight."`,
      `${twistDevice} was the part nobody had planned for. It connected the secret to a date, and the date connected it to a person everyone had defended.`,
      `${sharedReveal} The words did not sound dramatic. They sounded tired, which made them harder to doubt.`,
      `${hero} did not cry. She asked one question after another until the story stopped protecting the wrong person.`
    ],
    object_reveal: [
      `The hiding place mattered. It was not a drawer people used; it was the kind of place chosen by someone who needed ten seconds and a prayer.`,
      `"How long has this been here?" ${hero} asked.\n\n${relation} answered too quickly. "I don't know."\n\nThat was when she knew they did.`,
      `${conflict} had been explained to her as bad luck, stress, even misunderstanding. ${twistDevice} made those explanations look rehearsed.`,
      `${sharedReveal} ${hero} felt the room tilt, not from surprise alone, but from the insult of how simple the clue had been.`,
      `She put ${object} on the table. "Now tell it again without protecting yourself."`
    ],
    courtroom_memory: [
      `People walked around them carrying papers, coffee, small private disasters. ${hero} could hear every footstep because ${relation} had stopped speaking.`,
      `"You signed this," she said.\n\n"I was told it would help."\n\n"Help whom?"`,
      `${twistDevice} changed the old memory. What the family had called confusion now had a signature, a witness, and a reason.`,
      `${sharedReveal} The betrayal was not loud. It was administrative, stamped, filed, and left for her to discover too late.`,
      `${hero} closed the folder. "You don't get to call paperwork a mistake when it cost someone a life."`
    ],
    hospital_or_letter_reveal: [
      `The hospital light made everything look honest, which felt cruel. ${hero} held ${object} with both hands so nobody could say she had imagined the date.`,
      `"Who was here that night?" she asked.\n\n${relation} rubbed their forehead. "Someone who should have told you."`,
      `${conflict} had been a story of absence. ${twistDevice} turned it into a story of visits, payments, and choices made behind her back.`,
      `${sharedReveal} ${hero} felt ${peakEmotion}, but underneath it was grief for all the years spent blaming the wrong silence.`,
      `She folded ${object} once. "Do not ask me to be grateful for a truth you used as a locked door."`
    ],
    neighbor_witness: [
      `The neighbor did not enjoy telling it. That was why ${hero} believed her. Gossip arrives smiling; truth often arrives ashamed.`,
      `"I saw who came in," the neighbor said.\n\n${relation} whispered, "Please stop."\n\n${hero} did not stop.`,
      `${twistDevice} gave the story a second pair of eyes. The betrayal was no longer one person's accusation; it had a witness.`,
      `${sharedReveal} The old stairwell seemed smaller after that, as if every door had heard enough.`,
      `${hero} thanked the neighbor and turned back to the family. "Now we talk without pretending I am the problem."`
    ],
    child_question_hook: [
      `Children ask questions adults spend years avoiding. That morning, the room learned how sharp a small voice could be.`,
      `"Who told you to draw that?" ${hero} asked softly.\n\n"No one," the child said. "I saw it."`,
      `${object} became the clue everyone had ignored because it came from someone too young to be feared. ${twistDevice} made the child's question impossible to brush away.`,
      `${sharedReveal} ${hero} felt ${peakEmotion} and then a fierce need to protect the child from carrying adult lies.`,
      `"No more whispering in front of children," she said. "They hear more than we survive."`
    ],
    inheritance_document_twist: [
      `Funeral flowers were still in a bucket near the sink. That made the fresh ink on ${object} feel almost obscene.`,
      `"This was changed after she died," ${hero} said.\n\n${relation} looked offended too late.`,
      `${twistDevice} turned grief into evidence. The betrayal had waited until everyone was too tired to ask careful questions.`,
      `${sharedReveal} ${hero} did not care about the money in that moment. She cared that mourning had been used as cover.`,
      `She slid ${object} back into the folder. "If you wanted the house, you should not have stolen the truth with it."`
    ],
    old_photo_reveal: [
      `Dust clung to ${object}, but the date on the back was clean. Someone had handled it recently and put it back with trembling care.`,
      `"Who is standing next to him?" ${hero} asked.\n\n${relation} answered, "Nobody important," which was the first real lie of the evening.`,
      `${twistDevice} cracked open a memory the family had polished for years. The betrayal was not new; only the proof was.`,
      `${sharedReveal} ${hero} felt ${peakEmotion} because the picture did not accuse anyone. It simply refused to disappear.`,
      `She placed the photo where everyone could see it. "Tell me which part of my life this picture stole."`
    ],
    missed_call_or_voice_message: [
      `The voice message was only forty seconds long. It still managed to age everyone in the room.`,
      `"Turn it off," ${relation} said.\n\n"No," ${hero} answered. "You had years to turn off the lie."`,
      `${twistDevice} made the betrayal impossible to edit. Tone, pause, breath, fear: all of it was there.`,
      `${sharedReveal} ${hero} felt ${peakEmotion}, then a strange calm, because recorded truth does not blink.`,
      `When the message ended, nobody reached for the phone. They waited for ${hero}, because now she was the one holding the ending.`
    ]
  };
  return beats[diversity.frame_id] || beats.object_reveal;
}

function buildDiverseGeneratedStoryText({ profile, diversity, emotion, length, keywords, emotionGuidance = {} }) {
  const plan = storyLengthPlan(length);
  const hero = diversity.hero || "Nina";
  const relation = diversity.relation || "her husband";
  const object = diversity.object || profile.object || "old envelope";
  const setting = diversity.setting || profile.setting || "small kitchen";
  const turn = diversity.turn || profile.turn;
  const twistDevice = diversity.twist_device || "hidden document";
  const texture = diversity.texture || narrativeTexturePack(`${hero}:${object}:${turn}`, diversity.frame_id);
  const hookLead = narrativeHookLead({ hero, relation, object, seed: `${diversity.frame_id}:${hero}:${object}:${turn}` });
  const opening = `${hookLead}\n\n${narrativeOpening({ diversity, hero, relation, object })}`;
  const peakEmotion = emotionGuidance.peak_emotion || "shock";
  const frameBeats = narrativeFlexibleBeats({
    profile,
    diversity,
    hero,
    relation,
    object,
    setting,
    twistDevice,
    peakEmotion,
    seed: `${diversity.frame_id}:${hero}:${object}:${turn}:${texture.title_template || ""}`
  });
  const paragraphs = [
    opening,
    `${texture.detail_one} ${texture.body_detail}`,
    frameBeats[0],
    `${texture.dialogue}\n\nThat was when ${setting} stopped feeling like a home and started feeling like a room full of witnesses.`,
    frameBeats[1],
    frameBeats[2],
    `${texture.aftershock} Shock came first, then anger, then the sadness of seeing the old family story without its disguise. Only after the truth was named did a thin line of hope and relief become possible.`,
    frameBeats[3],
    frameBeats[4],
    frameBeats[5],
    moralByPattern(diversity.moral_pattern, hero, object),
    `${profile.moral || "A family can survive a painful truth better than a comfortable lie."}`
  ];
  let selected = paragraphs.slice(0, Math.min(plan.paragraphs, paragraphs.length));
  if (!selected.some((paragraph) => paragraph.includes(profile.moral || ""))) {
    selected[selected.length - 1] = paragraphs[paragraphs.length - 2];
  }
  const titleRelation = String(relation || "").replace(/^./, (letter) => letter.toUpperCase());
  const title = String(texture.title_template || "{hero} found {object}, and {relation} finally told the part everyone hid")
    .replaceAll("{hero}", hero)
    .replaceAll("{object}", object)
    .replaceAll("{relation}", titleRelation);
  const keywordLine = keywords.length ? ` Research signals used only as inspiration: ${keywords.slice(0, 4).join(", ")}.` : "";
  return {
    title,
    hook: opening,
    full_story: selected.join("\n\n"),
    moral: moralByPattern(diversity.moral_pattern, hero, object),
    target_length: plan.target,
    keyword_note: keywordLine,
    emotion
  };
}

function buildRussianGeneratedStoryText({ diversity, emotion, length }) {
  const frames = {
    first_person_confession: {
      title: "Лариса услышала голосовое сообщение мужа и потребовала всей правды",
      paragraphs: [
        "- Не выключай, - сказала Лариса. - Я хочу услышать до конца.",
        "На кухне остывал борщ, у батареи сохли детские варежки, а телефон лежал между ними экраном вверх. Чужой женский голос благодарил Виктора за деньги и просил больше не звонить после девяти.",
        "Последние полгода муж задерживался и снимал наличные. Лариса уже приготовилась услышать признание в измене, но Виктор ответил: - Это моя сестра. Та, о которой отец запретил говорить.",
        "Он достал квитанции из онкологического центра. Все переводы уходили на лечение женщины, которую семья когда-то вычеркнула из жизни за брак без родительского разрешения.",
        "Ларису обожгло не то, что муж помогал сестре. Больнее было другое: он решил, что её доверие проще обмануть, чем попросить о помощи.",
        "Они не помирились за один вечер. Сначала позвонили сестре, затем вместе составили план лечения и только после этого вернулись к разговору о лжи.",
        "Перед сном Лариса положила квитанции рядом с семейными фотографиями. - Завтра начнём с правды, - сказала она. - Без неё дальше не будет ничего."
      ],
      moral: "Доверие возвращают не обещаниями, а правдой и поступками."
    },
    family_secret_dialogue: {
      title: "За семейным ужином Тамара назвала одно имя, и свекровь уронила ложку",
      paragraphs: [
        "- Кто такая Анна Сергеевна? - спросила Тамара, положив на стол старый календарь.",
        "За окном гремел дождь. На клеёнке стояла миска с тёплой картошкой, но никто больше не ел. Напротив каждого первого числа двадцать лет подряд стояла одна и та же буква.",
        "Свекровь всегда говорила, что её сын был единственным ребёнком. Однако в коробке нашлось свидетельство о рождении девочки с той же фамилией.",
        "Анна оказалась старшей дочерью, которую в молодости отдали бездетной тётке. После ссоры ей запретили возвращаться, но мать тайно переводила деньги.",
        "Сын решил, что неизвестной сестре оставили наследство. Но в папке лежал её отказ от доли в квартире. Анна просила лишь одну встречу и фотографию отца.",
        "Свекровь впервые плакала не от обиды, а от стыда. Тамара придвинула к ней телефон и набрала номер, написанный на обороте календаря.",
        "Когда ответили, свекровь не стала оправдываться. Она сказала только: - Аня, это мама. Если ещё не поздно, я хочу тебя услышать."
      ],
      moral: "Иногда семье нужна смелость произнести забытое имя."
    },
    object_reveal: {
      title: "Софья нашла гостиничный ключ, но правда оказалась сложнее измены",
      paragraphs: [
        "Пластиковая карточка с номером гостиницы выпала из пальто мужа прямо на пол.",
        "Софья подняла её двумя пальцами. В прихожей пахло мокрой шерстью, а Геннадий замер у двери, не успев снять ботинки.",
        "Последние недели он возвращался поздно. - Теперь доказательство есть, - сказала она. - Чей это номер? Геннадий побледнел: - Моего сына.",
        "Сын от первого брака потерял работу и документы, а теперь пытался справиться с зависимостью. Геннадий снимал ему дешёвый номер и скрывал это по его просьбе.",
        "Помощь сыну не была предательством. Но ложь каждый вечер делала Софью чужой в собственном доме.",
        "Наутро они поехали в гостиницу вместе. Софья нашла врача и поставила условие: лечение, честные разговоры и никаких тайных денег.",
        "Карточку она оставила у зеркала. Не как улику измены, а как напоминание: страх за близкого не даёт права лгать другому близкому."
      ],
      moral: "Сочувствие не отменяет честности, а честность не отменяет помощи."
    },
    courtroom_memory: {
      title: "В коридоре суда Ольга увидела подпись брата под старым документом",
      paragraphs: [
        "- Это твоя подпись? - спросила Ольга и развернула копию так, чтобы брат не мог отвести взгляд.",
        "По коридору ходили люди с папками и стаканчиками кофе. Документ лишал их мать права на половину дома, хотя Сергей годами винил во всём старые долги.",
        "- Мне сказали, что так будет лучше, - ответил брат. - Для всех или для тебя? - спросила Ольга.",
        "В записке нотариуса говорилось: мать отказывалась от доли временно, пока Сергей оформлял кредит. Дом он продал, но деньги отдал на срочную операцию маленькой дочери Ольги.",
        "Правда не сделала его поступок честным. Она лишь объяснила, почему мать до смерти защищала сына и запрещала говорить о цене спасённой жизни.",
        "Ольга вышла на лестницу, затем вернулась. - Долг можно было разделить. Ты разделил только вину.",
        "Она предложила брату самому рассказать взрослой племяннице правду. На этот раз семья должна была выжить без удобного молчания."
      ],
      moral: "Благородная причина не превращает чужое решение в своё."
    },
    hospital_or_letter_reveal: {
      title: "В больничной папке Валентина нашла письмо, которое сын скрывал двенадцать лет",
      paragraphs: [
        "- Почему здесь имя моего отца? - спросила Валентина у сына, сжимая выписку.",
        "В коридоре пахло лекарствами и яблоками из чьей-то сумки. Сын сидел на пластиковом стуле и тёр ладонью лоб.",
        "Отец якобы ушёл из семьи, когда Валентине было десять. Но в папке лежали квитанции за лечение матери и его письма: он приезжал каждый месяц, а мать запрещала встречаться с дочерью.",
        "Сын знал правду с шестнадцати лет. Бабушка заставила его пообещать, что он не разрушит её версию прошлого.",
        "Последнее письмо не просило прощения. В нём был адрес дома и одна фраза: «Пусть Валя хотя бы узнает, что я не забыл».",
        "По адресу дом оказался пустым, но соседка вынесла коробку с детскими фотографиями Валентины.",
        "Она взяла одну фотографию и сказала сыну: - Семейные тайны заканчиваются здесь. Моим внукам мы будем говорить правду."
      ],
      moral: "Чужая обида не должна становиться наследством для детей."
    },
    neighbor_witness: {
      title: "Соседка рассказала Татьяне, кто на самом деле ухаживал за её матерью",
      paragraphs: [
        "- Таня, ты правда думаешь, что брат ухаживал за мамой один? - спросила соседка у лифта.",
        "Из квартиры уже вынесли мебель, но возле двери оставался старый коврик. После похорон брат потребовал большую часть наследства за три года ухода.",
        "Соседка достала тетрадь. Она записывала показания счётчиков и дни, когда приходила социальная работница.",
        "Брат навещал мать раз в неделю, а основную заботу взяла на себя женщина из соседнего района. Но и брат каждый месяц привозил продукты, хотя боялся вида крови и не умел менять повязки.",
        "Татьяна отказалась делить людей на героев и злодеев. У нотариуса она показала записи и предложила считать только реальные расходы.",
        "Брат долго молчал, затем убрал из заявления лишнюю сумму. Его заслуга была настоящей, но не такой большой, как его рассказ.",
        "Уходя, Татьяна вернула соседке тетрадь. - Спасибо. Маме была нужна помощь, а нам теперь нужна честность."
      ],
      moral: "Свидетель правды иногда важнее громких семейных заслуг."
    },
    child_question_hook: {
      title: "Один вопрос внука заставил Марту достать старый семейный фотоальбом",
      paragraphs: [
        "- Бабушка, почему папа на этой фотографии называет другую женщину мамой? - спросил семилетний Миша.",
        "Марта замерла с чашкой в руке. На столе остывали сырники, а её взрослый сын Андрей слишком быстро закрыл альбом.",
        "На снимке рядом с мальчиком стояла молодая женщина, удивительно похожая на Марту. На обороте была дата за год до официального рождения Андрея.",
        "Женщина оказалась сестрой Марты. Она родила совсем юной, а семья записала ребёнка на Марту, чтобы избежать пересудов. Через несколько лет сестра погибла.",
        "Андрей знал правду с шестнадцати лет и молчал, чтобы не ранить женщину, которая его вырастила. Но молчание превратило любовь в постоянный страх.",
        "- Я боялась, что ты перестанешь считать меня мамой, - сказала Марта. - А я боялся, что ты перестанешь считать меня своим, - ответил Андрей.",
        "Миша снова открыл альбом. - Значит, у папы было две мамы? Марта кивнула: - Да. И сегодня мы наконец можем помнить обеих."
      ],
      moral: "Правда не уменьшает любовь, если любовь была настоящей."
    },
    inheritance_document_twist: {
      title: "У нотариуса Наталья заметила исправленную дату в завещании матери",
      paragraphs: [
        "- Мама не могла подписать это в четверг. В четверг она была без сознания, - сказала Наталья.",
        "В кабинете щёлкали старые часы. По завещанию дом переходил брату, хотя мать обещала дочери комнату с семейными письмами.",
        "Экспертиза подтвердила подпись, но дату дописали другой ручкой. Брат признался, что перенёс число, чтобы документ приняли без новой справки.",
        "Главная неожиданность была в приложении: мать оставила дом сыну, потому что Наталье раньше тайно купила квартиру после развода.",
        "Подделанная дата оставалась нарушением. Однако спор о любви оказался сложнее спора о собственности.",
        "Наталья предложила оформить всё законно и передать ей коробки с письмами. Брат впервые за вечер посмотрел ей в глаза и согласился.",
        "У выхода она сказала: - Дом остаётся тебе. Но больше не исправляй прошлое ручкой. Оно всё равно проступает через бумагу."
      ],
      moral: "Наследство показывает не только цену вещей, но и цену семейной честности."
    },
    old_photo_reveal: {
      title: "Дата на старой фотографии изменила память Нины об отце",
      paragraphs: [
        "Дата на обороте фотографии была написана почерком отца. В тот день он якобы находился в другом городе.",
        "Нина сидела у старого шкафа. На снимке отец держал за руку мальчика, а старшая сестра просила убрать фотографию обратно.",
        "- У папы была другая семья? - спросила Нина. Сестра ответила: - У него был сын до брака с мамой.",
        "Мальчик тяжело болел. Отец ездил к нему много лет и скрывал это, потому что мать Нины поставила условие: новая семья или прошлое.",
        "Сестра рассказала, что мальчик умер подростком, а отец после этого больше никогда не праздновал день рождения.",
        "Они написали его матери без обвинений. Через неделю пришёл конверт с копией той же фотографии и коротким спасибо за память.",
        "Нина поставила снимок на полку. Отец оказался не безупречным, но впервые стал для неё живым человеком."
      ],
      moral: "Правда о близком иногда не разрушает память, а возвращает ей человеческое лицо."
    },
    missed_call_or_voice_message: {
      title: "Пропущенный звонок вывел Елену на тайну, которую муж скрывал несколько месяцев",
      paragraphs: [
        "Телефон мужа снова высветил незнакомый номер. На этот раз Елена услышала голосовое сообщение.",
        "Женщина просила срочно привезти документы на ребёнка. В комнате работал телевизор, но Елена слышала только собственное дыхание.",
        "- Сколько лет ребёнку? - спросила она, когда муж вошёл. Он прислонился к двери. - Двенадцать.",
        "Это была дочь погибшего друга. Муж когда-то обещал помогать семье, но скрывал переводы, боясь, что Елена будет против.",
        "Елена попросила показать переписку и познакомить её с матерью девочки. Та пыталась вернуть часть денег, а муж отказывался.",
        "Тайная история оказалась не романом, а плохо устроенной добротой. Но добрый поступок не отменял месяцев лжи.",
        "Домой Елена вернулась поздно. - Помогать будем вместе. Но следующую тайну ты будешь объяснять уже закрытой двери."
      ],
      moral: "Добрый поступок перестаёт быть добрым к семье, если ради него приходится лгать."
    }
  };
  const frame = frames[diversity.frame_id] || frames.object_reveal;
  const paragraphCount = length === "short" ? 5 : frame.paragraphs.length;
  const selected = frame.paragraphs.slice(0, paragraphCount);
  if (selected[selected.length - 1] !== frame.paragraphs[frame.paragraphs.length - 1]) {
    selected[selected.length - 1] = frame.paragraphs[frame.paragraphs.length - 1];
  }
  return {
    title: frame.title,
    hook: frame.paragraphs.slice(0, 2).join("\n\n"),
    full_story: selected.join("\n\n"),
    moral: frame.moral,
    target_length: storyLengthPlan(length).target,
    keyword_note: "",
    emotion
  };
}

function storyCategoryProfile(category, seed) {
  const normalized = normalizeResearchCategory(category);
  const profiles = {
    betrayal: {
      title_objects: ["a grocery receipt", "a second phone", "a hotel key card", "a bank transfer"],
      settings: ["a small apartment kitchen", "a quiet family dinner", "a rainy bus stop", "a modest birthday party"],
      conflicts: ["a wife thinks her husband has betrayed her", "a daughter discovers her father's double life", "a sister learns why the family savings disappeared"],
      turns: ["the secret was not an affair, but a sacrifice made to protect someone sick", "the money went to a child nobody in the family knew about", "the person who looked guilty had been covering for someone weaker"],
      morals: ["The first truth can wound, but the whole truth can change the heart."]
    },
    "mother in law": {
      title_objects: ["an old apron pocket", "a locked drawer", "a soup recipe", "a folded hospital bill"],
      settings: ["a cramped kitchen", "a Sunday lunch", "a village courtyard", "a hallway outside the apartment"],
      conflicts: ["a daughter-in-law believes her mother-in-law is trying to ruin the marriage", "two women fight over the son's loyalty", "a family meal turns into a quiet humiliation"],
      turns: ["the older woman was hiding a debt she took on for the young couple", "the harsh words came from fear, not hatred", "the daughter-in-law finds proof that the mother-in-law defended her for years"],
      morals: ["Sometimes the hardest person in the family is also the one who carried the most pain."]
    },
    inheritance: {
      title_objects: ["a will", "a house key", "a dusty envelope", "a notebook with names"],
      settings: ["an old family house", "a notary office", "a cold stairwell", "a kitchen after the funeral"],
      conflicts: ["siblings argue over a house before the funeral flowers fade", "a daughter is cut out of the will", "a son returns only when money is mentioned"],
      turns: ["the smallest inheritance contains the only thing that matters", "the excluded child had already received the greatest sacrifice", "the house was left to the person who had quietly cared for everyone"],
      morals: ["Inheritance reveals not only what people own, but what they value."]
    },
    love: {
      title_objects: ["a letter", "a train ticket", "a photo", "a wedding ring"],
      settings: ["a station platform", "a hospital corridor", "a quiet cafe", "a bench near an old house"],
      conflicts: ["two people meet after decades of silence", "a woman learns why her first love vanished", "a husband and wife almost separate after one careless sentence"],
      turns: ["the silence was forced by a family promise", "the lost letter finally reaches the person it was meant for", "love returns as forgiveness, not as a fairy tale"],
      morals: ["Real love is not always loud; sometimes it waits in silence until truth is safe."]
    },
    revenge: {
      title_objects: ["a recording", "a receipt", "a court letter", "a photograph"],
      settings: ["a family celebration", "a workplace office", "a shared apartment", "a courthouse hallway"],
      conflicts: ["a quiet woman is humiliated by relatives", "a brother takes what was not his", "a neighbor spreads a lie that ruins a family"],
      turns: ["the revenge is not cruelty, but calm proof of the truth", "the person everyone mocked becomes the one who saves the house", "justice arrives through dignity, not shouting"],
      morals: ["The strongest answer is sometimes a quiet truth that cannot be denied."]
    }
  };
  const profile = profiles[normalized] || {
    title_objects: ["an old envelope", "a kitchen note", "a forgotten key", "a family photograph"],
    settings: ["a modest kitchen", "a family dinner", "a hospital corridor", "an old house"],
    conflicts: ["a family argument reveals a secret", "an adult child learns why a parent stayed silent", "a small decision divides the family"],
    turns: ["the person who seemed guilty had been protecting someone else", "the secret changes how everyone remembers the past", "forgiveness comes only after the hardest truth is spoken"],
    morals: ["Family truth can arrive late, but it can still heal what silence broke."]
  };
  return {
    category: normalized,
    object: pick(profile.title_objects, `${seed}:object`),
    setting: pick(profile.settings, `${seed}:setting`),
    conflict: pick(profile.conflicts, `${seed}:conflict`),
    turn: pick(profile.turns, `${seed}:turn`),
    moral: pick(profile.morals, `${seed}:moral`)
  };
}

function topResearchSignalsForStory(category, limit = 8) {
  const normalized = normalizeResearchCategory(category);
  const all = readResearchStories()
    .map((item) => ({
      ...item,
      combined_score: Number(item.viral_score || 0) + Number(item.similarity_score || 0)
    }))
    .sort((a, b) => b.combined_score - a.combined_score);
  const byCategory = all.filter((item) => String(item.category || "").toLowerCase() === normalized);
  const liveTavily = byCategory.filter((item) => item.source_status === "live_search" && /tavily/i.test(item.provider || ""));
  const liveAny = byCategory.filter((item) => item.source_status === "live_search");
  const selected = (liveTavily.length ? liveTavily : liveAny.length ? liveAny : byCategory.length ? byCategory : all).slice(0, limit);
  return selected.map((item) => ({
    source: item.source || sourceFromUrl(item.url || item.source_url || ""),
    url: item.url || item.source_url || "",
    emotion: item.emotion || "",
    keywords: Array.isArray(item.keywords) ? item.keywords.slice(0, 8) : [],
    viral_score: Number(item.viral_score || 0),
    similarity_score: Number(item.similarity_score || 0),
    source_status: item.source_status || "",
    provider: item.provider || ""
  }));
}

function bestFacebookPostSignals(limit = 5) {
  return readFacebookPosts()
    .map((post) => ({
      id: post.facebook_post_id || post.id || "",
      permalink_url: post.permalink_url || "",
      total_score: Number(post.total_score || 0),
      likes_count: Number(post.likes_count || 0),
      comments_count: Number(post.comments_count || 0),
      shares_count: Number(post.shares_count || 0),
      link_clicks_count: Number(post.link_clicks_count || 0),
      text_length: String(post.message || "").length,
      hook_style: shortText(String(post.message || "").split(/\n+/).filter(Boolean)[0] || "", 120)
    }))
    .sort((a, b) => b.total_score - a.total_score)
    .slice(0, limit);
}

function researchKeywordBlend(signals) {
  const words = [];
  for (const signal of signals) {
    for (const keyword of signal.keywords || []) {
      if (keyword && !words.includes(keyword)) words.push(keyword);
    }
  }
  return words.slice(0, 10);
}

function buildGeneratedStoryText({ profile, emotion, length, seed, keywords, styleGuidance = {}, emotionGuidance = {}, diversity = null, language = "ru" }) {
  if (diversity?.frame_id) {
    if (String(language || "ru").toLowerCase().startsWith("ru")) {
      return buildRussianGeneratedStoryText({ diversity, emotion, length });
    }
    return buildDiverseGeneratedStoryText({ profile, diversity, emotion, length, keywords, styleGuidance, emotionGuidance });
  }
  const plan = storyLengthPlan(length);
  const hero = pick(["Mara", "Helen", "Nina", "Galina", "Elena", "Tamara"], `${seed}:hero`);
  const relation = pick(["her adult son", "her husband", "her daughter-in-law", "her younger sister", "her late mother's neighbor"], `${seed}:relation`);
  const witness = pick(["the kettle was still boiling", "nobody touched the tea", "the phone kept buzzing on the table", "the window was open to the evening rain"], `${seed}:witness`);
  const settingLower = String(profile.setting || "").toLowerCase();
  const domesticDetail = pick(["the tea had gone cold", "a chipped cup stood near her elbow", "someone had left wet shoes by the door", "the old kitchen clock ticked too loudly"], `${seed}:detail`);
  const transitDetail = pick(["a bus ticket was turning soft from the rain", "her shopping bag had slipped against the bench", "headlights moved across the wet pavement", "the timetable shook in the wind"], `${seed}:transit-detail`);
  const hospitalDetail = pick(["the corridor smelled faintly of antiseptic", "a plastic chair creaked under her coat", "someone's discharge papers lay folded in half", "the vending machine hummed too loudly"], `${seed}:hospital-detail`);
  const eventDetail = pick(["paper plates were still on the table", "a half-cut cake stood untouched", "someone had turned the music down", "the children had gone quiet in the next room"], `${seed}:event-detail`);
  const stairwellDetail = pick(["the stairwell light flickered above her", "a neighbor's door clicked shut upstairs", "dust gathered along the concrete step", "the cold handrail left a mark on her palm"], `${seed}:stairwell-detail`);
  const officeDetail = pick(["a stack of documents lay crooked on the desk", "the stamp pad was still open", "the notary's clock sounded too loud", "someone had forgotten a cheap pen beside the papers"], `${seed}:office-detail`);
  const everydayDetail = /bus|stop|station|platform/.test(settingLower)
    ? transitDetail
    : /hospital|corridor/.test(settingLower)
      ? hospitalDetail
      : /stairwell|hallway/.test(settingLower)
        ? stairwellDetail
        : /office|notary/.test(settingLower)
          ? officeDetail
      : /party|dinner|lunch|celebration/.test(settingLower)
        ? eventDetail
        : domesticDetail;
  const objectAnchor = /bus|stop|station|platform/.test(settingLower)
    ? "beside a wet ticket and her shopping bag"
    : /hospital|corridor/.test(settingLower)
      ? "beside folded hospital papers"
      : /stairwell|hallway/.test(settingLower)
        ? "on the concrete step beside her shopping bag"
        : /office|notary/.test(settingLower)
          ? "beside a stack of unsigned papers"
      : /party|dinner|lunch|celebration/.test(settingLower)
        ? "beside the paper plates and cold tea"
        : "next to the cold tea";
  const settingPhrase = /bus|stop|station|platform/.test(settingLower)
    ? `on the bench at ${profile.setting}`
    : /hospital|corridor/.test(settingLower)
      ? `on a plastic chair in ${profile.setting}`
      : /stairwell|hallway/.test(settingLower)
        ? `on the concrete step in ${profile.setting}`
        : /office|notary/.test(settingLower)
          ? `on the desk in ${profile.setting}`
    : /party|dinner|lunch|celebration/.test(settingLower)
      ? `on the table during ${profile.setting}`
      : `in ${profile.setting}`;
  const conflictScene = String(profile.conflict || "")
    .replace("a daughter is cut out of the will", "a daughter being cut out of the will")
    .replace("siblings argue over a house before the funeral flowers fade", "siblings arguing over a house before the funeral flowers had faded")
    .replace("a son returns only when money is mentioned", "a son returning only when money was mentioned");
  const sceneDetail = everydayDetail ? everydayDetail.charAt(0).toUpperCase() + everydayDetail.slice(1) : "";
  const peakEmotion = emotionGuidance.peak_emotion || "shock";
  const endingEmotion = emotionGuidance.ending_emotion || "relief";
  const recoveryBeat = endingEmotion === "justice"
    ? "not because someone shouted louder, but because the truth finally had a place to stand"
    : endingEmotion === "hope"
      ? "not because everything was fixed, but because someone finally chose not to run away"
      : "not because the pain vanished, but because the silence finally loosened its grip";
  const storyFrames = [
    {
      title: `${hero} found ${profile.object}, and the whole family suddenly went silent`,
      hook: `${hero} noticed ${profile.object} before anyone else did.\n\nIt was lying ${settingPhrase}, ${objectAnchor}, and even ${relation} suddenly stopped talking.\n\n"Who put this here?" she asked. No one answered.`,
      paragraphs: null
    },
    {
      title: `${hero} asked one simple question, and ${relation} put the cup down with shaking hands`,
      hook: `"Who paid for this?" ${hero} asked.\n\nThe question was quiet. That was why it frightened everyone more than a shout.\n\n${profile.object} lay ${settingPhrase}, and nobody at the table wanted to look at it.`,
      paragraphs: null
    },
    {
      title: `Everyone blamed ${hero} until ${profile.object} showed what really happened`,
      hook: `${hero} came prepared to apologize.\n\nShe had even practiced the words on the way there, swallowing her pride one sentence at a time.\n\nThen she saw ${profile.object}, and the apology died before it reached her mouth.`,
      paragraphs: null
    },
    {
      title: `${relation} begged ${hero} not to open it. That was the moment she knew the family secret was real`,
      hook: `"Leave it alone," ${relation} said.\n\nNot angry. Not loud. Just tired in a way that made ${hero} stop breathing for a second.\n\nBut ${profile.object} was already in her hand.`,
      paragraphs: null
    }
  ];
  const frame = pick(storyFrames, `${seed}:frame`);
  const title = frame.title;
  const hook = frame.hook;
  const frameParagraphs = {
    object_reveal: [
      hook,
      `For years, ${hero} had been the one who smoothed every quarrel over. She made tea, changed the subject, wiped the table twice if her hands were shaking, and pretended family peace did not cost her anything.`,
      `But that evening was different. ${sceneDetail}, ${witness}, and what began as ${conflictScene} turned into a silence so heavy that even the chairs seemed too loud when someone moved.`,
      `${hero} picked up ${profile.object}. At first it looked ordinary. Then she saw one detail that did not belong, and her fingers tightened around the edge.`,
      `"Tell me this is not true," she said.\n\n${relation} looked at the floor.\n\n"Not here," came the answer.\n\n"Here," ${hero} said. "I've been quiet long enough."`,
      `The first explanation hurt her pride. The second hurt her heart. Everyone had a version of the truth, and every version made someone else look cruel.`,
      `Then ${relation} finally spoke. The words came slowly, not like a confession from a film, but like something tired and human. ${profile.turn}. That was the ${peakEmotion} moment: quiet, sharp, and impossible to pretend away.`,
      `${hero} sat down because standing suddenly felt impossible. Anger was still there, but now it had names, dates, unpaid bills, old fear, and one decision nobody had dared to explain.`,
      `No one cried loudly. That would have been easier. Instead, they sat with cold tea between them while the truth moved around the table from face to face.`,
      `By midnight, nobody had won the argument. Still, something important had shifted: they were no longer fighting over the surface of the story.`,
      `In the morning, ${hero} put ${profile.object} back on the table and asked, softer this time, "What do we do with the truth now?"`,
      `No one had an easy answer. But for the first time in years, they stayed in the same room long enough to look for one, ${recoveryBeat}. ${profile.moral}`
    ],
    question_first: [
      hook,
      `${domesticDetail.charAt(0).toUpperCase() + domesticDetail.slice(1)}. Nobody moved to fix it. That alone told ${hero} that this was not a small mistake.`,
      `The argument had started as ${conflictScene}, the kind of family quarrel people pretend is about manners when it is really about old wounds.`,
      `${hero} did not wave ${profile.object} in the air. She placed it flat on the table, turned it so everyone could see, and waited.`,
      `"Say it plainly," she told ${relation}.\n\n"I was going to," came the reply.\n\n"No," ${hero} said. "You were going to wait until I stopped asking."`,
      `That sentence changed the room. The faces around her were familiar, but their silence was not.`,
      `${relation} finally gave the answer nobody expected: ${profile.turn}. The truth did not arrive like thunder. It arrived like a bill nobody could pay.`,
      `${hero} wanted to be angry at one person. It would have been simpler. But the story had too many hands on it, and some of those hands had been trying to protect her.`,
      `For a while they only listened to the rain and the small sounds people make when they are ashamed to breathe too loudly.`,
      `The worst part was not the secret. It was realizing how many ordinary days had been built around it.`,
      `Before leaving, ${hero} pushed ${profile.object} back toward ${relation}. "Next time," she said, "trust me with the truth before it turns into poison."`,
      `Nobody promised that everything would be fine. But the next silence between them was softer, ${recoveryBeat}. ${profile.moral}`
    ],
    apology_reversal: [
      hook,
      `${hero} had spent the whole morning telling herself to be sensible. Families make mistakes. People speak sharply. Pride ruins more homes than poverty ever could.`,
      `Then ${sceneDetail}. She heard ${witness}, saw ${profile.object}, and understood that the quarrel had never really been about ${conflictScene}.`,
      `She remembered every time someone had said, "Do not make a scene." Now she wondered whose comfort that sentence had been protecting.`,
      `"I came here to say sorry," ${hero} said.\n\n${relation} looked up too quickly.\n\n"For what?"\n\n"For believing the version that made me look cruel."`,
      `That was when the room broke open. Not loudly. No one slammed a door. The truth was worse because it sounded ordinary.`,
      `${relation} admitted what had been hidden: ${profile.turn}. The confession changed the shape of every memory ${hero} had carried.`,
      `She did not forgive anyone right away. Real forgiveness would have been too neat, and this was not neat. It smelled like cold tea, wet coats, and years of avoiding one subject.`,
      `Still, ${hero} noticed something she had missed before: shame on one face, fear on another, and relief on the face of the person everyone had blamed.`,
      `For the first time, she stopped asking who had hurt her most and started asking who had been left alone with the burden.`,
      `She folded ${profile.object} carefully, not because it was precious, but because it was proof that the family could not go back to pretending.`,
      `When she walked out, she was not healed. But she was no longer fooled, ${recoveryBeat}. ${profile.moral}`
    ],
    forbidden_object: [
      hook,
      `${hero} almost obeyed. Old habits are strange that way: even at her age, one tired voice from the family could make her feel like a child caught touching something forbidden.`,
      `But then ${sceneDetail}. The room smelled of ordinary life, yet everyone stood as if a judge had entered.`,
      `${profile.object} was small enough to hide in a drawer. The damage around it was not small at all.`,
      `"If this is nothing," ${hero} said, "why are you afraid of me reading it?"\n\nNo one corrected the word afraid.`,
      `The answer came in pieces. A date. A name. A payment. A visit nobody had mentioned. Each piece landed harder than the last.`,
      `At the center was ${profile.turn}. The reveal was not clean justice. It was messy, human, and full of choices made by people who were scared.`,
      `${hero} felt the ${peakEmotion} rise in her throat. She wanted to accuse someone, but the first person she looked at was already crying without a sound.`,
      `That softened nothing, but it explained something. Sometimes explanation is not forgiveness. Sometimes it is only the first crack in the wall.`,
      `They sat down because standing had become too dramatic for what came next: slow questions, ugly answers, and one apology that sounded almost too late.`,
      `${hero} kept ${profile.object} beside her palm until morning, a reminder that silence had done enough damage.`,
      `By sunrise, the family was not repaired. But the lie had lost its power, ${recoveryBeat}. ${profile.moral}`
    ]
  };
  const paragraphVariants = [frameParagraphs.object_reveal, frameParagraphs.question_first, frameParagraphs.apology_reversal, frameParagraphs.forbidden_object];
  const paragraphs = paragraphVariants[storyFrames.indexOf(frame)] || frameParagraphs.object_reveal;
  let selected = paragraphs.slice(0, plan.paragraphs);
  if (plan.paragraphs <= 3) {
    selected = [paragraphs[0], paragraphs[6], paragraphs[11]].slice(0, plan.paragraphs);
  } else if (plan.paragraphs === 4) {
    selected = [paragraphs[0], paragraphs[2], paragraphs[6], paragraphs[11]];
  } else if (plan.paragraphs === 5) {
    selected = [paragraphs[0], paragraphs[1], paragraphs[2], paragraphs[6], paragraphs[11]];
  }
  if (!selected.some((paragraph) => paragraph.includes(profile.moral))) selected[selected.length - 1] = profile.moral;
  const keywordLine = keywords.length ? `\n\nResearch signal themes used only as inspiration: ${keywords.slice(0, 5).join(", ")}.` : "";
  return {
    title,
    hook,
    full_story: selected.join("\n\n"),
    moral: profile.moral,
    target_length: plan.target,
    keyword_note: keywordLine,
    emotion
  };
}

function imagePromptForGeneratedStory(story, profile) {
  return [
    "Фотореалистичная бытовая документальная фотография без сказочной постановочности.",
    `Сцена: ${telegramRuLabel(profile.setting)}, эмоциональный момент «${telegramRuLabel(story.emotion)}», обычный семейный конфликт.`,
    "Персонажи: правдоподобные люди 45-70 лет, естественные лица, скромная одежда, жилой домашний интерьер.",
    `Ключевой предмет: ${telegramRuLabel(profile.object)}.`,
    "Настроение: напряжённое, но человечное; тёплый бытовой свет; объектив 35 мм; без текста, водяных знаков, мультяшности и пластиковой кожи."
  ].join(" ");
}

function latestGeneratedDraftItems(limit = 10) {
  return [...readGeneratedStories()]
    .sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0))
    .slice(0, limit);
}

function generatedDraftByRef(ref) {
  const value = String(ref || "").trim();
  if (!value) return null;
  if (/^\d+$/.test(value)) return latestGeneratedDraftItems(10)[Number(value) - 1] || null;
  return readGeneratedStories().find((story) => story.id === value) || null;
}

function extractImageSceneSignals(story = {}) {
  const text = `${story.title || ""} ${story.hook || ""} ${story.full_story || ""} ${story.image_prompt || ""}`.toLowerCase();
  const setting = /kitchen|tea|kettle|table|кухн|чай|стол/.test(text)
    ? "скромная кухня в квартире"
    : /hospital|corridor/.test(text)
      ? "больничный коридор"
      : /station|train|platform/.test(text)
        ? "железнодорожная платформа"
        : /house|home|apartment|room/.test(text)
          ? "обычная семейная квартира"
          : "живой бытовой домашний интерьер";
  const timeOfDay = /midnight|night/.test(text)
    ? "поздний вечер"
    : /morning/.test(text)
      ? "раннее утро"
      : /rain|evening/.test(text)
        ? "дождливый вечер"
        : "мягкий вечерний свет";
  const emotion = story.emotion || detectResearchEmotion(text, story.category || "");
  const characters = /mother-in-law|daughter-in-law/.test(text)
    ? "пожилая свекровь и молодая невестка с естественными лицами"
    : /husband|wife/.test(text)
      ? "муж и жена среднего возраста сидят поодаль с заметным напряжением"
      : /son|daughter/.test(text)
        ? "пожилая женщина и взрослый ребёнок в напряжённый семейный момент"
        : "двое или трое обычных взрослых 45-70 лет во время семейного конфликта";
  const visualConflict = /receipt|phone|card|letter|envelope|will|key|photo/.test(text)
    ? "небольшой найденный предмет на столе становится эмоциональным центром"
    : "молчаливое семейное противостояние, герои избегают взгляда друг друга";
  const mainScene = `${characters}; место: ${setting}; ${visualConflict}`;
  return {
    main_scene: mainScene,
    characters,
    emotion,
    setting,
    time_of_day: timeOfDay,
    visual_conflict: visualConflict
  };
}

function imagePromptVariant(story, signals, style) {
  const styleText = {
    realistic_cinematic: "реалистичная кинематографичная документальная фотография, естественные цвета, объектив 35 мм, правдоподобная кожа",
    dramatic_facebook_cover: "драматичная обложка истории для Facebook, сильный эмоциональный крючок, ясная композиция, заметная миниатюра",
    emotional_close_up: "эмоциональный крупный план, выразительный взгляд, сдержанные слёзы, малая глубина резкости, камерный бытовой реализм"
  }[style] || style;
  return [
    styleText,
    `Заголовок истории: ${story.title}.`,
    `Главная сцена: ${signals.main_scene}.`,
    `Персонажи: ${signals.characters}.`,
    `Эмоция: ${telegramRuLabel(signals.emotion)}.`,
    `Место: ${signals.setting}.`,
    `Время суток: ${signals.time_of_day}.`,
    `Визуальный конфликт: ${signals.visual_conflict}.`,
    "Фотореализм, обычные люди 40-70 лет, скромная одежда, настоящие домашние детали, естественные несовершенные лица.",
    "Без текста, субтитров, логотипа, водяного знака, мультяшности, глянцевых пластиковых лиц и лишних пальцев."
  ].join(" ");
}

async function createImagePromptsForGeneratedDraft(ref = "1") {
  const draft = generatedDraftByRef(ref);
  if (!draft) {
    return {
      ok: false,
      code: "draft_not_found",
      message: "Черновик не найден. Используйте /черновики, чтобы увидеть номера."
    };
  }
  const signals = extractImageSceneSignals(draft);
  const styles = ["realistic_cinematic", "dramatic_facebook_cover", "emotional_close_up"];
  const now = new Date().toISOString();
  const created = styles.map((style) => ({
    id: crypto.randomUUID(),
    draft_id: draft.id,
    generated_story_id: draft.id,
    story_title: draft.title,
    prompt: imagePromptVariant(draft, signals, style),
    style,
    status: "needs_approval",
    created_at: now,
    updated_at: now,
    approval_required: true,
    publish_allowed: false,
    generated_image_url: "",
    visual_analysis: signals
  }));
  const next = [...created, ...readImageQueue()];
  await writeImageQueue(next);
  return {
    ok: true,
    module: "Image Generator v2",
    draft_id: draft.id,
    draft_title: draft.title,
    created_count: created.length,
    prompts: created,
    queue: next,
    safety: {
      prompt_only: true,
      image_generation_enabled: false,
      approval_required: true,
      publish_allowed: false
    }
  };
}

function latestImageQueueItems(limit = 10) {
  return [...readImageQueue()]
    .sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0))
    .slice(0, limit);
}

function imageQueueItemByNumber(numberText) {
  const index = Number(numberText);
  if (!Number.isInteger(index) || index < 1) return null;
  return latestImageQueueItems(10)[index - 1] || null;
}

function imageQueueItemByRef(ref = "1") {
  return imageQueueItemByNumber(ref) || readImageQueue().find((item) => item.id === ref) || null;
}

async function updateImageQueueStatusByRef(ref = "1", status) {
  const prompt = imageQueueItemByRef(ref);
  if (!prompt) return null;
  const updated = readImageQueue().map((item) => item.id === prompt.id
    ? {
        ...item,
        status,
        approval_required: true,
        publish_allowed: false,
        updated_at: new Date().toISOString()
      }
    : item);
  await writeImageQueue(updated);
  if (status === "approved") {
    await autoSyncProjectBrainV2({ sources: ["images"], reason: "image_prompt_approved" });
  }
  return updated.find((item) => item.id === prompt.id);
}

async function updateImageQueueStatusByNumber(numberText, status) {
  return updateImageQueueStatusByRef(numberText, status);
}

function latestVisualConcepts(limit = 20) {
  return [...readVisualConcepts()]
    .sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0))
    .slice(0, limit);
}

function visualConceptByRef(ref = "1") {
  const index = Number(ref);
  if (Number.isInteger(index) && index >= 1) return latestVisualConcepts(50)[index - 1] || null;
  return readVisualConcepts().find((item) => item.id === ref) || null;
}

function selectedVisualConceptForPackage(packageId = "", draftId = "") {
  return readVisualConcepts()
    .filter((item) => item.status === "selected")
    .filter((item) => (packageId && item.package_id === packageId) || (draftId && item.draft_id === draftId))
    .sort((a, b) => Number(a.rank || 99) - Number(b.rank || 99) || new Date(b.created_at || 0) - new Date(a.created_at || 0))[0] || null;
}

function visualTargetByRef(ref = "1") {
  const packageRef = readinessPackageByRef(ref);
  if (packageRef) {
    const details = publishingPackageDetails(packageRef);
    return {
      target_type: "package",
      package: packageRef,
      draft: details?.draft || null,
      schedule: details?.schedule || null,
      image_prompt: details?.image_prompt || null
    };
  }
  const draft = generatedDraftByRef(ref) || readGeneratedStories().find((item) => item.id === ref) || null;
  if (!draft) return null;
  const pkg = readPublishingPackages().find((item) => item.draft_id === draft.id) || null;
  return {
    target_type: pkg ? "draft_with_package" : "draft",
    package: pkg,
    draft,
    schedule: pkg ? publishingPackageDetails(pkg)?.schedule || null : null,
    image_prompt: pkg ? publishingPackageDetails(pkg)?.image_prompt || null : null
  };
}

function visualStoryText(draft = {}) {
  return [draft.title, draft.hook, draft.full_story, draft.moral, draft.image_prompt]
    .filter(Boolean)
    .join("\n\n");
}

function visualDetectLocation(text = "") {
  const lower = String(text || "").toLowerCase();
  if (/hospital|clinic|corridor|ward|больниц|коридор/i.test(lower)) return "больничный коридор";
  if (/kitchen|tea|table|кухн|чай|стол/i.test(lower)) return "скромная кухня в квартире";
  if (/village|yard|garden|деревн|двор|сад/i.test(lower)) return "деревенский двор у старого дома";
  if (/notary|court|office|document|will|нотари|суд|офис|завещ/i.test(lower)) return "небольшая нотариальная контора с семейными документами";
  if (/train|station|platform|bus|вокзал|станц|автобус/i.test(lower)) return "дождливая платформа вокзала";
  return "обычная жилая квартира";
}

function visualDetectObject(text = "") {
  const lower = String(text || "").toLowerCase();
  if (/letter|envelope|письм|конверт/i.test(lower)) return "старый конверт в дрожащих руках";
  if (/photo|picture|фото|снимок/i.test(lower)) return "старая семейная фотография";
  if (/will|inheritance|document|завещ|наслед|документ/i.test(lower)) return "сложенный документ о наследстве";
  if (/phone|message|call|телефон|сообщ|звон/i.test(lower)) return "телефон с непрочитанным сообщением";
  if (/key|ключ/i.test(lower)) return "старый ключ от квартиры";
  if (/cup|tea|чашк|чай/i.test(lower)) return "остывшая чашка чая на столе";
  return "небольшой личный предмет, раскрывающий тайну";
}

function visualImageDirector(draft = {}, pkg = null) {
  const text = visualStoryText(draft);
  const lower = text.toLowerCase();
  const location = visualDetectLocation(text);
  const object = visualDetectObject(text);
  const emotion = draft.emotion || detectResearchEmotion(text, draft.category || "");
  const ageGroup = /grandmother|elderly|pension|пожил|пенси|бабуш/i.test(lower)
    ? "60-75"
    : /mother|father|husband|wife|мать|отец|муж|жена/i.test(lower)
      ? "45-65"
      : "40-65";
  const characters = /mother-in-law|daughter-in-law|свекров|невест/i.test(lower)
    ? "свекровь и невестка"
    : /son|daughter|сын|дочь/i.test(lower)
      ? "мать и взрослый ребёнок"
      : /husband|wife|муж|жена/i.test(lower)
        ? "муж и жена"
        : "два обычных члена семьи";
  const facialEmotion = /betray|измен|предател/i.test(lower)
    ? "предательство, сдержанная злость, раненое молчание"
    : /inherit|наслед|завещ/i.test(lower)
      ? "потрясение, подозрение, тихий страх"
      : /love|любов/i.test(lower)
        ? "грустная нежность и надежда"
        : "напряжённое любопытство и эмоциональная сдержанность";
  const timeOfDay = /night|midnight|ноч/i.test(lower)
    ? "поздний вечер"
    : /morning|утр/i.test(lower)
      ? "раннее утро"
      : "тёплый вечер";
  const mainScene = `${characters}, возраст ${ageGroup}, место: ${location}, внимание сосредоточено на предмете: ${object}`;
  const emotionalMoment = /secret|тайн|truth|правд/i.test(lower)
    ? "секунда, когда скрытая правда становится явной"
    : /argument|fight|ссор|конфликт/i.test(lower)
      ? "молчаливая пауза после семейного обвинения"
      : "первый момент, когда обычная жизнь превращается в семейное откровение";
  const bestVisualHook = `${object} лежит между людьми, которые больше не могут делать вид, будто ничего не произошло`;
  return {
    main_scene: mainScene,
    emotional_moment: emotionalMoment,
    best_visual_hook: bestVisualHook,
    characters,
    age_group: ageGroup,
    location,
    time_of_day: timeOfDay,
    objects: [object],
    facial_emotion: facialEmotion,
    camera_angle: "документальный ракурс на уровне глаз, объектив 35 мм, лица достаточно близко для считывания эмоций",
    lighting: location.includes("кухн") ? "тёплый бытовой свет кухни" : "мягкий естественный свет из окна",
    composition: "один ясный эмоциональный центр, значимый предмет на переднем плане, незагромождённый фон",
    facebook_thumbnail_strength: clampStyleScore(70 + (object ? 8 : 0) + (facialEmotion.includes("потрясение") ? 8 : 4)),
    package_id: pkg?.id || "",
    draft_id: draft.id || ""
  };
}

function visualConceptPrompt(director, conceptType) {
  const styleMap = {
    cinematic_realism: "фотореалистичный кинематографичный реализм, документальная семейная драма, естественные лица и правдоподобная кожа",
    emotional_close_up: "фотореалистичный эмоциональный крупный план, выразительный взгляд, видимые руки, реалистичная малая глубина резкости",
    family_conflict_scene: "фотореалистичная сцена семейного конфликта, два человека за столом, напряжение в языке тела",
    mysterious_object_reveal: "фотореалистичное раскрытие тайны через предмет: находка на переднем плане, потрясённые лица позади",
    facebook_cover_style: "фотореалистичная обложка истории для Facebook, сильная композиция миниатюры, ясная эмоция"
  };
  return [
    styleMap[conceptType],
    `Сцена: ${director.main_scene}.`,
    `Эмоциональный момент: ${director.emotional_moment}.`,
    `Визуальный крючок: ${director.best_visual_hook}.`,
    `Персонажи: ${director.characters}, возрастная группа ${director.age_group}.`,
    `Место: ${director.location}, ${director.time_of_day}.`,
    `Эмоция на лицах: ${director.facial_emotion}.`,
    `Ракурс: ${director.camera_angle}.`,
    `Освещение: ${director.lighting}.`,
    `Композиция: ${director.composition}.`,
    "Аудитория: читатели Facebook 40-65+.",
    "Без текста, логотипов, водяного знака, мультяшности, глянцевой кожи, искажённых рук и неестественных улыбок."
  ].join(" ");
}

function buildVisualConceptsFromDirector(director) {
  const types = [
    ["cinematic_realism", "Кинематографичный реализм", "Правдоподобная бытовая сцена с живыми лицами и сильной атмосферой."],
    ["emotional_close_up", "Эмоциональный крупный план", "Близкий человеческий момент, в центре которого эмоция лица и найденный предмет."],
    ["family_conflict_scene", "Сцена семейного конфликта", "Более широкий план комнаты или стола, показывающий напряжение между героями."],
    ["mysterious_object_reveal", "Раскрытие тайны через предмет", "Предмет, хранящий тайну, становится главным визуальным крючком."],
    ["facebook_cover_style", "Обложка для Facebook", "Чёткое контрастное изображение, которое легко считывается на экране телефона."]
  ];
  return types.map(([conceptType, title, description]) => {
    const objectBoost = conceptType === "mysterious_object_reveal" ? 10 : 0;
    const faceBoost = conceptType === "emotional_close_up" ? 9 : 0;
    const conflictBoost = conceptType === "family_conflict_scene" ? 8 : 0;
    const coverBoost = conceptType === "facebook_cover_style" ? 7 : 0;
    const ctrScore = clampStyleScore(director.facebook_thumbnail_strength + objectBoost + faceBoost + coverBoost - (conceptType === "cinematic_realism" ? 2 : 0));
    const emotionScore = clampStyleScore(68 + faceBoost + conflictBoost + (director.facial_emotion.includes("shock") ? 7 : 4));
    const realismScore = clampStyleScore(82 - coverBoost + (conceptType === "cinematic_realism" ? 8 : 0));
    const riskScore = clampStyleScore(18 + coverBoost + (conceptType === "family_conflict_scene" ? 4 : 0) - (conceptType === "cinematic_realism" ? 3 : 0));
    return {
      id: crypto.randomUUID(),
      draft_id: director.draft_id || "",
      package_id: director.package_id || "",
      concept_type: conceptType,
      title,
      description,
      prompt: visualConceptPrompt(director, conceptType),
      ctr_score: ctrScore,
      emotion_score: emotionScore,
      realism_score: realismScore,
      risk_score: riskScore,
      rank: 0,
      status: "draft",
      critic_notes: {},
      created_at: new Date().toISOString()
    };
  });
}

function visualCriticRankConcepts(concepts = [], director = {}) {
  const ranked = [...concepts]
    .map((item) => ({
      ...item,
      critic_total: Number(item.ctr_score || 0) * 0.38 + Number(item.emotion_score || 0) * 0.3 + Number(item.realism_score || 0) * 0.22 - Number(item.risk_score || 0) * 0.18
    }))
    .sort((a, b) => b.critic_total - a.critic_total)
    .map((item, index) => ({
      ...item,
      rank: index + 1,
      critic_notes: {
        why: index === 0
          ? `Самая сильная концепция: она объединяет понятный визуальный крючок и хорошо читаемую эмоцию для ленты Facebook.`
          : "Концепция слабее: в ней менее ясный фокус, слабее эмоциональная близость или выше риск постановочного кадра.",
        attractors: [
          director.objects?.[0] || "revealing object",
          director.facial_emotion || "visible emotion",
          director.location || "ordinary domestic location"
        ],
        avoid: [
          "слишком глянцевый рекламный вид",
          "пластмассовые лица",
          "слишком много людей в кадре",
          "текст внутри изображения"
        ],
        critic_total: Math.round(item.critic_total)
      }
    }));
  return ranked;
}

async function createVisualConceptsForRef(ref = "1") {
  const target = visualTargetByRef(ref);
  if (!target?.draft) {
    return {
      ok: false,
      module: "Visual Intelligence v1",
      code: "draft_or_package_not_found",
      message: "Draft/package not found. Use /drafts or /packages to see current numbers.",
      safety: { real_image_generation: false, facebook_posting: false, autopublishing: false }
    };
  }
  const director = visualImageDirector(target.draft, target.package);
  const concepts = visualCriticRankConcepts(buildVisualConceptsFromDirector(director), director);
  const next = [...concepts, ...readVisualConcepts()];
  await writeVisualConcepts(next);
  return {
    ok: true,
    module: "Visual Intelligence v1",
    target_type: target.target_type,
    draft_id: target.draft.id,
    package_id: target.package?.id || "",
    image_director: director,
    concepts,
    image_critic: {
      best_concept_id: concepts[0]?.id || "",
      best_concept_title: concepts[0]?.title || "",
      why_best: concepts[0]?.critic_notes?.why || "",
      weak_concepts: concepts.slice(1).map((item) => ({
        id: item.id,
        title: item.title,
        reason: item.critic_notes?.why || ""
      })),
      visual_elements_that_may_attract: [director.best_visual_hook, director.facial_emotion, director.location].filter(Boolean),
      what_to_avoid: concepts[0]?.critic_notes?.avoid || []
    },
    safety: { real_image_generation: false, openai_images_called: false, facebook_posting: false, autopublishing: false }
  };
}

async function selectVisualConcept(ref = "1") {
  const concept = visualConceptByRef(ref);
  if (!concept) return null;
  const next = readVisualConcepts().map((item) => {
    const sameTarget = (concept.package_id && item.package_id === concept.package_id) || (!concept.package_id && concept.draft_id && item.draft_id === concept.draft_id);
    if (item.id === concept.id) return { ...item, status: "selected" };
    if (sameTarget && item.status === "selected") return { ...item, status: "draft" };
    return item;
  });
  await writeVisualConcepts(next);
  return next.find((item) => item.id === concept.id) || null;
}

function buildVisualIntelligenceDashboardData() {
  const concepts = latestVisualConcepts(50);
  const selected = concepts.filter((item) => item.status === "selected");
  const avgCtr = concepts.length ? Math.round(concepts.reduce((sum, item) => sum + Number(item.ctr_score || 0), 0) / concepts.length) : 0;
  return {
    ok: true,
    module: "Visual Intelligence v1",
    latest_concepts: concepts,
    selected_concepts: selected,
    concepts_count: readVisualConcepts().length,
    selected_count: readVisualConcepts().filter((item) => item.status === "selected").length,
    average_ctr_score: avgCtr,
    top_visual_hooks: countBy(concepts, (item) => item.concept_type || "unknown").slice(0, 8),
    safety: { real_image_generation: false, openai_images_called: false, facebook_posting: false, autopublishing: false }
  };
}

function latestVisualQualityReviews(limit = 20) {
  return [...readVisualQualityReviews()]
    .sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0))
    .slice(0, limit);
}

function visualQualityReviewByRef(ref = "1") {
  const index = Number(ref);
  if (Number.isInteger(index) && index >= 1) return latestVisualQualityReviews(50)[index - 1] || null;
  return readVisualQualityReviews().find((item) => item.id === ref || item.visual_concept_id === ref) || null;
}

function latestVisualQualityReviewForConcept(conceptId = "") {
  return latestVisualQualityReviews(200).find((item) => item.visual_concept_id === conceptId) || null;
}

function visualQualityRiskLevel(points = 0) {
  if (points >= 42) return "high";
  if (points >= 22) return "medium";
  return "low";
}

function visualQualityRecommendation(score = 0, artifactRisk = "medium", issues = []) {
  const blocking = issues.some((item) => item.severity === "high");
  if (score >= 78 && artifactRisk !== "high" && !blocking) return "approved_for_generation";
  if (score >= 55 && !blocking) return "needs_prompt_edit";
  return "reject_visual_concept";
}

function visualQualityCheckConcept(ref = "1") {
  const concept = visualConceptByRef(ref);
  if (!concept) {
    return {
      ok: false,
      module: "Visual Quality Checker v1",
      code: "visual_concept_not_found",
      message: "Визуальная концепция не найдена. Используйте /визуалы.",
      safety: { real_image_generation: false, openai_images_called: false, facebook_posting: false, autopublishing: false }
    };
  }
  const prompt = String(concept.prompt || "");
  if (!prompt.trim()) {
    return {
      ok: false,
      module: "Visual Quality Checker v1",
      code: "visual_concept_prompt_missing",
      message: "У визуальной концепции нет промпта для проверки.",
      safety: { real_image_generation: false, openai_images_called: false, facebook_posting: false, autopublishing: false }
    };
  }
  const lower = prompt.toLowerCase();
  const commaCount = (prompt.match(/,/g) || []).length;
  const issues = [];
  const suggestions = [];
  let thumbnailPenalty = 0;
  let realismPenalty = 0;
  let artifactPoints = 0;
  let emotionPenalty = 0;
  let policyPenalty = 0;

  const addIssue = (area, severity, message, suggestion, weights = {}) => {
    issues.push({ area, severity, message });
    suggestions.push(suggestion);
    thumbnailPenalty += Number(weights.thumbnail || 0);
    realismPenalty += Number(weights.realism || 0);
    artifactPoints += Number(weights.artifact || 0);
    emotionPenalty += Number(weights.emotion || 0);
    policyPenalty += Number(weights.policy || 0);
  };

  if (prompt.length > 950 || commaCount > 18) {
    addIssue("facebook_thumbnail", "medium", "В промпте слишком много деталей для понятной миниатюры Facebook.", "Сократите промпт: оставьте одного главного героя, один предмет и одну эмоцию.", { thumbnail: 12, artifact: 6 });
  }
  if (!/foreground|central|clear central|close-up|focal|object visible/i.test(prompt)) {
    addIssue("facebook_thumbnail", "medium", "Главный объект может быть плохо заметен на маленьком экране.", "Укажите один предмет на переднем плане и одно лицо как главный фокус.", { thumbnail: 14, emotion: 4 });
  }
  if (!/emotion|shock|anger|sad|tension|fear|hope|tears|betrayal|facial/i.test(lower)) {
    addIssue("emotional_clarity", "medium", "Эмоция недостаточно ясна для мгновенного считывания.", "Добавьте одну понятную эмоцию лица: потрясение, сдержанную злость, грусть или надежду.", { thumbnail: 8, emotion: 18 });
  }
  if (/two or three|three|crowd|many people|several people|family dinner/i.test(lower)) {
    addIssue("visual_realism", "medium", "Из-за большого числа героев лица станут мелкими, а эмоция неясной.", "Оставьте в кадре одного или двух видимых людей.", { thumbnail: 10, realism: 5, artifact: 8, emotion: 8 });
  }
  if (/hands visible|hands|fingers|holding/i.test(lower)) {
    addIssue("artifact_prediction", "medium", "Видимые руки повышают риск артефактов.", "Покажите руки частично или занятыми одним простым предметом без акцента на пальцах.", { artifact: 14 });
  }
  if (/text|subtitle|lettering|logo|watermark/i.test(lower) && !/no text|no logos|no watermark/i.test(lower)) {
    addIssue("artifact_prediction", "high", "Промпт может привести к появлению текста внутри изображения.", "Явно добавьте запрет на текст, логотипы и водяные знаки.", { artifact: 22, policy: 8 });
  }
  if (/complex background|busy background|crowded room|many objects/i.test(lower)) {
    addIssue("artifact_prediction", "medium", "Сложный фон может ухудшить читаемость миниатюры.", "Используйте простой жилой фон с одним заметным предметом.", { thumbnail: 10, artifact: 10 });
  }
  if (/surreal|fantasy|dream|impossible|floating|glowing/i.test(lower)) {
    addIssue("visual_realism", "high", "Сцена может выглядеть неправдоподобно для аудитории жизненных историй.", "Сделайте сцену бытовой, документальной и физически правдоподобной.", { realism: 22, policy: 4 });
  }
  if (/graphic|blood|dead body|violence|injury/i.test(lower)) {
    addIssue("visual_policy", "high", "Визуальная концепция может быть слишком тяжёлой или натуралистичной.", "Уберите графические детали и покажите эмоциональные последствия.", { thumbnail: 8, realism: 6, policy: 28 });
  }
  if (/real celebrity|known person|public figure|politician/i.test(lower)) {
    addIssue("visual_policy", "high", "Промпт создаёт риск вводящего в заблуждение изображения реального человека.", "Используйте только вымышленных обычных людей без намёка на публичную персону.", { policy: 26 });
  }
  if (/sensational|shocking|scandal/i.test(lower)) {
    addIssue("visual_policy", "medium", "Визуальный тон может выглядеть сенсационным, а не человеческим.", "Используйте сдержанную документальную эмоцию без преувеличенного скандала.", { thumbnail: 5, policy: 10 });
  }
  if (concept.status !== "selected") {
    addIssue("workflow", "medium", "Концепция ещё не выбрана.", "Перед генерацией выберите концепцию командой /выбрать_визуал 1.", { thumbnail: 3 });
  }

  if (!issues.length) {
    suggestions.push("Сохраните фокус на одном лице, одном предмете, естественном свете и простом фоне.");
  }

  const thumbnailStrength = clampStyleScore(Number(concept.ctr_score || 65) - thumbnailPenalty);
  const emotionClarity = clampStyleScore(Number(concept.emotion_score || 65) - emotionPenalty);
  const realismScore = clampStyleScore(Number(concept.realism_score || 70) - realismPenalty);
  const policyScore = clampStyleScore(100 - policyPenalty);
  const artifactRisk = visualQualityRiskLevel(artifactPoints);
  const visualQualityScore = clampStyleScore(
    thumbnailStrength * 0.32 +
    emotionClarity * 0.28 +
    realismScore * 0.22 +
    policyScore * 0.18 -
    (artifactRisk === "high" ? 14 : artifactRisk === "medium" ? 6 : 0)
  );
  const recommendation = visualQualityRecommendation(visualQualityScore, artifactRisk, issues);
  const review = {
    id: crypto.randomUUID(),
    visual_concept_id: concept.id,
    package_id: concept.package_id || "",
    draft_id: concept.draft_id || "",
    visual_quality_score: visualQualityScore,
    artifact_risk: artifactRisk,
    thumbnail_strength: thumbnailStrength,
    emotion_clarity: emotionClarity,
    recommendation,
    issues_json: issues,
    suggestions_json: [...new Set(suggestions.filter(Boolean))],
    created_at: new Date().toISOString()
  };
  return {
    ok: true,
    module: "Visual Quality Checker v1",
    visual_concept: concept,
    review,
    suggested_prompt_improvements: review.suggestions_json,
    safety: { real_image_generation: false, openai_images_called: false, facebook_posting: false, autopublishing: false }
  };
}

async function createVisualQualityReview(ref = "1") {
  const result = visualQualityCheckConcept(ref);
  if (!result.ok) return result;
  const next = [result.review, ...readVisualQualityReviews()];
  await writeVisualQualityReviews(next);
  return {
    ...result,
    saved: true,
    reviews_count: next.length
  };
}

function buildVisualQualityDashboardData() {
  const reviews = latestVisualQualityReviews(50);
  const avg = reviews.length
    ? Math.round(reviews.reduce((sum, item) => sum + Number(item.visual_quality_score || 0), 0) / reviews.length)
    : 0;
  return {
    ok: true,
    module: "Visual Quality Checker v1",
    latest_reviews: reviews,
    reviews_count: readVisualQualityReviews().length,
    approved_concepts: reviews.filter((item) => item.recommendation === "approved_for_generation"),
    needs_prompt_edit: reviews.filter((item) => item.recommendation === "needs_prompt_edit"),
    rejected_concepts: reviews.filter((item) => item.recommendation === "reject_visual_concept"),
    average_quality_score: avg,
    safety: { real_image_generation: false, openai_images_called: false, facebook_posting: false, autopublishing: false }
  };
}

function imageGenerationConfigStatus() {
  const enabled = process.env.ENABLE_OPENAI_IMAGES === "true";
  return {
    configured: enabled && Boolean(process.env.OPENAI_API_KEY),
    enabled,
    has_openai_api_key: Boolean(process.env.OPENAI_API_KEY),
    provider: enabled && process.env.OPENAI_API_KEY ? "OpenAI Images" : "",
    model: process.env.OPENAI_IMAGE_MODEL || "gpt-image-1",
    size: process.env.OPENAI_IMAGE_SIZE || "1536x1024",
    output_format: process.env.OPENAI_IMAGE_FORMAT || "jpeg",
    quality: process.env.OPENAI_IMAGE_QUALITY || "medium"
  };
}

function latestGeneratedImages(limit = 20) {
  return [...readGeneratedImages()]
    .sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0))
    .slice(0, limit);
}

function generatedImageByRef(ref = "1") {
  const index = Number(ref);
  if (Number.isInteger(index) && index >= 1) return latestGeneratedImages(20)[index - 1] || null;
  return readGeneratedImages().find((item) => item.id === ref || item.image_prompt_id === ref) || null;
}

function packageForImagePrompt(imagePromptId = "") {
  return readPublishingPackages().find((pkg) => pkg.image_prompt_id === imagePromptId) || null;
}

function generatedImageQualityScore(prompt = "", provider = "OpenAI Images") {
  const text = String(prompt || "").toLowerCase();
  let score = 64;
  if (/photorealistic|realistic|documentary|natural/.test(text)) score += 10;
  if (/emotion|tense|conflict|family/.test(text)) score += 8;
  if (/no text|no logo|no watermark|no cartoon/.test(text)) score += 8;
  if (/ordinary|modest|believable|natural faces/.test(text)) score += 6;
  if (provider) score += 4;
  return Math.max(1, Math.min(100, score));
}

async function callOpenAIImageGeneration(prompt = "") {
  const config = imageGenerationConfigStatus();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), Number(process.env.OPENAI_IMAGE_TIMEOUT_MS || 120000));
  try {
    const response = await fetch("https://api.openai.com/v1/images/generations", {
      method: "POST",
      headers: {
        "authorization": `Bearer ${process.env.OPENAI_API_KEY}`,
        "content-type": "application/json"
      },
      body: JSON.stringify({
        model: config.model,
        prompt,
        n: 1,
        size: config.size,
        quality: config.quality,
        output_format: config.output_format,
        moderation: "auto"
      }),
      signal: controller.signal
    });
    const text = await response.text();
    let data = {};
    try {
      data = text ? JSON.parse(text) : {};
    } catch {
      data = { raw: text };
    }
    if (!response.ok) {
      const message = data.error?.message || data.message || `OpenAI Images returned HTTP ${response.status}.`;
      return {
        ok: false,
        status: response.status,
        error: {
          message,
          type: data.error?.type || "",
          code: data.error?.code || "",
          param: data.error?.param || ""
        }
      };
    }
    const image = data.data?.[0] || {};
    const format = config.output_format || "jpeg";
    const imageUrl = image.b64_json
      ? `data:image/${format};base64,${image.b64_json}`
      : (image.url || "");
    if (!imageUrl) {
      return {
        ok: false,
        status: response.status,
        error: { message: "OpenAI Images response did not include image data.", type: "missing_image_data", code: "", param: "" }
      };
    }
    return {
      ok: true,
      provider: "OpenAI Images",
      model: config.model,
      image_url: imageUrl,
      revised_prompt: image.revised_prompt || "",
      status: response.status
    };
  } catch (error) {
    return {
      ok: false,
      status: 0,
      error: {
        message: error.name === "AbortError" ? "OpenAI Images request timeout." : error.message,
        type: error.name || "request_error",
        code: "",
        param: ""
      }
    };
  } finally {
    clearTimeout(timeout);
  }
}

async function generateImageV3(ref = "1") {
  const config = imageGenerationConfigStatus();
  if (!config.configured) {
    return {
      ok: false,
      module: "Image Generator v3",
      code: config.enabled ? "image_generation_config_missing" : "image_generation_disabled",
      message: config.enabled
        ? "OPENAI_API_KEY is not configured."
        : "Real image generation is disabled for MVP RC-1. Use approved prompts and upload an image manually.",
      provider: "",
      status: "failed",
      has_openai_api_key: config.has_openai_api_key,
      safety: { facebook_posting_enabled: false, autopublishing: false, tokens_exposed: false }
    };
  }
  const promptItem = imageQueueItemByRef(ref);
  if (!promptItem) {
    return {
      ok: false,
      module: "Image Generator v3",
      code: "image_prompt_not_found",
      message: "Image prompt was not found.",
      provider: "OpenAI Images",
      status: "failed",
      safety: { facebook_posting_enabled: false, autopublishing: false, tokens_exposed: false }
    };
  }
  if (promptItem.status !== "approved") {
    return {
      ok: false,
      module: "Image Generator v3",
      code: "image_prompt_not_approved",
      message: "Only approved image_queue prompts can be generated.",
      image_prompt_id: promptItem.id,
      prompt_status: promptItem.status || "needs_approval",
      provider: "OpenAI Images",
      status: "failed",
      safety: { facebook_posting_enabled: false, autopublishing: false, tokens_exposed: false }
    };
  }
  const pkg = packageForImagePrompt(promptItem.id);
  const generation = await callOpenAIImageGeneration(promptItem.prompt || "");
  const record = {
    id: crypto.randomUUID(),
    image_prompt_id: promptItem.id,
    draft_id: promptItem.draft_id || promptItem.generated_story_id || "",
    package_id: pkg?.id || "",
    provider: generation.provider || "OpenAI Images",
    prompt: promptItem.prompt || "",
    image_url: generation.image_url || "",
    status: generation.ok ? "generated" : "failed",
    quality_score: generation.ok ? generatedImageQualityScore(promptItem.prompt, generation.provider) : 0,
    created_at: new Date().toISOString()
  };
  const next = [record, ...readGeneratedImages()];
  await writeGeneratedImages(next);
  return {
    ok: generation.ok,
    module: "Image Generator v3",
    provider: record.provider,
    model: generation.model || config.model,
    status: record.status,
    generated_image: record,
    image_prompt: {
      id: promptItem.id,
      draft_id: record.draft_id,
      package_id: record.package_id,
      status: promptItem.status,
      prompt: promptItem.prompt
    },
    image_url: record.image_url,
    error: generation.ok ? null : generation.error,
    safety: { facebook_posting_enabled: false, autopublishing: false, tokens_exposed: false }
  };
}

async function updateGeneratedImageStatus(ref = "1", status = "approved") {
  const allowed = new Set(["generated", "needs_review", "approved", "rejected"]);
  if (!allowed.has(status)) return null;
  const image = generatedImageByRef(ref);
  if (!image) return null;
  const updated = readGeneratedImages().map((item) => item.id === image.id
    ? { ...item, status }
    : item);
  await writeGeneratedImages(updated);
  return updated.find((item) => item.id === image.id);
}

function buildImageGeneratorV3DashboardData() {
  const images = readGeneratedImages();
  return {
    ok: true,
    module: "Image Generator v3",
    config: {
      configured: imageGenerationConfigStatus().configured,
      provider: imageGenerationConfigStatus().provider || "not configured",
      model: imageGenerationConfigStatus().model,
      has_openai_api_key: imageGenerationConfigStatus().has_openai_api_key
    },
    generated_images: images.length,
    failed_generations: images.filter((item) => item.status === "failed").length,
    needs_review: images.filter((item) => item.status === "needs_review" || item.status === "generated").length,
    approved_images: images.filter((item) => item.status === "approved").length,
    rejected_images: images.filter((item) => item.status === "rejected").length,
    latest_images: latestGeneratedImages(12),
    safety: { facebook_posting_enabled: false, autopublishing: false, tokens_exposed: false }
  };
}

function viralPredictionScore(researchSignals, facebookSignals, length) {
  const researchBase = researchSignals.length
    ? Math.round(researchSignals.reduce((sum, item) => sum + ((Number(item.viral_score || 0) + Number(item.similarity_score || 0)) / 2), 0) / researchSignals.length)
    : 45;
  const fbBase = facebookSignals.length
    ? Math.min(25, Math.round(facebookSignals.reduce((sum, item) => sum + Number(item.total_score || 0), 0) / facebookSignals.length / 10))
    : 8;
  const lengthBoost = length === "medium" ? 7 : length === "long" ? 4 : 3;
  return Math.max(1, Math.min(100, researchBase + fbBase + lengthBoost));
}

async function generateOriginalStoryV2(payload = {}, { allowExternal = false, deadline = Date.now() + 23500 } = {}) {
  const category = normalizeResearchCategory(payload.category || "betrayal");
  const length = normalizeGeneratedLength(payload.length || "medium");
  const language = String(payload.language || "ru").toLowerCase().startsWith("en") ? "en" : "ru";
  let researchSignals = topResearchSignalsForStory(category, 8);
  if (allowExternal && language !== "ru" && !researchSignals.some((item) => item.source_status === "live_search")) {
    await runInternetStoryResearch({ category, limit: 20 });
    researchSignals = topResearchSignalsForStory(category, 8);
  }
  const facebookSignals = bestFacebookPostSignals(5);
  const topEmotion = researchSignals.find((item) => item.emotion)?.emotion || "";
  const emotion = String(payload.emotion || topEmotion || "anxiety and hope").trim();
  const seed = `${category}:${emotion}:${length}:${payload.variant_index || 0}:${Date.now()}:${crypto.randomUUID()}`;
  const keywords = researchKeywordBlend(researchSignals);
  const styleGuidance = await styleBrainGuidanceForGenerator();
  const emotionGuidance = await emotionEngineGuidanceForGenerator();
  const sharedBatchMemory = payload.batch_memory || null;
  const baseFrameIndex = Number(payload.frame_index ?? payload.variant_index ?? 0);
  const requestedFrame = payload.narrative_frame || payload.frame_id || "";
  const candidateOffsets = [0, 5, 3, 8, 1, 6, 4, 9, 2, 7];
  let bestCandidate = null;
  for (let attempt = 0; attempt < candidateOffsets.length; attempt += 1) {
    const offset = candidateOffsets[attempt];
    const candidateSeed = `${seed}:candidate:${attempt}:${offset}`;
    const candidateMemory = sharedBatchMemory ? cloneNarrativeBatchMemory(sharedBatchMemory) : narrativeBatchMemory();
    const profile = storyCategoryProfile(category, `${candidateSeed}:profile`);
    const diversityFrame = selectNarrativeFrame(
      baseFrameIndex + offset,
      attempt === 0 ? requestedFrame : "",
      candidateMemory
    );
    const diversity = buildNarrativeDiversityProfile({
      category,
      seed: candidateSeed,
      baseProfile: profile,
      frame: diversityFrame,
      batchMemory: candidateMemory
    });
    const draft = buildGeneratedStoryText({
      profile,
      emotion,
      length,
      seed: candidateSeed,
      keywords,
      styleGuidance,
      emotionGuidance,
      diversity,
      language
    });
    const generationSimilarity = {
      ...generatedStorySimilarityCheck({
        title: draft.title,
        hook: draft.hook,
        full_story: draft.full_story,
        moral: draft.moral
      }),
      attempts: attempt + 1,
      candidate_offset: offset,
      narrative_frame: diversity.frame_id
    };
    const candidate = { profile, diversity, draft, generationSimilarity, memory: candidateMemory };
    if (!bestCandidate || generationSimilarity.similarity_score < bestCandidate.generationSimilarity.similarity_score) {
      bestCandidate = candidate;
    }
    if (generationSimilarity.similarity_score < 38 || (allowExternal && (payload.feature || payload.ownerDraft))) break;
  }
  commitNarrativeBatchMemory(sharedBatchMemory, bestCandidate?.memory);
  const profile = bestCandidate.profile;
  const diversity = bestCandidate.diversity;
  const variant = Number(baseFrameIndex) || 0;
  const brief = buildStoryBrief({ category, frame: diversity.frame_id, emotion, length, variant });
  if (language === "ru" && allowExternal && !payload.ownerDraft && (payload.feature || storyTextConfig().apiKey)) {
    brief.family = familyBrief(readFacebookPosts(), readGeneratedStories(), variant);
    const requested = String(payload.category || "").trim().toLowerCase().replace(/ё/g,"е");
    if (["мама и дочка", "мать и дочь", "мама и дочь"].includes(requested)) brief.family.relationship = ["мать", "дочь"];
    if (["теща и зять", "зять и теща"].includes(requested)) brief.family.relationship = ["теща", "зять"];
    if (["свекровь", "свекровь и невестка"].includes(requested)) brief.family.relationship = ["свекровь", "невестка"];
  }
  const similarityCheck = candidate => ({
    ...generatedStorySimilarityCheck(candidate),
    ...archiveScreen(candidate)
  });
  let polished = null;
  if (language === "ru" && allowExternal && payload.ownerDraft) {
    const owner = payload.ownerDraft;
    const lint = inspectStory(owner, "feature");
    const validation = validateLongformDraft(owner);
    const similarity = similarityCheck(owner);
    const issues = [...validation.issues, ...lint.issues];
    if (similarity.copied_passage || similarity.similar_plot || similarity.similarity_score >= 38) issues.push("archive_match");
    if (issues.length) throw new Error(issues.includes("archive_match") ? "owner_archive_match" : "story_text_quality_gate_failed");
    polished = { draft: owner, similarity, quality: { ...lint, ready: true, engine: "owner_text", format: "feature",
      chars: validation.chars, attempts: 0, editor_notes: [] } };
  } else if (language === "ru" && allowExternal && payload.feature) {
    polished = await generateFeatureStory({
      brief, config: { apiKey: process.env.STORY_TEXT_PROVIDER === "openai" ? process.env.OPENAI_API_KEY : "",
        model: process.env.STORY_TEXT_MODEL || process.env.OPENAI_STORY_MODEL || "gpt-4.1-mini" }, similarityCheck, deadline
    });
  } else if (language === "ru") {
    polished = await generatePolishedRussianStory({
      brief, length, fallback: bestCandidate.draft, config: allowExternal ? storyTextConfig() : {},
      similarityCheck, deadline
    });
  }
  if (polished) {
    polished.quality.text_digest = proseFingerprint(polished.draft);
    polished.quality.archive = { checked: polished.similarity.checked, facebook: polished.similarity.facebook,
      empty: polished.similarity.empty, copied_passage: polished.similarity.copied_passage, similar_plot: polished.similarity.similar_plot };
  }
  const draft = polished?.draft || bestCandidate.draft;
  const selectedSimilarity = polished?.similarity || bestCandidate.generationSimilarity;
  const generationSimilarity = {
    ...selectedSimilarity,
    attempts: polished ? polished.quality.attempts : bestCandidate.generationSimilarity.attempts,
    narrative_frame: diversity.frame_id,
    warning: selectedSimilarity.similarity_score >= 38
      ? "generated_similarity_remains_high_after_retries"
      : !polished && bestCandidate.generationSimilarity.attempts > 1
        ? "generated_regenerated_for_originality"
        : ""
  };
  const score = viralPredictionScore(researchSignals, facebookSignals, length);
  const story = {
    id: crypto.randomUUID(),
    title: draft.title,
    category,
    emotion,
    length,
    language,
    hook: draft.hook,
    full_story: draft.full_story,
    moral: draft.moral,
    ...(polished ? { story_quality: polished.quality } : {}),
    image_prompt: imagePromptForGeneratedStory(draft, profile),
    viral_prediction_score: score,
    why_it_should_work: [
      `Uses ${researchSignals.filter((item) => item.source_status === "live_search").length} live research signals from high-scoring public results.`,
      facebookSignals.length ? `Calibrated against ${facebookSignals.length} top Facebook posts from your loaded Page data.` : "Facebook Page data is not loaded enough yet, so scoring leans more on research signals.",
      `Built around ${category}, ${emotion}, frame ${diversity.frame_id}, object ${diversity.object}, twist ${diversity.twist_device}.`,
      generationSimilarity.warning ? `Pre-safety similarity check: ${generationSimilarity.warning}, score ${generationSimilarity.similarity_score}.` : `Pre-safety similarity check passed, score ${generationSimilarity.similarity_score}.`,
      `Style Brain guidance: ${styleGuidance.opening_style}, ${styleGuidance.dialogue_density}, ${styleGuidance.paragraph_rhythm}.`,
      `Emotion Engine guidance: ${emotionGuidance.rhythm || "slow-build emotional escalation"}, peak near ${emotionGuidance.peak_position || 70}%, ending with ${emotionGuidance.ending_emotion || "relief"}.`,
      polished?.quality.engine === "local_template"
        ? "Local template draft; not approved as original prose."
        : "Original prose requested. Similarity screening is not a guarantee of originality."
    ].join(" "),
    research_signals: researchSignals,
    facebook_signals: facebookSignals,
    style_brain_guidance: styleGuidance,
    emotion_engine_guidance: emotionGuidance,
    narrative_frame: diversity.frame_id,
    diversity_profile: diversity,
    pre_safety_similarity: generationSimilarity,
    status: "needs_approval",
    approval_required: true,
    publish_allowed: false,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString()
  };
  const saved = [story, ...readGeneratedStories()];
  await writeGeneratedStories(saved);
  await autoSyncProjectBrainV2({ sources: ["generated"], reason: "story_generated" });
  await learnStyleBrainFromGeneratedStory(story);
  const emotionTimeline = await learnEmotionTimelineFromGeneratedStory(story);
  const contentSafety = await checkContentSafetyDraft(story.id, { draft: story });
  const editorialReview = await createEditorialReviewForDraft(story.id, {
    draft: story,
    contentSafetyReview: contentSafety.review || null
  });
  return {
    ok: true,
    module: "Story Generator v2",
    story,
    preview: {
      title: story.title,
      hook: story.hook,
      excerpt: shortText(story.full_story, 900),
      emotion: story.emotion,
      viral_prediction_score: story.viral_prediction_score,
      why_it_should_work: story.why_it_should_work
    },
    saved: true,
    generated_stories_count: saved.length,
    emotion_timeline: emotionTimeline || null,
    content_safety_review: contentSafety.review || null,
    editorial_review: editorialReview.review || null,
    safety: {
      copied_research_text: Boolean(selectedSimilarity.copied_passage),
      source_links_only_for_inspiration: true,
      approval_required: true,
      publish_allowed: false
    }
  };
}

async function generateOriginalStoriesV2(payload = {}, { allowExternal = false } = {}) {
  const count = Math.max(1, Math.min(Number(payload.count || 3), 8));
  // Bound network time across the batch; Telegram/Vercel requests have a shared time limit.
  const deadline = Date.now() + (allowExternal && payload.feature ? 148000 : 23500);
  const generated = [];
  const contentSafetyReviews = [];
  const emotionTimelines = [];
  const editorialReviews = [];
  const batchMemory = narrativeBatchMemory();
  const batchFrameOffset = crypto.createHash("sha256").update(crypto.randomUUID()).digest()[0] % narrativeDiversityProfiles.length;
  for (let index = 0; index < count; index += 1) {
    const result = await generateOriginalStoryV2({
      ...payload,
      count: 1,
      variant_index: index,
      frame_index: batchFrameOffset + index,
      batch_memory: batchMemory
    }, { allowExternal, deadline });
    generated.push({
      ...result.story,
      emotion_timeline: result.emotion_timeline || null,
      content_safety_review: result.content_safety_review || null,
      editorial_review: result.editorial_review || null
    });
    if (result.emotion_timeline) {
      emotionTimelines.push(result.emotion_timeline);
    }
    if (result.content_safety_review) {
      contentSafetyReviews.push(result.content_safety_review);
    }
    if (result.editorial_review) {
      editorialReviews.push(result.editorial_review);
    }
  }
  return {
    ok: true,
    module: "Story Generator v2",
    count: generated.length,
    stories: generated,
    story: generated[0] || null,
    preview: generated.map((story, index) => ({
      index: index + 1,
      title: story.title,
      emotion: story.emotion,
      viral_prediction_score: story.viral_prediction_score,
      hook: story.hook,
      status: story.status,
      peak_emotion: story.emotion_timeline?.peak_emotion || null,
      ending_satisfaction: story.emotion_timeline?.ending_satisfaction || null,
      safety_score: story.content_safety_review?.safety_score || null,
      safety_recommendation: story.content_safety_review?.recommendation || "pending",
      editorial_score: story.editorial_review?.editorial_score || null,
      publication_readiness: story.editorial_review?.publication_readiness || "pending"
    })),
    generated_stories_count: readGeneratedStories().length,
    emotion_timelines: emotionTimelines,
    content_safety_reviews: contentSafetyReviews,
    editorial_reviews: editorialReviews,
    safety: {
      copied_research_text: false,
      source_links_only_for_inspiration: true,
      approval_required: true,
      publish_allowed: false
    }
  };
}

function imagePromptForIdea(idea) {
  return [
    "Фотореалистичная бытовая семейная фотография для жизненной истории.",
    `Заголовок истории: ${idea.title}.`,
    `Сцена: ${telegramRuLabel(idea.topic)}, ${telegramRuLabel(idea.emotion)}, ${telegramRuLabel(idea.hook_pattern)}.`,
    "Персонажи: правдоподобные люди 40-70 лет, обычная одежда, естественные лица и текстура кожи.",
    "Место: скромная кухня или квартира, тёплый естественный свет, напряжённый эмоциональный момент, документальный вид объектива 35 мм.",
    "Без текста, логотипа, водяного знака, мультяшности и пластиковых лиц."
  ].join(" ");
}

async function enqueueImagePromptsForIdeas() {
  const ideas = readStoryIdeas();
  const queue = readImageQueue();
  const existingIdeaIds = new Set(queue.map((item) => item.story_idea_id));
  const now = new Date().toISOString();
  const created = [];
  for (const idea of ideas.filter((item) => !existingIdeaIds.has(item.id)).slice(0, 20)) {
    created.push({
      id: crypto.randomUUID(),
      story_idea_id: idea.id,
      story_title: idea.title,
      prompt: imagePromptForIdea(idea),
      status: "pending",
      generated_image_url: "",
      approval_required: true,
      publish_allowed: false,
      created_at: now,
      updated_at: now
    });
  }
  const next = [...created, ...queue];
  await writeImageQueue(next);
  return {
    ok: true,
    module: "Image Generator Queue",
    created_count: created.length,
    queue: next,
    safety: {
      generated_image_url_is_placeholder: true,
      approval_required: true
    }
  };
}

function bestPlanTimes() {
  const analysis = buildAIPageAnalysis();
  const buckets = (analysis.best_times || []).map((item) => item.name);
  if (buckets.some((item) => /18:00-21:00/.test(item))) return ["18:30", "19:30", "20:15"];
  if (buckets.some((item) => /12:00-18:00/.test(item))) return ["12:30", "15:30", "18:30"];
  return ["11:00", "15:00", "19:00"];
}

async function createDailyContentPlan(payload = {}) {
  const days = Math.max(1, Math.min(Number(payload.days || 1), 7));
  const slotsPerDay = Math.max(1, Math.min(Number(payload.slots_per_day || 3), 5));
  const ideas = readStoryIdeas();
  const times = bestPlanTimes();
  const now = new Date();
  const items = [];
  for (let day = 0; day < days; day += 1) {
    for (let slot = 0; slot < slotsPerDay; slot += 1) {
      const idea = ideas[(day * slotsPerDay + slot) % Math.max(ideas.length, 1)];
      const date = new Date(now);
      date.setDate(now.getDate() + day);
      const [hour, minute] = (times[slot % times.length] || "19:00").split(":").map(Number);
      date.setHours(hour, minute, 0, 0);
      items.push({
        id: crypto.randomUUID(),
        scheduled_for: date.toISOString(),
        local_time_hint: times[slot % times.length] || "19:00",
        story_idea_id: idea?.id || "",
        title: idea?.title || "Create a new original life story idea first",
        topic: idea?.topic || "family",
        emotion: idea?.emotion || "hope",
        status: "needs_approval",
        approval_required: true,
        publish_allowed: false,
        channel: "facebook_manual_after_approval",
        created_at: new Date().toISOString()
      });
    }
  }
  const existing = readContentPlan();
  const next = [...items, ...existing].slice(0, 100);
  await writeContentPlan(next);
  return {
    ok: true,
    module: "Scheduler",
    created_count: items.length,
    plan: next,
    safety: {
      autopublishing: false,
      approval_required_before_publishing: true
    }
  };
}

const schedulerV2Rhythm = [
  { step: "love", categories: ["love"], emotions: ["love", "hope", "family warmth"] },
  { step: "conflict", categories: ["family conflict", "mother in law", "inheritance"], emotions: ["anger", "anxiety", "betrayal"] },
  { step: "shock", categories: ["betrayal", "revenge"], emotions: ["surprise", "betrayal"] },
  { step: "hope", categories: ["kindness", "love"], emotions: ["hope", "family warmth"] },
  { step: "family", categories: ["family conflict", "inheritance", "mother in law"], emotions: ["family warmth", "sadness"] },
  { step: "twist", categories: ["unexpected ending", "betrayal"], emotions: ["surprise"] },
  { step: "resolution", categories: ["kindness", "love", "war"], emotions: ["hope", "sadness"] }
];

function approvedImagePromptByDraft() {
  const map = new Map();
  for (const item of latestImageQueueItems(200)) {
    if ((item.status || "") !== "approved") continue;
    const draftId = item.draft_id || item.generated_story_id || "";
    if (draftId && !map.has(draftId)) map.set(draftId, item);
  }
  return map;
}

function scheduledQueueItems(limit = 50) {
  return [...readScheduledPosts()]
    .filter((item) => (item.status || "draft") !== "skipped")
    .sort((a, b) => new Date(a.scheduled_time || 0) - new Date(b.scheduled_time || 0))
    .slice(0, limit);
}

function scheduledItemByNumber(numberText) {
  const index = Number(numberText);
  if (!Number.isInteger(index) || index < 1) return null;
  return scheduledQueueItems(50)[index - 1] || null;
}

function tomorrowDate() {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  date.setHours(0, 0, 0, 0);
  return date;
}

function schedulerTimesForDay() {
  const brainTimes = (readProjectBrain().best_times || [])
    .map((item) => item.time || item.name || "")
    .filter((value) => /^\d{1,2}:\d{2}$/.test(value))
    .slice(0, 3);
  return brainTimes.length ? brainTimes : ["11:00", "15:00", "19:30"];
}

function scheduledDateAt(baseDate, timeText) {
  const [hour, minute] = String(timeText || "19:30").split(":").map(Number);
  const date = new Date(baseDate);
  date.setHours(Number.isFinite(hour) ? hour : 19, Number.isFinite(minute) ? minute : 30, 0, 0);
  return date;
}

function parseMoveScheduleTime(dayText = "tomorrow", timeText = "19:30") {
  const base = new Date();
  const cleanDay = String(dayText || "tomorrow").toLowerCase();
  if (cleanDay === "tomorrow" || cleanDay === "завтра") base.setDate(base.getDate() + 1);
  if (cleanDay === "today" || cleanDay === "сегодня") base.setDate(base.getDate());
  base.setHours(0, 0, 0, 0);
  return scheduledDateAt(base, timeText).toISOString();
}

function schedulerCandidateDrafts() {
  const imageByDraft = approvedImagePromptByDraft();
  const activeDraftIds = new Set(scheduledQueueItems(300).map((item) => item.draft_id));
  return latestGeneratedDraftItems(200)
    .filter((draft) => !["rejected"].includes(draft.status || ""))
    .filter((draft) => !activeDraftIds.has(draft.id))
    .map((draft) => ({
      draft,
      image: imageByDraft.get(draft.id) || null,
      score: Number(draft.viral_prediction_score || 0) + (imageByDraft.has(draft.id) ? 15 : 0)
    }))
    .sort((a, b) => b.score - a.score);
}

function draftMatchesRhythm(candidate, rhythm) {
  const category = String(candidate.draft.category || "").toLowerCase();
  const emotion = String(candidate.draft.emotion || "").toLowerCase();
  return rhythm.categories.includes(category) || rhythm.emotions.some((item) => emotion.includes(item));
}

function pickScheduleCandidate(candidates, usedDraftIds, recentThemes, rhythm) {
  const available = candidates.filter((item) => !usedDraftIds.has(item.draft.id));
  const preferred = available.filter((item) => draftMatchesRhythm(item, rhythm));
  const antiRepetition = (list) => list.filter((item) => {
    const theme = item.draft.category || "story";
    return !(recentThemes.length >= 2 && recentThemes[recentThemes.length - 1] === theme && recentThemes[recentThemes.length - 2] === theme);
  });
  return antiRepetition(preferred)[0] || antiRepetition(available)[0] || preferred[0] || available[0] || null;
}

async function createSchedulerV2Plan(options = {}) {
  const days = Math.max(1, Math.min(Number(options.days || 1), 7));
  const slotsPerDay = Math.max(1, Math.min(Number(options.slots_per_day || 3), 5));
  const candidates = schedulerCandidateDrafts();
  const created = [];
  const usedDraftIds = new Set();
  const recentThemes = [];
  const times = schedulerTimesForDay();
  const startDate = tomorrowDate();
  for (let day = 0; day < days; day += 1) {
    const baseDate = new Date(startDate);
    baseDate.setDate(startDate.getDate() + day);
    for (let slot = 0; slot < slotsPerDay; slot += 1) {
      const rhythm = schedulerV2Rhythm[(day * slotsPerDay + slot) % schedulerV2Rhythm.length];
      const candidate = pickScheduleCandidate(candidates, usedDraftIds, recentThemes, rhythm);
      if (!candidate) continue;
      usedDraftIds.add(candidate.draft.id);
      recentThemes.push(candidate.draft.category || "story");
      if (recentThemes.length > 3) recentThemes.shift();
      const scheduledTime = scheduledDateAt(baseDate, times[slot % times.length] || "19:30").toISOString();
      created.push({
        id: crypto.randomUUID(),
        draft_id: candidate.draft.id,
        image_prompt_id: candidate.image?.id || "",
        scheduled_time: scheduledTime,
        theme: candidate.draft.category || "",
        emotion: candidate.draft.emotion || "",
        status: "draft",
        title: candidate.draft.title || "",
        rhythm_step: rhythm.step,
        publish_allowed: false,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      });
    }
  }
  const next = [...readScheduledPosts(), ...created]
    .sort((a, b) => new Date(a.scheduled_time || 0) - new Date(b.scheduled_time || 0));
  await writeScheduledPosts(next);
  return {
    ok: true,
    module: "AI Scheduler v2",
    created_count: created.length,
    days,
    plan: created,
    queue: scheduledQueueItems(50),
    warnings: [
      ...(!candidates.length ? ["No generated story drafts available. Use /generate betrayal first."] : []),
      ...(created.some((item) => !item.image_prompt_id) ? ["Some scheduled drafts do not have approved image prompts yet. Use /image 1 and /approve_image 1."] : [])
    ],
    safety: {
      autopublishing: false,
      approval_required: true,
      publish_allowed: false
    }
  };
}

function scheduleItemsForTomorrow() {
  const start = tomorrowDate();
  const end = new Date(start);
  end.setDate(start.getDate() + 1);
  return scheduledQueueItems(200).filter((item) => {
    const date = new Date(item.scheduled_time || 0);
    return date >= start && date < end;
  });
}

async function approveSchedulerV2() {
  const updated = readScheduledPosts().map((item) => (item.status || "draft") === "draft"
    ? { ...item, status: "approved", publish_allowed: false, updated_at: new Date().toISOString() }
    : item);
  await writeScheduledPosts(updated);
  await autoSyncProjectBrainV2({ sources: ["schedules"], reason: "schedule_approved" });
  return {
    ok: true,
    module: "AI Scheduler v2",
    approved_count: updated.filter((item) => item.status === "approved").length,
    queue: scheduledQueueItems(50),
    safety: { autopublishing: false, publish_allowed: false }
  };
}

async function createScheduleForDraft(ref = "1", options = {}) {
  const draft = generatedDraftByRef(ref);
  if (!draft) {
    return {
      ok: false,
      code: "draft_not_found",
      message: "Generated draft not found."
    };
  }
  const existing = scheduleForDraft(draft.id);
  if (existing && !options.force) {
    return {
      ok: true,
      module: "AI Scheduler v2",
      created_count: 0,
      schedule: existing,
      message: "Schedule already exists for this draft.",
      safety: { autopublishing: false, approval_required: true, publish_allowed: false }
    };
  }
  const time = options.scheduled_time || parseMoveScheduleTime(options.day || "tomorrow", options.time || "19:30");
  const imagePrompt = approvedImageForDraft(draft.id);
  const item = {
    id: crypto.randomUUID(),
    draft_id: draft.id,
    image_prompt_id: imagePrompt?.id || "",
    scheduled_time: time,
    theme: draft.category || "",
    emotion: draft.emotion || "",
    status: options.status || "draft",
    title: draft.title || "",
    rhythm_step: "manual_gate_test",
    publish_allowed: false,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString()
  };
  const next = [...readScheduledPosts(), item]
    .sort((a, b) => new Date(a.scheduled_time || 0) - new Date(b.scheduled_time || 0));
  await writeScheduledPosts(next);
  return {
    ok: true,
    module: "AI Scheduler v2",
    created_count: 1,
    schedule: item,
    safety: { autopublishing: false, approval_required: true, publish_allowed: false }
  };
}

async function moveScheduledPost(numberText, dayText, timeText) {
  const item = scheduledItemByNumber(numberText);
  if (!item) return null;
  const movedTime = parseMoveScheduleTime(dayText, timeText);
  const updated = readScheduledPosts().map((scheduled) => scheduled.id === item.id
    ? { ...scheduled, scheduled_time: movedTime, status: "draft", publish_allowed: false, updated_at: new Date().toISOString() }
    : scheduled);
  await writeScheduledPosts(updated);
  return updated.find((scheduled) => scheduled.id === item.id);
}

async function unschedulePost(numberText) {
  const item = scheduledItemByNumber(numberText);
  if (!item) return null;
  const next = readScheduledPosts().filter((scheduled) => scheduled.id !== item.id);
  await deleteScheduledPostById(item.id);
  await writeScheduledPosts(next);
  return item;
}

function latestPublishingPackages(limit = 20) {
  return [...readPublishingPackages()]
    .sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0))
    .slice(0, limit);
}

function publishingPackageByNumber(numberText) {
  const index = Number(numberText);
  if (!Number.isInteger(index) || index < 1) return null;
  return latestPublishingPackages(20)[index - 1] || null;
}

function approvedImageForDraft(draftId) {
  return latestImageQueueItems(200).find((item) =>
    (item.draft_id || item.generated_story_id || "") === draftId && item.status === "approved"
  ) || null;
}

function scheduleForDraft(draftId) {
  return scheduledQueueItems(200).find((item) => item.draft_id === draftId) || null;
}

function trackedStoryUrl(shortCodeValue, campaignId) {
  const params = new URLSearchParams();
  if (campaignId) params.set("campaign", campaignId);
  params.set("source", "facebook_comment");
  return `${PUBLIC_BASE_URL}/s/${encodeURIComponent(shortCodeValue)}?${params.toString()}`;
}

async function ensureWebsiteStoryForDraft(draft, { packageId, campaignId, facebookFragment, imagePrompt } = {}) {
  const stories = readStories();
  const existing = stories.find((item) => item.source_draft_id === draft.id);
  const now = new Date().toISOString();
  const id = existing?.id || crypto.randomUUID();
  const code = existing?.short_code || shortCode();
  const trackedUrl = trackedStoryUrl(code, campaignId || existing?.campaign_id || "");
  const category = categories.includes(draft.category)
    ? draft.category
    : detectTopic(`${draft.category || ""} ${draft.title || ""} ${draft.full_story || ""}`);
  const story = {
    ...(existing || {}),
    id,
    title: draft.title || existing?.title || "Жизненная история",
    slug: existing?.slug || uniqueSlug(draft.title || "life-story", stories, id),
    short_code: code,
    category,
    image: imagePrompt?.generated_image_url || existing?.image || "/assets/default-story-cover.png",
    facebook_text: facebookFragment || existing?.facebook_text || draft.hook || "",
    website_text: draft.full_story || draft.moral || existing?.website_text || "",
    comment_text: `Продолжение истории читайте здесь: ${trackedUrl}`,
    status: existing?.status || "draft",
    views: Number(existing?.views || 0),
    clicks: Number(existing?.clicks || 0),
    source_draft_id: draft.id,
    package_id: packageId || existing?.package_id || "",
    campaign_id: campaignId || existing?.campaign_id || "",
    seo_title: existing?.seo_title || `${draft.title || "Жизненная история"} | Жизненные истории`,
    seo_description: existing?.seo_description || buildSeoDescription(draft.full_story || draft.moral || ""),
    ai_assistant_notes: existing?.ai_assistant_notes || "Created by Approval Pipeline for manual website review. Not published automatically.",
    created_at: existing?.created_at || now,
    updated_at: now
  };
  const next = existing
    ? stories.map((item) => item.id === story.id ? story : item)
    : [story, ...stories];
  await writeStories(next);
  return { story, tracked_url: trackedUrl };
}

function generatedImageForPublishingPackage(pkg = {}, imagePrompt = null) {
  return [...readGeneratedImages()]
    .filter((item) => {
      if (!item?.image_url || item.status === "failed") return false;
      return (pkg.id && item.package_id === pkg.id)
        || (imagePrompt?.id && item.image_prompt_id === imagePrompt.id)
        || (pkg.draft_id && item.draft_id === pkg.draft_id);
    })
    .sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0))[0] || null;
}

function packageImageReadiness(pkg = {}, imagePrompt = null) {
  const generatedImage = generatedImageForPublishingPackage(pkg, imagePrompt);
  const promptReady = Boolean(imagePrompt?.id && imagePrompt.status === "approved");
  const imageUploaded = Boolean(generatedImage?.image_url);
  const imageChecked = Boolean(generatedImage && ["approved", "rejected"].includes(generatedImage.status));
  const imageReady = Boolean(generatedImage?.image_url && generatedImage.status === "approved");
  let state = "image_prompt_missing";
  if (promptReady) state = "image_prompt_ready";
  if (imageUploaded) state = "image_uploaded";
  if (imageChecked) state = generatedImage.status === "approved" ? "image_checked" : "image_rejected";
  if (imageReady) state = "image_ready_for_publishing";
  return {
    prompt_ready: promptReady,
    image_uploaded: imageUploaded,
    image_checked: imageChecked,
    image_ready: imageReady,
    state,
    generated_image: generatedImage
  };
}

function normalizedPackageParagraphs(text = "") {
  return String(text || "")
    .replace(/\r\n?/g, "\n")
    .split(/\n{2,}/)
    .map((item) => item.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

function packageDuplicateContent(text = "") {
  const duplicateValues = (values) => {
    const seen = new Set();
    const duplicates = new Set();
    for (const value of values) {
      const key = value.toLocaleLowerCase("ru-RU").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
      if (key.length < 35) continue;
      if (seen.has(key)) duplicates.add(value);
      seen.add(key);
    }
    return [...duplicates];
  };
  const paragraphs = normalizedPackageParagraphs(text);
  const sentences = String(text || "")
    .replace(/\r\n?/g, "\n")
    .split(/(?<=[.!?])\s+/u)
    .map((item) => item.replace(/\s+/g, " ").trim())
    .filter(Boolean);
  return {
    duplicate_paragraphs: duplicateValues(paragraphs),
    duplicate_sentences: duplicateValues(sentences)
  };
}

function packageContentChecks(pkg = {}, draft = null, story = null) {
  const fullStory = String(draft?.full_story || story?.website_text || "").trim();
  const facebookFragment = String(pkg.facebook_fragment || "").trim();
  const commentText = String(pkg.comment_text || "").trim();
  const trackedUrl = String(pkg.tracked_url || "").trim();
  let trackedUrlValid = false;
  try {
    const parsed = new URL(trackedUrl);
    trackedUrlValid = /^https?:$/.test(parsed.protocol) && parsed.pathname.startsWith("/s/");
  } catch {
    trackedUrlValid = false;
  }
  const duplicates = packageDuplicateContent(fullStory);
  return {
    full_story_present: Boolean(fullStory),
    facebook_fragment_present: Boolean(facebookFragment),
    facebook_fragment_has_no_link: Boolean(facebookFragment) && !/https?:\/\//i.test(facebookFragment),
    comment_present: Boolean(commentText),
    tracked_url_valid: trackedUrlValid,
    comment_contains_tracked_url: Boolean(trackedUrl && commentText.includes(trackedUrl)),
    story_linked: Boolean(story?.id && pkg.story_id && story.id === pkg.story_id),
    no_duplicate_paragraphs: duplicates.duplicate_paragraphs.length === 0,
    no_duplicate_sentences: duplicates.duplicate_sentences.length === 0,
    duplicate_paragraphs: duplicates.duplicate_paragraphs,
    duplicate_sentences: duplicates.duplicate_sentences
  };
}

function publishingPackageDetails(pkg) {
  if (!pkg) return null;
  const draft = readGeneratedStories().find((item) => item.id === pkg.draft_id) || null;
  const imagePrompt = readImageQueue().find((item) => item.id === pkg.image_prompt_id) || null;
  const schedule = readScheduledPosts().find((item) => item.id === pkg.schedule_id) || null;
  const story = readStories().find((item) => item.id === pkg.story_id || item.source_draft_id === pkg.draft_id) || null;
  const imageReadiness = packageImageReadiness(pkg, imagePrompt);
  return {
    package: pkg,
    draft,
    image_prompt: imagePrompt,
    generated_image: imageReadiness.generated_image,
    image_readiness: imageReadiness,
    schedule,
    story,
    content_checks: packageContentChecks(pkg, draft, story),
    tracking: packageTrackingSummary(pkg),
    safety: {
      publish_allowed: false,
      approval_required: true,
      facebook_publishing: false
    }
  };
}

async function createPublishingPackageFromDraft(ref = "1") {
  const draft = generatedDraftByRef(ref);
  if (!draft) {
    return {
      ok: false,
      code: "draft_not_found",
      message: "Generated draft not found. Use /drafts to see draft numbers."
    };
  }
  const editorialReview = await ensureEditorialReviewForDraft(draft);
  const imagePrompt = approvedImageForDraft(draft.id);
  const schedule = scheduleForDraft(draft.id);
  const now = new Date().toISOString();
  const existingPackage = latestPublishingPackages(300).find((item) =>
    item.draft_id === draft.id && item.status !== "rejected" && item.status !== "published"
  );
  const packageId = existingPackage?.id || crypto.randomUUID();
  const campaignId = existingPackage?.campaign_id || `campaign_${crypto.randomBytes(9).toString("hex")}`;
  const fragmentRecommendation = buildFacebookFragmentRecommendation();
  const fragment = buildFacebookFragment(draft, fragmentRecommendation);
  const website = await ensureWebsiteStoryForDraft(draft, {
    packageId,
    campaignId,
    facebookFragment: fragment.text,
    imagePrompt
  });
  const pkg = {
    ...(existingPackage || {}),
    id: packageId,
    draft_id: draft.id,
    image_prompt_id: imagePrompt?.id || "",
    schedule_id: schedule?.id || "",
    story_id: website.story.id,
    campaign_id: campaignId,
    tracked_url: website.tracked_url,
    facebook_fragment: fragment.text,
    comment_text: website.story.comment_text,
    fragment_metrics: {
      ...fragment.metrics,
      recommendation: {
        confidence_score: fragmentRecommendation.confidence_score,
        confidence_level: fragmentRecommendation.confidence_level,
        evidence_mode: fragmentRecommendation.evidence_mode,
        posts_analyzed: fragmentRecommendation.posts_analyzed
      }
    },
    telegram_delivery: existingPackage?.telegram_delivery || {},
    status: existingPackage?.status || "review",
    publish_allowed: false,
    approval_required: true,
    created_at: existingPackage?.created_at || now,
    approved_at: existingPackage?.approved_at || null,
    updated_at: now
  };
  const next = existingPackage
    ? readPublishingPackages().map((item) => item.id === pkg.id ? pkg : item)
    : [pkg, ...readPublishingPackages()];
  await writePublishingPackages(next);
  return {
    ok: true,
    module: "Approval Pipeline v2",
    package: pkg,
    details: publishingPackageDetails(pkg),
    editorial_review: editorialReview.review || null,
    warnings: [
      ...(existingPackage ? ["Existing package was refreshed; no duplicate package was created."] : []),
      ...(!editorialReview.ok ? ["Editorial review was not created for this draft."] : []),
      ...(editorialReview.review?.publication_readiness === "needs_edit" ? ["Editorial Board recommends editing before final approval."] : []),
      ...(editorialReview.review?.publication_readiness === "reject" ? ["Editorial Board marks this draft as reject. Review it before packaging further."] : []),
      ...(!imagePrompt ? ["No approved image prompt attached yet. Use /image 1 and /approve_image 1."] : []),
      ...(!schedule ? ["No scheduled slot attached yet. Use /schedule or /schedule week."] : [])
    ],
    safety: {
      publish_allowed: false,
      approval_required: true,
      facebook_publishing: false
    }
  };
}

async function updatePublishingPackageStatus(numberText, status) {
  const allowed = new Set(["review", "approved", "rejected"]);
  if (!allowed.has(status)) return null;
  const pkg = publishingPackageByNumber(numberText) || readPublishingPackages().find((item) => item.id === numberText);
  if (!pkg) return null;
  if (pkg.status === status && status !== "approved") {
    return { ...pkg, idempotent_replay: true };
  }
  const now = new Date().toISOString();
  if (status === "approved") {
    const safetyResult = await checkContentSafetyPackage(pkg.id);
    if (!safetyResult.ok) {
      return {
        ...pkg,
        status: "review",
        safety_blocked: true,
        safety_error: safetyResult.message || "Content Safety check failed.",
        safety_review: null
      };
    }
    const review = safetyResult.review;
    if (!readinessSafetyGateAllows(review)) {
      const blockedStatus = review.recommendation === "reject" ? "rejected" : "review";
      const updated = readPublishingPackages().map((item) => item.id === pkg.id
        ? {
            ...item,
            status: blockedStatus,
            publish_allowed: false,
            approval_required: true,
            approved_at: null,
            safety_blocked: true,
            safety_review_id: review.id,
            updated_at: now
          }
        : item);
      await writePublishingPackages(updated);
      return {
        ...(updated.find((item) => item.id === pkg.id) || pkg),
        safety_blocked: true,
        safety_review: review,
        readiness_blockers: readinessSafetyBlockingIssues(review)
      };
    }
    const readiness = readinessGateCheckPackageSync({ ...pkg, status: "approved", approved_at: now });
    if (readiness.status !== "ready") {
      const updated = readPublishingPackages().map((item) => item.id === pkg.id
        ? {
            ...item,
            status: "review",
            publish_allowed: false,
            approval_required: true,
            approved_at: null,
            safety_blocked: false,
            approval_blocked: true,
            safety_review_id: review.id,
            updated_at: now
          }
        : item);
      await writePublishingPackages(updated);
      return {
        ...(updated.find((item) => item.id === pkg.id) || pkg),
        approval_blocked: true,
        safety_review: review,
        readiness_blockers: readiness.blockers_json,
        readiness
      };
    }
  }
  const updated = readPublishingPackages().map((item) => item.id === pkg.id
    ? {
        ...item,
        status,
        publish_allowed: false,
        approval_required: true,
        approved_at: status === "approved" ? now : item.approved_at || null,
        safety_blocked: false,
        approval_blocked: false,
        safety_review_id: status === "approved" ? latestContentSafetyReviewForPackage(pkg.id)?.id || item.safety_review_id || "" : item.safety_review_id || "",
        updated_at: now
      }
    : item);
  await writePublishingPackages(updated);
  return updated.find((item) => item.id === pkg.id);
}

function readyPublishingPackages() {
  return latestPublishingPackages(100).filter((item) => readinessGateCheckPackageSync(item).status === "ready");
}

function readinessPackageByRef(ref = "1") {
  return publishingPackageByNumber(ref) || readPublishingPackages().find((item) => item.id === ref) || null;
}

function readinessUniqueNextActions(blockers = []) {
  return [...new Set(blockers.map((item) => item.next_action).filter(Boolean))].map((message) => ({ message }));
}

function readinessScoreFromChecks(checks = {}) {
  return [
    checks.package_exists ? 10 : 0,
    checks.safety_passed ? 20 : 0,
    checks.editorial_passed ? 25 : 0,
    checks.image_approved ? 15 : 0,
    checks.schedule_exists ? 10 : 0,
    checks.package_approved ? 15 : 0,
    checks.publish_disabled ? 5 : 0
  ].reduce((sum, value) => sum + value, 0);
}

function readinessStatusFromBlockers(blockers = [], score = 0) {
  if (!blockers.length && score >= 100) return "ready";
  if (blockers.some((item) => item.severity === "hard")) return "blocked";
  return "needs_work";
}

function readinessGateCheckPackageSync(ref = "1") {
  const pkg = typeof ref === "object" && ref?.id ? ref : readinessPackageByRef(ref);
  if (!pkg) {
    const blockers = [readinessIssue("package_missing", "hard", "Публикационный пакет не существует.", "Создайте пакет командой /создать_пакет 1.")];
    return {
      ok: false,
      module: "Final Readiness Gate v1",
      package: null,
      readiness_score: 0,
      status: "blocked",
      blockers_json: blockers,
      next_actions_json: readinessUniqueNextActions(blockers),
      safety: { publish_allowed: false, facebook_publishing: false, approval_required: true }
    };
  }
  const details = publishingPackageDetails(pkg);
  const draft = details?.draft || null;
  const imagePrompt = details?.image_prompt || null;
  const imageReadiness = details?.image_readiness || packageImageReadiness(pkg, imagePrompt);
  const generatedImage = imageReadiness.generated_image || null;
  const schedule = details?.schedule || null;
  const contentChecks = details?.content_checks || packageContentChecks(pkg, draft, details?.story || null);
  const safetyReview = latestContentSafetyReviewForPackage(pkg.id);
  const editorialReview = draft ? latestEditorialReviewForDraft(draft.id) : null;
  const editorialScore = Math.max(
    Number(editorialReview?.editorial_score || 0),
    Number(draft?.final_editorial_score || 0),
    Number(draft?.expected_editorial_score || 0)
  );
  const finalSafetyRecommendation = String(draft?.final_safety_recommendation || safetyReview?.recommendation || "pending");
  const blockers = [];

  if (!draft) blockers.push(readinessIssue("draft_missing", "hard", "В пакете отсутствует черновик.", "Создайте новый пакет из существующего черновика."));

  const safetyBlockers = readinessSafetyBlockingIssues(safetyReview || {});
  if (!safetyReview) blockers.push(...safetyBlockers);
  if (safetyReview && !readinessSafetyGateAllows(safetyReview)) blockers.push(...safetyBlockers);

  if (!editorialReview && !draft?.final_editorial_score) {
    blockers.push(readinessIssue("editorial_missing", "work", "Редакционная проверка отсутствует.", "Запустите /проверить_историю 1."));
  }
  if (editorialScore < 75) {
    blockers.push(readinessIssue("editorial_score_low", "work", `Итоговая редакционная оценка: ${editorialScore}/100.`, "Запустите /улучшить_до_готовности 1."));
  }
  if (finalSafetyRecommendation === "reject") {
    blockers.push(readinessIssue("final_safety_reject", "hard", "Итоговая проверка безопасности отклонила черновик.", "Перепишите черновик до повторной проверки."));
  }
  if (!contentChecks.full_story_present) {
    blockers.push(readinessIssue("full_story_missing", "hard", "Полный текст рассказа отсутствует.", "Восстановите полный рассказ до одобрения."));
  }
  if (!contentChecks.facebook_fragment_present) {
    blockers.push(readinessIssue("facebook_fragment_missing", "hard", "Текст для Facebook отсутствует.", "Создайте Facebook-фрагмент до одобрения."));
  } else if (!contentChecks.facebook_fragment_has_no_link) {
    blockers.push(readinessIssue("facebook_fragment_contains_link", "hard", "Текст для Facebook содержит ссылку.", "Оставьте ссылку только в первом комментарии."));
  }
  if (!contentChecks.comment_present) {
    blockers.push(readinessIssue("first_comment_missing", "hard", "Первый комментарий отсутствует.", "Создайте первый комментарий с отслеживаемой ссылкой."));
  }
  if (!contentChecks.tracked_url_valid || !contentChecks.comment_contains_tracked_url || !contentChecks.story_linked) {
    blockers.push(readinessIssue("tracked_link_invalid", "hard", "Ссылка на продолжение отсутствует, некорректна или ведёт на другую историю.", "Пересоздайте ссылку для этого пакета."));
  }
  if (!contentChecks.no_duplicate_paragraphs || !contentChecks.no_duplicate_sentences) {
    blockers.push(readinessIssue("duplicate_story_content", "hard", "В полном рассказе найдены повторяющиеся предложения или абзацы.", "Удалите повторы и повторите проверку."));
  }
  if (!pkg.image_prompt_id || !imagePrompt) {
    blockers.push(readinessIssue("image_missing", "hard", "Одобренный промпт изображения не прикреплён.", "Создайте промпты командой /картинка 1 и одобрите один."));
  } else if (imagePrompt.status !== "approved") {
    blockers.push(readinessIssue("image_not_approved", "hard", `Промпт изображения имеет статус «${telegramRuLabel(imagePrompt.status || "отсутствует")}».`, "Одобрите промпт изображения."));
  }
  if (!imageReadiness.image_uploaded) {
    blockers.push(readinessIssue("actual_image_missing", "hard", "Есть только промпт: само изображение ещё не загружено и не создано.", "Загрузите или создайте изображение, затем проверьте его."));
  } else if (!imageReadiness.image_checked) {
    blockers.push(readinessIssue("actual_image_not_checked", "hard", "Реальное изображение ещё не проверено.", "Проверьте и одобрите реальное изображение."));
  } else if (!imageReadiness.image_ready) {
    blockers.push(readinessIssue("actual_image_not_approved", "hard", "Реальное изображение не одобрено.", "Выберите и одобрите другое изображение."));
  }
  if (!pkg.schedule_id || !schedule) {
    blockers.push(readinessIssue("schedule_missing", "hard", "В пакете отсутствует время публикации.", "Создайте расписание командой /план."));
  }
  if (pkg.status !== "approved") {
    blockers.push(readinessIssue("package_not_approved", "hard", `Пакет имеет статус «${telegramRuLabel(pkg.status || "review")}».`, "Одобрите пакет командой /одобрить_пакет 1."));
  }
  if (pkg.publish_allowed !== false) {
    blockers.push(readinessIssue("publish_allowed_true", "hard", "Защитный флаг публикации имеет неверное значение.", "Оставьте публикацию отключённой и исправьте защитные настройки."));
  }

  const checks = {
    package_exists: true,
    safety_passed: Boolean(safetyReview && readinessSafetyGateAllows(safetyReview)),
    editorial_passed: editorialScore >= 75 && finalSafetyRecommendation !== "reject",
    image_approved: Boolean(imageReadiness.image_ready),
    schedule_exists: Boolean(schedule),
    package_approved: pkg.status === "approved",
    publish_disabled: pkg.publish_allowed === false
  };
  const readinessScore = readinessScoreFromChecks(checks);
  const status = readinessStatusFromBlockers(blockers, readinessScore);
  return {
    ok: true,
    module: "Final Readiness Gate v1",
    package: pkg,
    package_id: pkg.id,
    draft_id: draft?.id || pkg.draft_id || "",
    title: draft?.title || "",
    readiness_score: readinessScore,
    status,
    checks,
    blockers_json: blockers,
    next_actions_json: readinessUniqueNextActions(blockers),
    safety_review: safetyReview ? {
      id: safetyReview.id,
      recommendation: safetyReview.recommendation,
      safety_score: safetyReview.safety_score,
      originality_score: safetyReview.originality_score,
      facebook_risk: safetyReview.facebook_risk,
      policy_risk: safetyReview.policy_risk
    } : null,
    editorial: {
      review_id: editorialReview?.id || "",
      final_editorial_score: editorialScore,
      final_safety_recommendation: finalSafetyRecommendation
    },
    details: {
      image_prompt_id: imagePrompt?.id || "",
      image_prompt_status: imagePrompt?.status || "missing",
      generated_image_id: generatedImage?.id || "",
      generated_image_status: generatedImage?.status || "missing",
      actual_image_ready: Boolean(imageReadiness.image_ready),
      image_state: imageReadiness.state,
      schedule_id: schedule?.id || "",
      scheduled_time: schedule?.scheduled_time || "",
      package_status: pkg.status || "review",
      publish_allowed: pkg.publish_allowed === true,
      content_checks: contentChecks
    },
    safety: { publish_allowed: false, facebook_publishing: false, approval_required: true }
  };
}

async function readinessGateCheckPackage(ref = "1") {
  const pkg = readinessPackageByRef(ref);
  if (!pkg) return readinessGateCheckPackageSync(ref);
  const details = publishingPackageDetails(pkg);
  if (details?.draft) {
    if (!latestEditorialReviewForDraft(details.draft.id)) await ensureEditorialReviewForDraft(details.draft);
  }
  await checkContentSafetyPackage(pkg.id);
  return readinessGateCheckPackageSync(pkg);
}

function buildReadinessGateDashboardData() {
  const checks = latestPublishingPackages(100).map((pkg) => readinessGateCheckPackageSync(pkg));
  const ready = checks.filter((item) => item.status === "ready");
  const blocked = checks.filter((item) => item.status === "blocked");
  const needsWork = checks.filter((item) => item.status === "needs_work");
  const average = checks.length
    ? Math.round(checks.reduce((sum, item) => sum + Number(item.readiness_score || 0), 0) / checks.length)
    : 0;
  return {
    ok: true,
    module: "Final Readiness Gate v1",
    ready_count: ready.length,
    blocked_count: blocked.length,
    needs_work_count: needsWork.length,
    average_readiness_score: average,
    ready_packages: ready,
    blocked_packages: blocked,
    blockers: checks.flatMap((item) => item.blockers_json.map((blocker) => ({ ...blocker, package_id: item.package_id, title: item.title }))).slice(0, 30),
    safety: { publish_allowed: false, facebook_publishing: false, approval_required: true }
  };
}

function latestPrepublishPreviews(limit = 20) {
  return [...readPrepublishPreviews()]
    .sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0))
    .slice(0, limit);
}

function prepublishPreviewByRef(ref = "1") {
  const index = Number(ref);
  if (Number.isInteger(index) && index >= 1) return latestPrepublishPreviews(20)[index - 1] || null;
  return readPrepublishPreviews().find((item) => item.id === ref || item.package_id === ref) || null;
}

function prepublishFacebookPostText(draft = {}) {
  const optimized = optimizeFacebookPost({
    title: draft.title || "",
    facebook_text: draft.hook || "",
    website_text: draft.full_story || draft.moral || ""
  });
  const text = stripLinks(optimized.facebook_text || draft.hook || draft.title || "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return text || "Preview unavailable: draft text is missing.";
}

function prepublishExpectedReaction({ draft = {}, editorialScore = 0, readinessScore = 0, safetyScore = 0 }) {
  const emotion = telegramRuLabel(draft.emotion || "любопытство");
  const category = telegramRuLabel(draft.category || "жизненная история");
  if (readinessScore >= 95 && editorialScore >= 78 && safetyScore >= 74) {
    return `Вероятны интерес и комментарии: тема «${category}» и эмоция «${emotion}» имеют достаточную силу начала, безопасность и редакционную готовность для ручного теста.`;
  }
  if (readinessScore >= 75) {
    return "Ожидается умеренная реакция: структура готова, но начало и первые комментарии требуют ручной проверки.";
  }
  return "Реакция может быть слабой или рискованной: пакет не готов и не должен переходить к публикации.";
}

function prepublishRiskWarnings(readiness = {}, details = {}) {
  const warnings = [];
  if (readiness.status !== "ready") warnings.push(`Статус готовности: ${telegramRuLabel(readiness.status)}. Переход к публикации заблокирован.`);
  if ((readiness.blockers_json || []).length) {
    warnings.push(...readiness.blockers_json.slice(0, 4).map((item) => item.message));
  }
  if (readiness.safety_review?.facebook_risk && readiness.safety_review.facebook_risk !== "low") warnings.push(`Риск для Facebook: ${telegramRuLabel(readiness.safety_review.facebook_risk)}.`);
  if (readiness.safety_review?.policy_risk && readiness.safety_review.policy_risk !== "low") warnings.push(`Риск нарушения правил: ${telegramRuLabel(readiness.safety_review.policy_risk)}.`);
  if (!details.image_prompt?.id) warnings.push("Одобренный промпт изображения отсутствует.");
  if (!details.image_readiness?.image_ready) warnings.push("Одобренное реальное изображение отсутствует: промпт не является изображением.");
  if (!details.schedule?.scheduled_time) warnings.push("Время публикации не назначено.");
  if (!details.story?.id) warnings.push("Черновик истории для сайта отсутствует.");
  if (details.story?.id && details.story.status !== "published") warnings.push("Перед ручным размещением во Facebook историю на сайте нужно опубликовать отдельно.");
  warnings.push("Это только моделирование: публикация и права записи в Facebook отключены.");
  return [...new Set(warnings)].map((message) => ({ message }));
}

function prepublishChecklist(readiness = {}, details = {}) {
  return [
    { item: "Пакет существует", passed: Boolean(readiness.package_id) },
    { item: "Пакет одобрен", passed: readiness.details?.package_status === "approved" },
    { item: "Проверка безопасности пройдена", passed: Boolean(readiness.checks?.safety_passed) },
    { item: "Редакционная оценка не ниже 75", passed: Boolean(readiness.checks?.editorial_passed) },
    { item: "Одобренное реальное изображение прикреплено", passed: Boolean(readiness.checks?.image_approved) },
    { item: "Время публикации назначено", passed: Boolean(readiness.checks?.schedule_exists) },
    { item: "Оценка готовности равна 100", passed: Number(readiness.readiness_score || 0) >= 100 },
    { item: "Черновик истории на сайте связан с пакетом", passed: Boolean(details.story?.id) },
    { item: "Отслеживаемая ссылка создана", passed: Boolean(readiness.package?.tracked_url) },
    { item: "История на сайте опубликована вручную до Facebook", passed: details.story?.status === "published" },
    { item: "Автоматическая публикация остаётся отключённой", passed: readiness.package?.publish_allowed === false },
    { item: "Запись в Facebook не выполнялась", passed: true },
    { item: "Решение владельца по-прежнему обязательно", passed: true }
  ].map((row) => ({
    ...row,
    note: row.passed ? "выполнено" : "требует внимания"
  }));
}

async function createPrepublishPreviewForPackage(ref = "1") {
  const readiness = await readinessGateCheckPackage(ref || "1");
  if (readiness.status !== "ready") {
    return {
      ok: false,
      module: "Pre-Publish Simulator v1",
      code: "package_not_ready",
      message: "Package must pass Final Readiness Gate before preview.",
      readiness,
      safety: { publishing_enabled: false, facebook_posting_enabled: false, write_permissions_required: false }
    };
  }
  const details = publishingPackageDetails(readiness.package);
  const draft = details?.draft || {};
  const imagePrompt = details?.image_prompt || {};
  const schedule = details?.schedule || {};
  const selectedVisual = selectedVisualConceptForPackage(readiness.package_id, draft.id || "");
  const visualQuality = selectedVisual ? latestVisualQualityReviewForConcept(selectedVisual.id) : null;
  const facebookFragment = readiness.package.facebook_fragment || prepublishFacebookPostText(draft);
  const trackedUrl = readiness.package.tracked_url || "";
  const commentText = readiness.package.comment_text || (trackedUrl ? `Продолжение истории читайте здесь: ${trackedUrl}` : "");
  const preview = {
    id: crypto.randomUUID(),
    package_id: readiness.package_id,
    post_text: facebookFragment,
    image_prompt_id: imagePrompt.id || "",
    visual_concept_id: selectedVisual?.id || "",
    preferred_image_prompt: selectedVisual?.prompt || imagePrompt.prompt || "",
    visual_quality_review_id: visualQuality?.id || "",
    visual_quality_score: Number(visualQuality?.visual_quality_score || 0),
    visual_quality_recommendation: visualQuality?.recommendation || "",
    story_id: readiness.package.story_id || details.story?.id || "",
    tracked_url: trackedUrl,
    comment_text: commentText,
    facebook_fragment: facebookFragment,
    fragment_metrics: readiness.package.fragment_metrics || {},
    scheduled_time: schedule.scheduled_time || readiness.details?.scheduled_time || null,
    safety_score: Number(readiness.safety_review?.safety_score || 0),
    editorial_score: Number(readiness.editorial?.final_editorial_score || 0),
    readiness_score: Number(readiness.readiness_score || 0),
    expected_reaction: prepublishExpectedReaction({
      draft,
      editorialScore: Number(readiness.editorial?.final_editorial_score || 0),
      readinessScore: Number(readiness.readiness_score || 0),
      safetyScore: Number(readiness.safety_review?.safety_score || 0)
    }),
    risk_warnings_json: prepublishRiskWarnings(readiness, details),
    checklist_json: prepublishChecklist(readiness, details),
    created_at: new Date().toISOString()
  };
  const next = [preview, ...readPrepublishPreviews()];
  await writePrepublishPreviews(next);
  return {
    ok: true,
    module: "Pre-Publish Simulator v1",
    preview,
    package: readiness.package,
    draft: {
      id: draft.id || "",
      title: draft.title || "",
      category: draft.category || "",
      emotion: draft.emotion || "",
      website_preview_url: readiness.package.id ? `${PUBLIC_BASE_URL}/story-preview/${encodeURIComponent(readiness.package.id)}` : "",
      tracked_url: trackedUrl,
      website_status: details.story?.status || "missing"
    },
    image_prompt: {
      id: imagePrompt.id || "",
      status: imagePrompt.status || "",
      preferred_visual_concept_id: selectedVisual?.id || "",
      visual_quality_score: Number(visualQuality?.visual_quality_score || 0),
      visual_quality_recommendation: visualQuality?.recommendation || "",
      prompt: selectedVisual?.prompt || imagePrompt.prompt || "",
      original_prompt: imagePrompt.prompt || "",
      generated_image_url: imagePrompt.generated_image_url || ""
    },
    schedule: {
      id: schedule.id || "",
      scheduled_time: schedule.scheduled_time || ""
    },
    readiness,
    safety: { publishing_enabled: false, facebook_posting_enabled: false, write_permissions_required: false }
  };
}

function buildPrepublishDashboardData() {
  const previews = latestPrepublishPreviews(20);
  const previewedPackageIds = new Set(previews.map((item) => item.package_id));
  const readyWithoutPreview = readyPublishingPackages()
    .filter((pkg) => !previewedPackageIds.has(pkg.id))
    .map((pkg) => readinessGateCheckPackageSync(pkg));
  return {
    ok: true,
    module: "Pre-Publish Simulator v1",
    latest_previews: previews,
    ready_without_preview: readyWithoutPreview,
    preview_status: {
      previews_count: readPrepublishPreviews().length,
      ready_without_preview_count: readyWithoutPreview.length,
      publishing_enabled: false,
      facebook_write_permissions_required: false
    },
    safety: { publishing_enabled: false, facebook_posting_enabled: false, autopublishing: false }
  };
}

function buildAutopilotV1Status() {
  const page = buildAIPageAnalysis();
  const competitor = buildCompetitorAutopilotAnalysis();
  const research = readInternetResearchItems();
  const ideas = readStoryIdeas();
  const imageQueue = readImageQueue();
  const plan = readContentPlan();
  const scheduledPosts = readScheduledPosts();
  const fb = facebookConfigStatus();
  return {
    ok: true,
    module: "AI Autopilot v1",
    generated_at: new Date().toISOString(),
    system: {
      facebook_loading: readFacebookPosts().length > 0 ? "working" : (fb.configured ? "connected_empty" : "not_connected"),
      project_brain: readProjectBrain().updated_at ? "active" : "needs_refresh",
      telegram: telegramConfigStatus().configured ? "connected" : "not_connected",
      autopublishing: "disabled",
      approval_required: true
    },
    modules: {
      ai_page_analyzer: { status: "ready", posts_analyzed: page.posts_analyzed },
      internet_story_researcher: { status: "ready", saved_items: research.length },
      competitor_analyzer: { status: "ready", competitors: competitor.competitors_count },
      story_generator: { status: "ready", ideas: ideas.length },
      image_generator_queue: { status: "ready", queued: imageQueue.length },
      telegram_control: { status: telegramConfigStatus().configured ? "connected" : "needs_env" },
      scheduler: { status: "ready", planned_items: plan.length },
      scheduler_v2: { status: "ready", scheduled_posts: scheduledPosts.length, approved: scheduledPosts.filter((item) => item.status === "approved").length },
      emotion_engine: { status: "ready", timelines: readEmotionTimelines().length }
    },
    top_signals: {
      themes: page.best_themes.slice(0, 5),
      emotions: page.best_emotions.slice(0, 5),
      hooks: page.best_hooks.slice(0, 5),
      formats: page.best_formats.slice(0, 5)
    },
    safety: {
      no_auto_publishing: true,
      no_competitor_copying: true,
      no_tokens_in_logs: true
    }
  };
}

async function runAutopilotV1Plan() {
  const analysis = buildAIPageAnalysis();
  const research = await runInternetStoryResearch({});
  const ideas = await generateStoryIdeas({ count: 3 });
  const imageQueue = await enqueueImagePromptsForIdeas();
  const plan = await createDailyContentPlan({ days: 1, slots_per_day: 3 });
  const brain = await updateProjectBrain();
  return {
    ok: true,
    module: "AI Autopilot v1 Orchestrator",
    message: "Autopilot v1 prepared analysis, research, story ideas, image prompts and a manual approval content plan. Nothing was published.",
    analysis,
    research: { found_count: research.found_count, saved_new: research.saved_new },
    ideas: { generated_count: ideas.generated_count, total: ideas.ideas.length },
    image_queue: { created_count: imageQueue.created_count, total: imageQueue.queue.length },
    content_plan: { created_count: plan.created_count, total: plan.plan.length },
    project_brain_updated_at: brain.updated_at,
    safety: {
      publish_allowed: false,
      approval_required: true
    }
  };
}

function renderProjectBrainDashboard() {
  const dnaItems = readStoryDna().length ? readStoryDna() : readResearchStories().map(storyDnaFromResearchStory).filter(Boolean);
  const stats = buildStoryDnaStatistics(dnaItems);
  const brain = readProjectBrain().updated_at ? readProjectBrain() : rebuildProjectBrain();
  const autoState = brain.internet_research?.project_brain_v2_auto || {};
  const history = Array.isArray(autoState.history) ? autoState.history : [];
  const recommendations = autoState.recommendations || buildProjectBrainV2Recommendations();
  const rowList = (items = [], empty = "No data yet.") => items.length
    ? `<ol class="insight-list">${items.slice(0, 8).map((item) => `<li><strong>${escapeHtml(item.name)}</strong><span>${Number(item.count || 0)} signals · avg score ${Number(item.avg_score || 0)}</span></li>`).join("")}</ol>`
    : `<p class="empty-table">${escapeHtml(empty)}</p>`;
  const rhythmList = (items = []) => items.length
    ? `<ol class="insight-list">${items.slice(0, 8).map((item) => `<li><strong>${escapeHtml(item.name)}</strong><span>${Number(item.count || 0)} patterns</span></li>`).join("")}</ol>`
    : `<p class="empty-table">No rhythm data yet.</p>`;
  const dnaRows = dnaItems.slice(0, 12).map((item) => `<tr>
    <td>${escapeHtml(item.source_type || "")}</td>
    <td>${escapeHtml(item.main_theme || "")}</td>
    <td>${escapeHtml(item.emotion || "")}</td>
    <td>${escapeHtml(item.hook_type || "")}</td>
    <td>${escapeHtml(item.conflict_type || "")}</td>
    <td>${escapeHtml(item.twist_type || "")}</td>
    <td>${Number(item.viral_score || 0)}</td>
  </tr>`).join("") || `<tr><td colspan="7">Run Internet Research to create Story DNA patterns.</td></tr>`;
  const graphRows = (items = [], valueKey, label) => items.length
    ? `<ol class="insight-list">${items.slice(-10).map((item) => `<li><strong>${escapeHtml(new Date(item.at).toLocaleString("ru-RU"))}</strong><span>${escapeHtml(label)}: ${Number(item[valueKey] || 0)} · ${escapeHtml(item.reason || "sync")}</span></li>`).join("")}</ol>`
    : `<p class="empty-table">No ${escapeHtml(label)} history yet.</p>`;
  return layout("Project Brain", `${renderHeader()}
    <main class="insights-page">
      <section class="insights-hero">
        <p class="kicker">Project Brain v2 Core</p>
        <h1>Project Brain</h1>
        <p>Central memory for story patterns. It learns from research summaries and performance signals, stores structures only, and never saves full copyrighted stories.</p>
      </section>

      <section class="insight-card">
        <div class="section-title">
          <div>
            <h2>Brain Status</h2>
            <p class="helper-text">Auto Sync is active. Manual import buttons are no longer required. Analysis only, no publishing.</p>
          </div>
        </div>
        <div class="autopilot-status-grid">
          <article><span>Story DNA count</span><strong>${stats.story_dna_count}</strong><p>Pattern records, not full stories.</p></article>
          <article><span>Brain confidence</span><strong>${stats.brain_confidence_score}%</strong><p>Based on DNA volume and pattern diversity.</p></article>
          <article><span>Auto Sync</span><strong>${autoState.automatic_sync_enabled ? "active" : "ready"}</strong><p>${escapeHtml(autoState.last_learning_time || "Waiting for next data event.")}</p></article>
          <article><span>Safety</span><strong>patterns only</strong><p>No full copyrighted text. No publishing.</p></article>
        </div>
      </section>

      <section class="insight-card">
        <h2>Auto Sync Timeline</h2>
        <div class="autopilot-status-grid">
          <article><span>Last learning time</span><strong>${escapeHtml(autoState.last_learning_time || "not yet")}</strong><p>Updated after every import/sync event.</p></article>
          <article><span>Last Facebook sync</span><strong>${escapeHtml(autoState.last_facebook_sync || "not yet")}</strong><p>Runs after Load Page Posts.</p></article>
          <article><span>Last Research sync</span><strong>${escapeHtml(autoState.last_research_sync || "not yet")}</strong><p>Runs after Internet Research saves summaries.</p></article>
          <article><span>Last Story sync</span><strong>${escapeHtml(autoState.last_story_sync || "not yet")}</strong><p>Runs after Story Generator creates drafts.</p></article>
          <article><span>Last Image sync</span><strong>${escapeHtml(autoState.last_image_sync || "not yet")}</strong><p>Runs after image prompt approval.</p></article>
          <article><span>Last Schedule sync</span><strong>${escapeHtml(autoState.last_schedule_sync || "not yet")}</strong><p>Runs after schedule approval.</p></article>
        </div>
      </section>

      <section class="insight-grid">
        <article class="insight-card"><h2>DNA growth graph</h2>${graphRows(history, "story_dna_count", "DNA")}</article>
        <article class="insight-card"><h2>Confidence history</h2>${graphRows(history, "confidence_score", "confidence")}</article>
      </section>

      <section class="insight-card">
        <h2>Recommendations</h2>
        <div class="autopilot-status-grid">
          <article><span>Next theme</span><strong>${escapeHtml(recommendations.suggested_next_story_type.theme)}</strong><p>${escapeHtml(recommendations.suggested_next_story_type.conflict_type)}</p></article>
          <article><span>Best emotion</span><strong>${escapeHtml(recommendations.suggested_next_story_type.emotion)}</strong><p>Use in the first 1-2 lines.</p></article>
          <article><span>Best hook</span><strong>${escapeHtml(recommendations.suggested_next_story_type.hook_type)}</strong><p>${escapeHtml(recommendations.suggested_next_story_type.format)}</p></article>
          <article><span>Best length</span><strong>${escapeHtml(recommendations.suggested_next_story_type.story_length)}</strong><p>${escapeHtml(recommendations.reason_why)}</p></article>
          <article><span>Facebook fragment</span><strong>${escapeHtml(recommendations.facebook_fragment.recommended_length_bucket)}</strong><p>${Number(recommendations.facebook_fragment.target_words || 0)} words · ${Number(recommendations.facebook_fragment.target_paragraphs || 0)} paragraphs</p></article>
          <article><span>Fragment confidence</span><strong>${Number(recommendations.facebook_fragment.confidence_score || 0)}%</strong><p>${escapeHtml(recommendations.facebook_fragment.evidence_mode)} · ${Number(recommendations.facebook_fragment.posts_analyzed || 0)} own posts</p></article>
          <article><span>Break point</span><strong>${escapeHtml(recommendations.facebook_fragment.confidence_level)}</strong><p>${escapeHtml(recommendations.facebook_fragment.recommended_break_point)}</p></article>
        </div>
        <h3>Avoid topics</h3>
        ${recommendations.avoid_topics.length ? rowList(recommendations.avoid_topics, "No weak topics yet.") : `<p class="empty-table">No weak topics yet.</p>`}
      </section>

      <section class="insight-grid">
        <article class="insight-card"><h2>Top emotions</h2>${rowList(stats.top_emotions, "No emotions yet.")}</article>
        <article class="insight-card"><h2>Top hooks</h2>${rowList(stats.top_hooks, "No hooks yet.")}</article>
      </section>

      <section class="insight-grid">
        <article class="insight-card"><h2>Top endings</h2>${rowList(stats.top_endings, "No endings yet.")}</article>
        <article class="insight-card"><h2>Top conflicts</h2>${rowList(stats.top_conflicts, "No conflicts yet.")}</article>
      </section>

      <section class="insight-grid">
        <article class="insight-card"><h2>Trending topics</h2>${rowList(stats.trending_topics, "No topics yet.")}</article>
        <article class="insight-card"><h2>Story rhythm analysis</h2>${rhythmList(stats.story_rhythm_analysis)}</article>
      </section>

      <section class="insight-card">
        <h2>Most successful structures</h2>
        ${rowList(stats.most_successful_structures, "No structure data yet.")}
      </section>

      <section class="insight-grid">
        <article class="insight-card">
          <h2>Brain Memory: what worked</h2>
          <ol class="insight-list">${(autoState.permanent_memory?.what_works || stats.brain_memory.worked).length ? (autoState.permanent_memory?.what_works || stats.brain_memory.worked).slice(0, 6).map((item) => `<li><strong>${escapeHtml(item.pattern || item)}</strong><span>${item.avg_score ? `score ${item.avg_score}` : ""}</span></li>`).join("") : "<li><strong>Not enough data yet</strong></li>"}</ol>
        </article>
        <article class="insight-card">
          <h2>What to avoid</h2>
          <ol class="insight-list">${(autoState.permanent_memory?.avoid || stats.brain_memory.avoid).map((item) => `<li><strong>${escapeHtml(item)}</strong></li>`).join("")}</ol>
        </article>
      </section>

      <section class="insight-grid">
        <article class="insight-card">
          <h2>Emerging trends</h2>
          <ol class="insight-list">${(autoState.permanent_memory?.emerging_trends || []).length ? autoState.permanent_memory.emerging_trends.map((item) => `<li><strong>${escapeHtml(item)}</strong></li>`).join("") : "<li><strong>Not enough trend history yet</strong></li>"}</ol>
        </article>
        <article class="insight-card">
          <h2>Seasonal themes</h2>
          <ol class="insight-list">${(autoState.permanent_memory?.seasonal_themes || []).length ? autoState.permanent_memory.seasonal_themes.map((item) => `<li><strong>${escapeHtml(item)}</strong></li>`).join("") : "<li><strong>Seasonal memory will appear after sync.</strong></li>"}</ol>
        </article>
      </section>

      <section class="insight-grid">
        <article class="insight-card">
          <h2>Approved image prompt memory</h2>
          <ol class="insight-list">${(autoState.visual_memory?.top_compositions || []).length ? autoState.visual_memory.top_compositions.map((item) => `<li><strong>${escapeHtml(item.name)}</strong><span>${item.count} approved prompts</span></li>`).join("") : "<li><strong>No approved image prompts yet</strong></li>"}</ol>
        </article>
        <article class="insight-card">
          <h2>Approved schedule memory</h2>
          <ol class="insight-list">${(autoState.schedule_memory?.best_publish_hours || []).length ? autoState.schedule_memory.best_publish_hours.map((item) => `<li><strong>${escapeHtml(item.name)}</strong><span>${item.count} approved slots</span></li>`).join("") : "<li><strong>No approved schedule slots yet</strong></li>"}</ol>
        </article>
      </section>

      <section class="insight-card">
        <h2>Latest Story DNA records</h2>
        <div class="facebook-table-wrap">
          <table class="facebook-table">
            <thead><tr><th>Source</th><th>Theme</th><th>Emotion</th><th>Hook</th><th>Conflict</th><th>Twist</th><th>Viral</th></tr></thead>
            <tbody>${dnaRows}</tbody>
          </table>
        </div>
      </section>
    </main>`);
}

function renderStyleBrainDashboard() {
  const profiles = readStyleBrainProfiles();
  const recommendations = buildStyleBrainRecommendations(profiles);
  const stats = recommendations.statistics;
  const list = (items = [], empty = "No data yet.") => items.length
    ? `<ol class="insight-list">${items.slice(0, 8).map((item) => `<li><strong>${escapeHtml(item.name || item)}</strong><span>${item.count ? `${item.count} signals` : ""}</span></li>`).join("")}</ol>`
    : `<p class="empty-table">${escapeHtml(empty)}</p>`;
  const tips = (items = []) => `<ol class="insight-list">${items.map((item) => `<li><strong>${escapeHtml(item)}</strong></li>`).join("")}</ol>`;
  const profileRows = profiles.slice(0, 20).map((item) => `<tr>
    <td>${escapeHtml(item.source_type || "")}</td>
    <td>${Number(item.hook_strength || 0)}</td>
    <td>${Number(item.emotional_intensity || 0)}</td>
    <td>${Number(item.dialogue_density || 0)}</td>
    <td>${Number(item.boring_risk || 0)}</td>
    <td>${Number(item.human_realism_score || 0)}</td>
    <td>${escapeHtml(item.opening_style || "")}</td>
  </tr>`).join("") || `<tr><td colspan="7">Run Style Brain refresh after loading Facebook posts, research, or drafts.</td></tr>`;
  return layout("Style Brain", `${renderHeader()}
    <main class="insights-page">
      <section class="insights-hero">
        <p class="kicker">Style Brain v1</p>
        <h1>Style Brain</h1>
        <p>Analyzes narrative style, emotional rhythm, hook strength and human realism. It guides Story Generator and never publishes anything.</p>
      </section>

      <section class="insight-card">
        <div class="section-title">
          <div>
            <h2>Style Status</h2>
            <p class="helper-text">Stores structure and style signals only. No full copyrighted stories are stored.</p>
          </div>
          <div class="button-row">
            <button class="primary-btn" id="styleBrainRefreshBtn" type="button">Refresh Style Brain</button>
          </div>
        </div>
        <div class="autopilot-status-grid">
          <article><span>Profiles</span><strong>${stats.profiles_count}</strong><p>Facebook, generated, research summaries, approved packages.</p></article>
          <article><span>Hook strength</span><strong>${stats.hook_strength}%</strong><p>Average first-line pulling power.</p></article>
          <article><span>Emotion intensity</span><strong>${stats.emotional_intensity}%</strong><p>Conflict and feeling signal.</p></article>
          <article><span>Dialogue density</span><strong>${stats.dialogue_density}%</strong><p>Natural speech signal.</p></article>
          <article><span>Boring risk</span><strong>${stats.boring_risk}%</strong><p>Lower is better.</p></article>
          <article><span>Human realism</span><strong>${stats.human_realism_score}%</strong><p>Everyday details and believable texture.</p></article>
        </div>
        <p id="styleBrainMessage" class="helper-text">Ready.</p>
      </section>

      <section class="insight-grid">
        <article class="insight-card"><h2>Current Recommendations</h2>
          <p><strong>Opening:</strong> ${escapeHtml(recommendations.ideal_opening_style)}</p>
          <p><strong>Hook:</strong> ${escapeHtml(recommendations.ideal_hook_type)}</p>
          <p><strong>Dialogue:</strong> ${escapeHtml(recommendations.ideal_dialogue_density)}</p>
          <p><strong>Paragraph rhythm:</strong> ${escapeHtml(recommendations.paragraph_rhythm)}</p>
        </article>
        <article class="insight-card"><h2>Top Opening Styles</h2>${list(stats.top_opening_styles)}</article>
      </section>

      <section class="insight-grid">
        <article class="insight-card"><h2>What Makes Drafts Boring</h2>${tips(recommendations.what_makes_current_drafts_boring)}</article>
        <article class="insight-card"><h2>Make Stories More Human</h2>${tips(recommendations.how_to_make_stories_more_human)}</article>
      </section>

      <section class="insight-grid">
        <article class="insight-card"><h2>Words / Structures To Avoid</h2>${tips(recommendations.words_structures_to_avoid)}</article>
        <article class="insight-card"><h2>Rhythm Signals</h2>
          <h3>Sentence rhythm</h3>${list(stats.top_sentence_rhythms)}
          <h3>Paragraph rhythm</h3>${list(stats.top_paragraph_rhythms)}
        </article>
      </section>

      <section class="insight-card">
        <h2>Latest Style Profiles</h2>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Source</th><th>Hook</th><th>Emotion</th><th>Dialogue</th><th>Boring</th><th>Realism</th><th>Opening</th></tr></thead>
            <tbody>${profileRows}</tbody>
          </table>
        </div>
      </section>
    </main>
    <script>
      const styleMessage = document.getElementById("styleBrainMessage");
      document.getElementById("styleBrainRefreshBtn").addEventListener("click", async () => {
        styleMessage.textContent = "Refreshing...";
        try {
          const response = await fetch("/api/style-brain-v1/refresh", { method: "POST" });
          const result = await response.json();
          styleMessage.textContent = result.ok ? "Style Brain refreshed. Reloading..." : (result.message || "Refresh failed.");
          if (result.ok) window.location.reload();
        } catch (error) {
          styleMessage.textContent = error.message;
        }
      });
    </script>`);
}

function renderContentSafetyDashboard() {
  const data = buildContentSafetyDashboardData();
  const riskRows = (items = [], empty = "No items yet.") => items.length
    ? items.slice(0, 10).map((item) => `<tr>
      <td>${escapeHtml(item.draft_id || item.package_id || "")}</td>
      <td>${Number(item.safety_score || 0)}</td>
      <td>${Number(item.originality_score || 0)}</td>
      <td>${escapeHtml(item.facebook_risk || "")}</td>
      <td>${escapeHtml(item.recommendation || "")}</td>
      <td>${escapeHtml((item.issues_json || []).slice(0, 2).map((issue) => issue.message || issue).join("; "))}</td>
    </tr>`).join("")
    : `<tr><td colspan="6">${escapeHtml(empty)}</td></tr>`;
  const packageRows = (items = []) => items.length
    ? items.slice(0, 10).map((pkg) => {
        const review = latestContentSafetyReviewForPackage(pkg.id);
        return `<tr><td>${escapeHtml(pkg.id)}</td><td>${escapeHtml(pkg.draft_id || "")}</td><td>${Number(review?.safety_score || 0)}</td><td>${escapeHtml(review?.recommendation || "")}</td></tr>`;
      }).join("")
    : `<tr><td colspan="4">No safe packages yet.</td></tr>`;
  return layout("Content Safety AI", `${renderHeader()}
    <main class="insights-page">
      <section class="insights-hero">
        <p class="kicker">Content Safety AI v1</p>
        <h1>Content Safety AI</h1>
        <p>Checks originality, Facebook risk, quality risk and policy risk before a package can become ready. Publishing stays disabled.</p>
      </section>

      <section class="insight-card">
        <div class="section-title">
          <div>
            <h2>Safety Status</h2>
            <p class="helper-text">No publishing. No Facebook posting. Reviews store scores, issues and suggestions only.</p>
          </div>
        </div>
        <div class="autopilot-status-grid">
          <article><span>Reviews</span><strong>${data.reviews_count}</strong><p>Total safety checks.</p></article>
          <article><span>Average safety</span><strong>${data.average_safety_score}%</strong><p>Across saved reviews.</p></article>
          <article><span>High risk drafts</span><strong>${data.high_risk_drafts.length}</strong><p>Reject/high-risk signals.</p></article>
          <article><span>Needs edit</span><strong>${data.needs_edit_drafts.length}</strong><p>Cannot become ready yet.</p></article>
          <article><span>Safe packages</span><strong>${data.safe_packages.length}</strong><p>Approved and safety-passed.</p></article>
          <article><span>Publishing</span><strong>disabled</strong><p>Manual approval only, no auto posting.</p></article>
        </div>
      </section>

      <section class="insight-card">
        <h2>Latest Reviews</h2>
        <div class="table-wrap"><table>
          <thead><tr><th>Draft/Package</th><th>Safety</th><th>Originality</th><th>FB Risk</th><th>Recommendation</th><th>Issues</th></tr></thead>
          <tbody>${riskRows(data.latest_reviews, "No safety reviews yet.")}</tbody>
        </table></div>
      </section>

      <section class="insight-grid">
        <article class="insight-card">
          <h2>High Risk Drafts</h2>
          <div class="table-wrap"><table><tbody>${riskRows(data.high_risk_drafts, "No high risk drafts.")}</tbody></table></div>
        </article>
        <article class="insight-card">
          <h2>Needs Edit Drafts</h2>
          <div class="table-wrap"><table><tbody>${riskRows(data.needs_edit_drafts, "No needs-edit drafts.")}</tbody></table></div>
        </article>
      </section>

      <section class="insight-card">
        <h2>Safe Packages</h2>
        <div class="table-wrap"><table>
          <thead><tr><th>Package</th><th>Draft</th><th>Safety</th><th>Recommendation</th></tr></thead>
          <tbody>${packageRows(data.safe_packages)}</tbody>
        </table></div>
      </section>
    </main>`);
}

function renderEditorialBoardDashboard() {
  const data = buildEditorialBoardDashboardData();
  const rewriter = buildEditorialRewriterDashboardData();
  const reviewRows = (items = [], empty = "No editorial reviews yet.") => items.length
    ? items.slice(0, 12).map((item) => `<tr>
      <td>${escapeHtml(shortText(item.draft_id || "", 42))}</td>
      <td>${Number(item.editorial_score || 0)}</td>
      <td>${Number(item.reader_retention_prediction || 0)}</td>
      <td>${Number(item.comment_prediction || 0)}</td>
      <td>${Number(item.share_prediction || 0)}</td>
      <td>${escapeHtml(item.publication_readiness || "")}</td>
      <td>${escapeHtml((item.improvement_plan_json || []).slice(0, 2).join("; "))}</td>
    </tr>`).join("")
    : `<tr><td colspan="7">${escapeHtml(empty)}</td></tr>`;
  const signalList = (items = [], empty = "No data yet.") => items.length
    ? items.map((item) => `<li><strong>${escapeHtml(item.name)}</strong><span>${Number(item.count || 0)}</span></li>`).join("")
    : `<li><strong>${escapeHtml(empty)}</strong></li>`;
  const rewriteRows = rewriter.latest_rewrites.length
    ? rewriter.latest_rewrites.slice(0, 10).map((item) => `<tr>
      <td>${escapeHtml(shortText(item.title || "", 52))}</td>
      <td>${Number(item.revision_number || 0)}</td>
      <td>${Number(item.previous_editorial_score || 0)}</td>
      <td>${Number(item.actual_editorial_score || item.expected_editorial_score || 0)}</td>
      <td>${escapeHtml(item.publication_readiness || "")}</td>
      <td>${escapeHtml(item.status || "")}</td>
    </tr>`).join("")
    : `<tr><td colspan="6">No editorial rewrites yet.</td></tr>`;
  const autoPassRows = (items = [], empty = "No drafts yet.") => items.length
    ? items.slice(0, 10).map((item) => `<tr>
      <td>${escapeHtml(shortText(item.title || item.id || "", 58))}</td>
      <td>${escapeHtml(item.revision_type || "original")}</td>
      <td>${Number(item.editorial_score || 0)}</td>
      <td>${escapeHtml(item.safety_recommendation || "pending")}</td>
      <td>${escapeHtml(item.status || "")}</td>
    </tr>`).join("")
    : `<tr><td colspan="5">${escapeHtml(empty)}</td></tr>`;
  const chainRows = rewriter.revision_chains.length
    ? rewriter.revision_chains.slice(0, 5).map((chain) => `<li><strong>${escapeHtml(shortText(chain.parent_draft_id, 28))}</strong><span>${chain.revisions.length} versions</span></li>`).join("")
    : "<li><strong>No revision chains yet</strong></li>";
  return layout("AI Editorial Board", `${renderHeader()}
    <main class="insights-page">
      <section class="insights-hero">
        <p class="kicker">AI Editorial Board v1</p>
        <h1>AI Editorial Board</h1>
        <p>Reviews generated stories before Approval Pipeline. It scores hook, opening, emotion, dialogue, rhythm, twist, ending, realism, Facebook readability, originality and Content Safety. Draft text is never overwritten.</p>
      </section>

      <section class="insight-card">
        <div class="section-title">
          <div>
            <h2>Editorial Status</h2>
            <p class="helper-text">No publishing. No Facebook posting. Reviews are advice and safety signals only.</p>
          </div>
        </div>
        <div class="autopilot-status-grid">
          <article><span>Reviews</span><strong>${data.reviews_count}</strong><p>Total saved editorial reviews.</p></article>
          <article><span>Average score</span><strong>${data.average_editorial_score}%</strong><p>Average editorial quality.</p></article>
          <article><span>Best stories</span><strong>${data.best_stories.length}</strong><p>Highest editorial scores.</p></article>
          <article><span>Need work</span><strong>${data.stories_needing_improvement.length}</strong><p>Review / needs edit / reject.</p></article>
          <article><span>Content Safety</span><strong>required</strong><p>Safety AI is reused by every review.</p></article>
          <article><span>Publishing</span><strong>disabled</strong><p>Manual approval only, no autoposting.</p></article>
        </div>
      </section>

      <section class="insight-card">
        <h2>Latest Reviews</h2>
        <div class="table-wrap"><table>
          <thead><tr><th>Draft</th><th>Editorial</th><th>Retention</th><th>Comments</th><th>Shares</th><th>Readiness</th><th>Improvement Plan</th></tr></thead>
          <tbody>${reviewRows(data.latest_reviews)}</tbody>
        </table></div>
      </section>

      <section class="insight-grid">
        <article class="insight-card">
          <h2>Best Stories</h2>
          <div class="table-wrap"><table><tbody>${reviewRows(data.best_stories, "No best stories yet.")}</tbody></table></div>
        </article>
        <article class="insight-card">
          <h2>Stories Needing Improvement</h2>
          <div class="table-wrap"><table><tbody>${reviewRows(data.stories_needing_improvement, "No stories need improvement.")}</tbody></table></div>
        </article>
      </section>

      <section class="insight-grid">
        <article class="insight-card">
          <h2>Top Strengths</h2>
          <ol class="insight-list">${signalList(data.top_strengths)}</ol>
        </article>
        <article class="insight-card">
          <h2>Top Weaknesses</h2>
          <ol class="insight-list">${signalList(data.top_weaknesses)}</ol>
        </article>
      </section>

      <section class="insight-card">
        <div class="section-title">
          <div>
            <h2>Editorial Rewriter v1</h2>
            <p class="helper-text">Creates separate improved drafts from editorial reviews. Originals are preserved, publishing stays disabled.</p>
          </div>
        </div>
        <div class="autopilot-status-grid">
          <article><span>Latest rewrites</span><strong>${rewriter.rewrites_count}</strong><p>Total editorial rewrite drafts.</p></article>
          <article><span>Drafts improved</span><strong>${rewriter.drafts_improved}</strong><p>Original drafts with revision chains.</p></article>
          <article><span>Safety</span><strong>required</strong><p>Every rewrite gets Content Safety and Editorial Review.</p></article>
        </div>
        <div class="table-wrap"><table>
          <thead><tr><th>Draft</th><th>Revision</th><th>Before</th><th>After/Expected</th><th>Readiness</th><th>Status</th></tr></thead>
          <tbody>${rewriteRows}</tbody>
        </table></div>
      </section>

      <section class="insight-card">
        <div class="section-title">
          <div>
            <h2>Editorial Auto-Pass v1</h2>
            <p class="helper-text">Runs one extra editorial pass only when a rewrite stays below 75. No loops, no publishing, no threshold changes.</p>
          </div>
        </div>
        <div class="autopilot-status-grid">
          <article><span>Below 75</span><strong>${rewriter.auto_pass.drafts_below_75.length}</strong><p>Drafts that still need quality work.</p></article>
          <article><span>Second pass used</span><strong>${rewriter.auto_pass.second_pass_used.length}</strong><p>Drafts marked editorial_second_pass.</p></article>
          <article><span>Ready after pass</span><strong>${rewriter.auto_pass.ready_after_second_pass.length}</strong><p>Second-pass drafts with 75+ and not rejected.</p></article>
          <article><span>Still needs work</span><strong>${rewriter.auto_pass.still_needs_work.length}</strong><p>Score below 75 or safety reject.</p></article>
        </div>
        <div class="table-wrap"><table>
          <thead><tr><th>Draft</th><th>Type</th><th>Score</th><th>Safety</th><th>Status</th></tr></thead>
          <tbody>${autoPassRows(rewriter.auto_pass.still_needs_work, "No drafts below 75 right now.")}</tbody>
        </table></div>
      </section>

      <section class="insight-card">
        <h2>Revision Chains</h2>
        <ol class="insight-list">${chainRows}</ol>
      </section>
    </main>`);
}

function renderEmotionEngineDashboard() {
  const timelines = readEmotionTimelines();
  const stats = buildEmotionEngineStatistics(timelines);
  const recommendations = buildEmotionEngineRecommendations(timelines);
  const timelineRows = timelines.slice(0, 12).map((item) => `<tr>
    <td>${escapeHtml(item.source_type || "")}</td>
    <td>${escapeHtml(shortText(item.source_reference || "", 52))}</td>
    <td>${escapeHtml(item.emotion_0 || "")}</td>
    <td>${escapeHtml(item.emotion_30 || "")}</td>
    <td>${escapeHtml(item.emotion_60 || "")}</td>
    <td>${escapeHtml(item.emotion_80 || "")}</td>
    <td>${escapeHtml(item.emotion_100 || "")}</td>
    <td>${escapeHtml(item.peak_emotion || "")} @ ${Number(item.peak_position || 0)}%</td>
    <td>${Number(item.ending_satisfaction || 0)}</td>
    <td>${Number(item.reader_recovery || 0)}</td>
  </tr>`).join("") || `<tr><td colspan="10">No emotion timelines yet. Generate a story or refresh the engine.</td></tr>`;
  const listRows = (items = []) => items.length
    ? items.map((item) => `<li><strong>${escapeHtml(item.name)}</strong><span>${Number(item.count || item.score || 0)}</span></li>`).join("")
    : "<li><strong>No data yet</strong></li>";
  return layout("Human Emotion Engine", `${renderHeader()}
    <main class="insights-page">
      <section class="insights-hero">
        <p class="kicker">Human Emotion Engine v1</p>
        <h1>Human Emotion Engine</h1>
        <p>Understands emotional progression across stories and guides the generator toward stronger escalation, clearer peaks and satisfying endings. It stores emotional signals only.</p>
      </section>

      <section class="insight-card">
        <div class="section-title">
          <div>
            <h2>Emotion System Status</h2>
            <p class="helper-text">No publishing. No Facebook posting. No full copyrighted source text is stored in emotion timelines.</p>
          </div>
          <div>
            <button class="primary-btn" id="emotionRefreshBtn" type="button">Refresh Emotion Engine</button>
            <p class="helper-text" id="emotionMessage"></p>
          </div>
        </div>
        <div class="autopilot-status-grid">
          <article><span>Timelines</span><strong>${stats.timelines_count}</strong><p>Generated drafts + Story DNA emotional signals.</p></article>
          <article><span>Peak position</span><strong>${stats.average_peak_position}%</strong><p>Average emotional high point.</p></article>
          <article><span>Ending satisfaction</span><strong>${stats.average_ending_satisfaction}%</strong><p>How complete the ending feels.</p></article>
          <article><span>Reader recovery</span><strong>${stats.average_reader_recovery}%</strong><p>Recovery after heavy emotions.</p></article>
          <article><span>Volatility</span><strong>${stats.average_volatility}%</strong><p>How often emotions change.</p></article>
          <article><span>Best ending</span><strong>${escapeHtml(recommendations.best_ending_emotion)}</strong><p>${escapeHtml(recommendations.recommended_story_rhythm)}</p></article>
        </div>
      </section>

      <section class="insight-grid">
        <article class="insight-card">
          <h2>Emotion Curve</h2>
          <p><strong>Best curve:</strong> ${escapeHtml(recommendations.best_emotional_curve.join(" -> "))}</p>
          <p><strong>Ideal peak:</strong> ${escapeHtml(recommendations.ideal_peak_position)}</p>
          <p><strong>Ending emotion:</strong> ${escapeHtml(recommendations.best_ending_emotion)}</p>
          <p><strong>Rhythm:</strong> ${escapeHtml(recommendations.recommended_story_rhythm)}</p>
        </article>
        <article class="insight-card">
          <h2>Next Story Guidance</h2>
          <ul class="insight-list">${recommendations.how_to_make_next_story_more_emotional.map((item) => `<li><strong>${escapeHtml(item)}</strong></li>`).join("")}</ul>
        </article>
      </section>

      <section class="insight-grid">
        <article class="insight-card"><h2>Top Peak Emotions</h2><ol class="insight-list">${listRows(stats.top_peak_emotions)}</ol></article>
        <article class="insight-card"><h2>Top Emotional Transitions</h2><ol class="insight-list">${listRows(stats.top_transitions)}</ol></article>
      </section>

      <section class="insight-card">
        <h2>Emotion Timelines</h2>
        <div class="table-wrap"><table>
          <thead><tr><th>Source</th><th>Reference</th><th>0%</th><th>30%</th><th>60%</th><th>80%</th><th>100%</th><th>Peak</th><th>Ending</th><th>Recovery</th></tr></thead>
          <tbody>${timelineRows}</tbody>
        </table></div>
      </section>
    </main>
    <script>
      const emotionMessage = document.getElementById("emotionMessage");
      document.getElementById("emotionRefreshBtn").addEventListener("click", async () => {
        emotionMessage.textContent = "Refreshing...";
        try {
          const response = await fetch("/api/emotion-engine-v1/refresh", { method: "POST" });
          const result = await response.json();
          emotionMessage.textContent = result.ok ? "Emotion Engine refreshed. Reloading..." : (result.message || "Refresh failed.");
          if (result.ok) window.location.reload();
        } catch (error) {
          emotionMessage.textContent = error.message;
        }
      });
    </script>`);
}

function renderAutopilotV1Dashboard() {
  const status = buildAutopilotV1Status();
  const ideas = readStoryIdeas().slice(0, 6);
  const generatedStories = readGeneratedStories().slice(0, 6);
  const queue = readImageQueue().slice(0, 6);
  const imageV3 = buildImageGeneratorV3DashboardData();
  const scheduledPosts = scheduledQueueItems(20);
  const tomorrowSchedule = scheduleItemsForTomorrow();
  const approvedSchedule = scheduledPosts.filter((item) => item.status === "approved").slice(0, 6);
  const pendingSchedule = scheduledPosts.filter((item) => item.status === "draft").slice(0, 6);
  const packages = latestPublishingPackages(12);
  const readyPackages = readyPublishingPackages().slice(0, 12);
  const rejectedPackages = packages.filter((item) => item.status === "rejected");
  const reviewPackages = packages.filter((item) => item.status === "review");
  const contentSafety = buildContentSafetyDashboardData();
  const readinessGate = buildReadinessGateDashboardData();
  const prepublish = buildPrepublishDashboardData();
  const visualIntelligence = buildVisualIntelligenceDashboardData();
  const visualQuality = buildVisualQualityDashboardData();
  const emotionEngine = buildEmotionEngineRecommendations(readEmotionTimelines());
  const plan = readContentPlan().slice(0, 8);
  const research = readInternetResearchItems().slice(0, 6);
  const researchStories = readResearchStories();
  const trendingStories = researchStories.slice(0, 8);
  const viralCandidates = [...researchStories].sort((a, b) => Number(b.viral_score || 0) - Number(a.viral_score || 0)).slice(0, 8);
  const similarStories = [...researchStories].sort((a, b) => Number(b.similarity_score || 0) - Number(a.similarity_score || 0)).slice(0, 8);
  const storyEmotions = countBy(researchStories, (item) => item.emotion || "unknown").slice(0, 8);
  const storySources = countBy(researchStories, (item) => item.source || "unknown").slice(0, 8);
  const latestResearchRun = autopilotV1BrainState().latest_run || {};
  const card = (title, value, detail) => `<article><span>${escapeHtml(title)}</span><strong>${escapeHtml(String(value))}</strong><p>${escapeHtml(detail)}</p></article>`;
  const rows = (items, empty, mapper) => items.length
    ? items.map(mapper).join("")
    : `<tr><td colspan="4">${escapeHtml(empty)}</td></tr>`;
  return layout("AI Autopilot v1", `${renderHeader()}
    <main class="insights-page">
      <section class="insights-hero">
        <p class="kicker">AI Autopilot v1</p>
        <h1>Editorial autopilot, approval first</h1>
        <p>Central control layer for Page analysis, internet research, competitor signals, original story ideas, image prompts, Telegram commands and a daily content plan. Publishing stays disabled until you approve manually.</p>
      </section>

      <section class="insight-card">
        <div class="section-title">
          <div>
            <h2>System State</h2>
            <p class="helper-text">No tokens are printed. No Facebook publishing exists in this flow.</p>
          </div>
          <button class="primary-btn" data-autopilot-action="/api/autopilot/v1/run" type="button">Run Full v1 Plan</button>
        </div>
        <div class="autopilot-status-grid">
          ${card("Facebook Loading", status.system.facebook_loading, `${readFacebookPosts().length} stored posts`)}
          ${card("Project Brain", status.system.project_brain, readProjectBrain().updated_at || "Needs refresh")}
          ${card("Telegram", status.system.telegram, "Commands: /status /load_posts /analyze /research /ideas /plan /schedule /help")}
          ${card("Content Safety", `${contentSafety.average_safety_score}%`, `${contentSafety.reviews_count} reviews, ${contentSafety.needs_edit_drafts.length} need edit`)}
          ${card("Readiness Gate", `${readinessGate.average_readiness_score}%`, `${readinessGate.ready_count} ready, ${readinessGate.blocked_count} blocked`)}
          ${card("Pre-Publish", prepublish.preview_status.previews_count, `${prepublish.preview_status.ready_without_preview_count} ready packages need preview`)}
          ${card("Visual Intelligence", visualIntelligence.concepts_count, `${visualIntelligence.selected_count} selected, avg CTR ${visualIntelligence.average_ctr_score}`)}
          ${card("Visual Quality", `${visualQuality.average_quality_score}%`, `${visualQuality.approved_concepts.length} approved, ${visualQuality.needs_prompt_edit.length} need edit`)}
          ${card("Image Generator v3", imageV3.generated_images, `${imageV3.needs_review} needs review, ${imageV3.approved_images} approved`)}
          ${card("Emotion Engine", `${emotionEngine.statistics.average_ending_satisfaction}%`, `${emotionEngine.timelines_count} timelines, peak ${emotionEngine.ideal_peak_position}`)}
          ${card("Publishing", status.system.autopublishing, "Approval is required before any publishing step.")}
        </div>
      </section>

      <section class="insight-card">
        <h2>Content Safety AI</h2>
        <div class="autopilot-status-grid">
          ${card("Latest Reviews", contentSafety.reviews_count, "Originality, Facebook, quality and policy checks")}
          ${card("Average Safety", `${contentSafety.average_safety_score}%`, "Higher is safer")}
          ${card("High Risk Drafts", contentSafety.high_risk_drafts.length, "Reject/high-risk recommendations")}
          ${card("Needs Edit", contentSafety.needs_edit_drafts.length, "Blocked from ready")}
          ${card("Safe Packages", contentSafety.safe_packages.length, "Approved and safety-passed")}
        </div>
        <p class="helper-text"><a href="/content-safety">Open Content Safety dashboard</a></p>
      </section>

      <section class="insight-card">
        <h2>Human Emotion Engine</h2>
        <div class="autopilot-status-grid">
          ${card("Timelines", emotionEngine.timelines_count, "Generated drafts + Story DNA emotional signals")}
          ${card("Best Curve", emotionEngine.best_emotional_curve.slice(0, 4).join(" -> "), "Full curve guides the generator")}
          ${card("Peak Position", emotionEngine.ideal_peak_position, emotionEngine.generator_guidance.peak_emotion || "shock")}
          ${card("Best Ending", emotionEngine.best_ending_emotion, "Satisfying recovery after the peak")}
          ${card("Reader Recovery", `${emotionEngine.statistics.average_reader_recovery}%`, emotionEngine.recommended_story_rhythm)}
        </div>
        <p class="helper-text"><a href="/emotion-engine">Open Emotion Engine dashboard</a></p>
      </section>

      <section class="insight-card">
        <h2>Modules</h2>
        <div class="button-row">
          <button class="secondary-btn" data-autopilot-action="/api/autopilot/v1/analyze" type="button">AI Page Analyzer</button>
          <button class="secondary-btn" data-autopilot-action="/api/autopilot/v1/research" type="button">Internet Research</button>
          <button class="secondary-btn" data-autopilot-action="/api/autopilot/v1/competitors" type="button">Competitor Analyzer</button>
          <button class="secondary-btn" data-autopilot-action="/api/autopilot/v1/generate-story" type="button">Generate Story v2</button>
          <button class="secondary-btn" data-autopilot-action="/api/autopilot/v1/ideas" type="button">Generate Ideas</button>
          <button class="secondary-btn" data-autopilot-action="/api/autopilot/v1/image-prompts" type="button">Image Prompts v2</button>
          <button class="secondary-btn" data-autopilot-action="/api/autopilot/v1/image-queue" type="button">Image Queue</button>
          <button class="secondary-btn" data-autopilot-action="/api/visual-intelligence/v1/concepts" type="button">Visual Intelligence</button>
          <button class="secondary-btn" data-autopilot-action="/api/autopilot/v1/plan" type="button">Daily Plan</button>
        </div>
        <p id="autopilotV1Message" class="helper-text">Ready.</p>
        <pre id="autopilotV1Output" class="debug-box"></pre>
      </section>

      <section class="insight-grid">
        <article class="insight-card">
          <h2>Top Themes</h2>
          <ol class="insight-list">${status.top_signals.themes.length ? status.top_signals.themes.map((item) => `<li><strong>${escapeHtml(item.name)}</strong><span>score ${item.avg_score}, posts ${item.posts_count}</span></li>`).join("") : "<li><strong>No loaded post data yet</strong></li>"}</ol>
        </article>
        <article class="insight-card">
          <h2>Top Hooks</h2>
          <ol class="insight-list">${status.top_signals.hooks.length ? status.top_signals.hooks.map((item) => `<li><strong>${escapeHtml(item.name)}</strong><span>${escapeHtml(shortText(item.sample_hook || "", 120))}</span></li>`).join("") : "<li><strong>No hooks yet</strong></li>"}</ol>
        </article>
      </section>

      <section class="insight-card">
        <h2>Generated Stories v2</h2>
        <div class="facebook-table-wrap">
          <table class="facebook-table">
            <thead><tr><th>Title</th><th>Category</th><th>Emotion</th><th>Score</th></tr></thead>
            <tbody>${rows(generatedStories, "No generated stories yet. Click Generate Story v2.", (item) => `<tr><td>${escapeHtml(item.title)}</td><td>${escapeHtml(item.category)}</td><td>${escapeHtml(item.emotion)}</td><td>${Number(item.viral_prediction_score || 0)} / ${escapeHtml(item.status || "needs_approval")}</td></tr>`)}</tbody>
          </table>
        </div>
      </section>

      <section class="insight-card">
        <h2>Story Ideas</h2>
        <div class="facebook-table-wrap">
          <table class="facebook-table">
            <thead><tr><th>Title</th><th>Topic</th><th>Emotion</th><th>Status</th></tr></thead>
            <tbody>${rows(ideas, "No ideas yet. Click Generate Ideas.", (item) => `<tr><td>${escapeHtml(item.title)}</td><td>${escapeHtml(item.topic)}</td><td>${escapeHtml(item.emotion)}</td><td>${escapeHtml(item.status)}</td></tr>`)}</tbody>
          </table>
        </div>
      </section>

      <section class="insight-card">
        <h2>Image Generator Queue</h2>
        <div class="facebook-table-wrap">
          <table class="facebook-table">
            <thead><tr><th>Draft</th><th>Style</th><th>Status</th><th>Prompt</th></tr></thead>
            <tbody>${rows(queue, "No queued image prompts yet.", (item) => `<tr><td>${escapeHtml(item.story_title)}</td><td>${escapeHtml(item.style || "story_idea_prompt")}</td><td>${escapeHtml(item.status)}</td><td>${escapeHtml(shortText(item.prompt, 220))}</td></tr>`)}</tbody>
          </table>
        </div>
      </section>

      <section class="insight-card">
        <h2>Visual Intelligence v1</h2>
        <div class="autopilot-status-grid">
          ${card("Visual Concepts", visualIntelligence.concepts_count, "Five prompt concepts per draft/package")}
          ${card("Selected Concepts", visualIntelligence.selected_count, "Preferred for pre-publish preview")}
          ${card("Average CTR", visualIntelligence.average_ctr_score, "Predicted Facebook thumbnail strength")}
          ${card("Image Generation", "disabled", "No OpenAI Images call in this module")}
        </div>
        <div class="facebook-table-wrap">
          <table class="facebook-table">
            <thead><tr><th>Rank</th><th>Concept</th><th>Scores</th><th>Status</th></tr></thead>
            <tbody>${rows(visualIntelligence.latest_concepts.slice(0, 10), "No visual concepts yet. Run /visual 1 or click Visual Intelligence.", (item) => `<tr><td>${Number(item.rank || 0)}</td><td><strong>${escapeHtml(item.title || item.concept_type)}</strong><br>${escapeHtml(shortText(item.description || item.prompt || "", 170))}</td><td>CTR ${Number(item.ctr_score || 0)} / emotion ${Number(item.emotion_score || 0)} / realism ${Number(item.realism_score || 0)} / risk ${Number(item.risk_score || 0)}</td><td>${escapeHtml(item.status || "draft")}</td></tr>`)}</tbody>
          </table>
        </div>
      </section>

      <section class="insight-card">
        <h2>Visual Quality Checker v1</h2>
        <div class="autopilot-status-grid">
          ${card("Latest Reviews", visualQuality.reviews_count, "Checks selected concepts before image generation")}
          ${card("Average Quality", `${visualQuality.average_quality_score}%`, "Thumbnail, emotion, realism, artifact and policy risk")}
          ${card("Approved", visualQuality.approved_concepts.length, "Allowed for future generation after human review")}
          ${card("Needs Prompt Edit", visualQuality.needs_prompt_edit.length, "Prompt should be simplified before generation")}
          ${card("Rejected", visualQuality.rejected_concepts.length, "Visual concept should be replaced")}
        </div>
        <div class="facebook-table-wrap">
          <table class="facebook-table">
            <thead><tr><th>Score</th><th>Risk</th><th>Recommendation</th><th>Top Issue</th></tr></thead>
            <tbody>${rows(visualQuality.latest_reviews.slice(0, 8), "No visual quality reviews yet. Run /check_visual 1 or /проверить_визуал 1.", (item) => `<tr><td>${Number(item.visual_quality_score || 0)}</td><td>${escapeHtml(item.artifact_risk || "medium")}</td><td>${escapeHtml(item.recommendation || "")}</td><td>${escapeHtml(item.issues_json?.[0]?.message || "No major issues")}</td></tr>`)}</tbody>
          </table>
        </div>
      </section>

      <section class="insight-card">
        <h2>Image Generator v3</h2>
        <div class="autopilot-status-grid">
          ${card("Generated Images", imageV3.generated_images, imageV3.config.configured ? `Provider: ${imageV3.config.provider}` : "OPENAI_API_KEY missing")}
          ${card("Failed Generations", imageV3.failed_generations, "Provider/API failures")}
          ${card("Needs Review", imageV3.needs_review, "Generated but not approved")}
          ${card("Approved Images", imageV3.approved_images, "Approved by human review")}
        </div>
        <div class="facebook-table-wrap">
          <table class="facebook-table">
            <thead><tr><th>Status</th><th>Provider</th><th>Quality</th><th>Image</th></tr></thead>
            <tbody>${rows(imageV3.latest_images.slice(0, 8), "No real images generated yet.", (item) => `<tr><td>${escapeHtml(item.status || "")}</td><td>${escapeHtml(item.provider || "")}</td><td>${Number(item.quality_score || 0)}</td><td>${String(item.image_url || "").startsWith("http") ? `<a href="${escapeHtml(item.image_url)}" target="_blank" rel="noreferrer">open</a>` : "stored in PostgreSQL"}</td></tr>`)}</tbody>
          </table>
        </div>
      </section>

      <section class="insight-card">
        <h2>Scheduler v2</h2>
        <div class="button-row">
          <button class="secondary-btn" data-autopilot-action="/api/autopilot/v1/scheduler-v2" type="button">Build Tomorrow Plan</button>
        </div>
        <div class="autopilot-status-grid">
          ${card("Tomorrow Plan", tomorrowSchedule.length, "Logical chain for the next day")}
          ${card("Approved Schedule", approvedSchedule.length, "Approved does not publish automatically")}
          ${card("Pending Schedule", pendingSchedule.length, "Waiting for review")}
        </div>
        <div class="facebook-table-wrap">
          <table class="facebook-table">
            <thead><tr><th>Time</th><th>Draft</th><th>Theme</th><th>Status</th></tr></thead>
            <tbody>${rows(scheduledPosts.slice(0, 8), "No scheduled drafts yet.", (item) => `<tr><td>${escapeHtml(new Date(item.scheduled_time).toLocaleString("ru-RU"))}</td><td>${escapeHtml(item.title || item.draft_id)}</td><td>${escapeHtml(item.rhythm_step || item.theme || "")}</td><td>${escapeHtml(item.status || "draft")}</td></tr>`)}</tbody>
          </table>
        </div>
      </section>

      <section class="insight-card">
        <h2>Approval Pipeline v2</h2>
        <div class="autopilot-status-grid">
          ${card("Latest Packages", packages.length, "Story + image prompt + schedule")}
          ${card("Ready To Publish", readyPackages.length, "Approved, but publishing is still manual")}
          ${card("In Review", reviewPackages.length, "Waiting for approval")}
          ${card("Rejected", rejectedPackages.length, "Rejected packages")}
        </div>
        <div class="facebook-table-wrap">
          <table class="facebook-table">
            <thead><tr><th>Status</th><th>Draft</th><th>Image</th><th>Schedule</th></tr></thead>
            <tbody>${rows(packages.slice(0, 8), "No publishing packages yet.", (item) => {
              const detail = publishingPackageDetails(item);
              return `<tr><td>${escapeHtml(item.status || "review")}</td><td>${escapeHtml(detail?.draft?.title || item.draft_id)}</td><td>${item.image_prompt_id ? "attached" : "missing"}</td><td>${detail?.schedule?.scheduled_time ? escapeHtml(new Date(detail.schedule.scheduled_time).toLocaleString("ru-RU")) : "missing"}</td></tr>`;
            })}</tbody>
          </table>
        </div>
      </section>

      <section class="insight-card">
        <h2>Final Readiness Gate v1</h2>
        <div class="autopilot-status-grid">
          ${card("Ready Packages", readinessGate.ready_count, "Passed all gates; publishing still disabled")}
          ${card("Blocked Packages", readinessGate.blocked_count, "Hard blockers")}
          ${card("Needs Work", readinessGate.needs_work_count, "Editorial or safety work remains")}
          ${card("Average Readiness", `${readinessGate.average_readiness_score}%`, "Computed from package, safety, editorial, image and schedule")}
        </div>
        <div class="facebook-table-wrap">
          <table class="facebook-table">
            <thead><tr><th>Package</th><th>Status</th><th>Score</th><th>Top Blocker</th></tr></thead>
            <tbody>${rows([...readinessGate.ready_packages, ...readinessGate.blocked_packages].slice(0, 8), "No packages checked yet.", (item) => `<tr><td>${escapeHtml(item.title || item.package_id)}</td><td>${escapeHtml(item.status)}</td><td>${Number(item.readiness_score || 0)}</td><td>${escapeHtml(item.blockers_json?.[0]?.message || "No blockers")}</td></tr>`)}</tbody>
          </table>
        </div>
      </section>

      <section class="insight-card">
        <h2>Pre-Publish Simulator v1</h2>
        <div class="autopilot-status-grid">
          ${card("Latest Previews", prepublish.preview_status.previews_count, "Exact post preview before any Facebook publishing exists")}
          ${card("Ready Without Preview", prepublish.preview_status.ready_without_preview_count, "Ready packages still need simulation")}
          ${card("Publishing", "disabled", "No Facebook write permissions or autopublishing")}
        </div>
        <div class="facebook-table-wrap">
          <table class="facebook-table">
            <thead><tr><th>Package</th><th>Scheduled</th><th>Scores</th><th>Visual</th></tr></thead>
            <tbody>${rows(prepublish.latest_previews.slice(0, 8), "No pre-publish previews yet.", (item) => `<tr><td>${escapeHtml(item.package_id)}</td><td>${item.scheduled_time ? escapeHtml(new Date(item.scheduled_time).toLocaleString("ru-RU")) : "missing"}</td><td>safety ${Number(item.safety_score || 0)} / editorial ${Number(item.editorial_score || 0)} / ready ${Number(item.readiness_score || 0)} / visual ${Number(item.visual_quality_score || 0)}</td><td>${item.visual_concept_id ? `visual concept selected<br>${escapeHtml(item.visual_quality_recommendation || "quality not checked")}<br>${escapeHtml(shortText(item.preferred_image_prompt || "", 100))}` : escapeHtml(shortText(item.expected_reaction || "", 150))}</td></tr>`)}</tbody>
          </table>
        </div>
      </section>

      <section class="insight-card">
        <h2>Daily Content Plan</h2>
        <div class="facebook-table-wrap">
          <table class="facebook-table">
            <thead><tr><th>Time</th><th>Title</th><th>Status</th><th>Publishing</th></tr></thead>
            <tbody>${rows(plan, "No plan yet. Click Daily Plan.", (item) => `<tr><td>${escapeHtml(item.local_time_hint || item.scheduled_for)}</td><td>${escapeHtml(item.title)}</td><td>${escapeHtml(item.status)}</td><td>${item.publish_allowed ? "allowed" : "blocked until approval"}</td></tr>`)}</tbody>
          </table>
        </div>
      </section>

      <section class="insight-card">
        <h2>Internet Research AI</h2>
        <div class="autopilot-status-grid">
          ${card("Research Stories", researchStories.length, "Saved summaries with source links only")}
          ${card("Search Mode", latestResearchRun.source_status || "not run", "live_search only when a search API key is configured")}
          ${card("Provider", latestResearchRun.provider_used || "none", (latestResearchRun.configured_providers || []).length ? `Configured: ${(latestResearchRun.configured_providers || []).join(", ")}` : "Add Tavily, Brave, SerpAPI or Bing key")}
          ${card("Last Results", latestResearchRun.results_count || 0, `Saved new ${latestResearchRun.saved_new || 0}, skipped duplicates ${latestResearchRun.skipped_duplicates || 0}`)}
          ${card("Top Emotion", storyEmotions[0]?.name || "not enough data", `${storyEmotions[0]?.count || 0} stories`)}
          ${card("Top Source", storySources[0]?.name || "not enough data", `${storySources[0]?.count || 0} stories`)}
        </div>
      </section>

      <section class="insight-card">
        <h2>Trending Stories</h2>
        <div class="facebook-table-wrap">
          <table class="facebook-table">
            <thead><tr><th>Title</th><th>Source</th><th>Emotion</th><th>Scores</th></tr></thead>
            <tbody>${rows(trendingStories, "Run Internet Research first.", (item) => `<tr><td><a href="${escapeHtml(item.url || item.source_url)}" target="_blank" rel="noreferrer">${escapeHtml(item.title)}</a></td><td>${escapeHtml(item.source)}</td><td>${escapeHtml(item.emotion)}</td><td>viral ${Number(item.viral_score || 0)} / similar ${Number(item.similarity_score || 0)} / ${escapeHtml(item.source_status || "unknown")}</td></tr>`)}</tbody>
          </table>
        </div>
      </section>

      <section class="insight-grid">
        <article class="insight-card">
          <h2>Viral Candidates</h2>
          <ol class="insight-list">${viralCandidates.length ? viralCandidates.map((item) => `<li><strong>${escapeHtml(item.title)}</strong><span>${escapeHtml(item.source)} · viral ${Number(item.viral_score || 0)} · ${escapeHtml(item.emotion || "")}</span></li>`).join("") : "<li><strong>No research yet</strong></li>"}</ol>
        </article>
        <article class="insight-card">
          <h2>Similar To Our Audience</h2>
          <ol class="insight-list">${similarStories.length ? similarStories.map((item) => `<li><strong>${escapeHtml(item.title)}</strong><span>${escapeHtml(item.source)} · similarity ${Number(item.similarity_score || 0)} · ${escapeHtml(item.story_structure || "")}</span></li>`).join("") : "<li><strong>No research yet</strong></li>"}</ol>
        </article>
      </section>

      <section class="insight-grid">
        <article class="insight-card">
          <h2>Story Emotions</h2>
          <ol class="insight-list">${storyEmotions.length ? storyEmotions.map((item) => `<li><strong>${escapeHtml(item.name)}</strong><span>${item.count} stories</span></li>`).join("") : "<li><strong>No emotions yet</strong></li>"}</ol>
        </article>
        <article class="insight-card">
          <h2>Sources</h2>
          <ol class="insight-list">${storySources.length ? storySources.map((item) => `<li><strong>${escapeHtml(item.name)}</strong><span>${item.count} stories</span></li>`).join("") : "<li><strong>No sources yet</strong></li>"}</ol>
        </article>
      </section>

      <section class="insight-card">
        <h2>Research Sources</h2>
        <div class="facebook-table-wrap">
          <table class="facebook-table">
            <thead><tr><th>Source</th><th>Title</th><th>Angle</th><th>Status</th></tr></thead>
            <tbody>${rows(research, "No research saved yet.", (item) => `<tr><td>${escapeHtml(item.source)}</td><td><a href="${escapeHtml(item.source_url)}" target="_blank" rel="noreferrer">${escapeHtml(item.title)}</a></td><td>${escapeHtml(item.emotional_angle)}</td><td>${escapeHtml(item.status)}</td></tr>`)}</tbody>
          </table>
        </div>
      </section>
    </main>
    <script>
      const message = document.getElementById("autopilotV1Message");
      const output = document.getElementById("autopilotV1Output");
      document.querySelectorAll("[data-autopilot-action]").forEach((button) => {
        button.addEventListener("click", async () => {
          button.disabled = true;
          message.textContent = "Working...";
          output.textContent = "";
          try {
            const response = await fetch(button.dataset.autopilotAction, { method: "POST" });
            const result = await response.json();
            message.textContent = result.message || result.module || "Done.";
            output.textContent = JSON.stringify(result, null, 2);
          } catch (error) {
            message.textContent = error.message;
          } finally {
            button.disabled = false;
          }
        });
      });
    </script>`);
}

function renderAutopilotDashboard() {
  const brain = readProjectBrain();
  const safeBrain = brain.updated_at ? brain : rebuildProjectBrain();
  const realData = buildRealDataLayer();
  const list = (items, label, mapper) => items?.length
    ? `<ol class="insight-list">${items.slice(0, 6).map((item) => `<li><strong>${escapeHtml(mapper(item))}</strong></li>`).join("")}</ol>`
    : `<p class="empty-table">${escapeHtml(label)}</p>`;
  return layout("AI Autopilot Dashboard", `${renderHeader()}
    <main class="insights-page">
      <section class="insights-hero">
        <p class="kicker">Project Brain + AI Autopilot</p>
        <h1>AI Autopilot Dashboard</h1>
        <p>Цифровой главный редактор: анализирует результаты, обновляет память и координирует всех ИИ-помощников.</p>
      </section>

      <section class="insight-card">
        <div class="section-title">
          <div>
            <h2>Состояние системы</h2>
            <p class="helper-text">Последнее обновление Project Brain: ${escapeHtml(safeBrain.updated_at || "ещё не сохранялся")}</p>
          </div>
          <button id="refreshBrainBtn" class="primary-btn" type="button">Обновить Project Brain</button>
        </div>
        <div class="autopilot-status-grid">${autopilotStatus().map(([name, status]) => `<article><span>${escapeHtml(name)}</span><strong>${status}</strong></article>`).join("")}</div>
      </section>

      <section class="insight-card">
        <h2>Real Data Status</h2>
        <p><strong>${escapeHtml(realData.notice)}</strong></p>
        <div class="autopilot-status-grid">
          ${Object.values(realData.sources).map((source) => `<article><span>${escapeHtml(source.label)}</span><strong>${escapeHtml(source.status)}</strong><p>${escapeHtml(source.message)}</p></article>`).join("")}
        </div>
        ${realData.warnings.length ? `<ul class="recommendation-list">${realData.warnings.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>` : ""}
      </section>

      <section class="insight-grid">
        <article class="insight-card"><h2>Лучшие темы</h2>${list(safeBrain.best_topics, "Пока нет тем.", (item) => item.topic)}</article>
        <article class="insight-card"><h2>Лучшие изображения</h2>${list(safeBrain.best_images, "Пока нет изображений.", (item) => item.image_type)}</article>
        <article class="insight-card"><h2>Лучшее время</h2>${list(safeBrain.best_times, "Пока нет времени.", (item) => `${item.weekday}: ${item.time}`)}</article>
        <article class="insight-card"><h2>Лучшие длины</h2>${list(safeBrain.best_lengths, "Пока нет реальных длин.", (item) => `${item.length} · ${item.evidence}`)}</article>
        <article class="insight-card"><h2>Форматы историй</h2>${list(safeBrain.best_story_formats, "Пока нет форматов.", (item) => `${item.name} · ${item.evidence}`)}</article>
        <article class="insight-card"><h2>Рекомендации</h2><ul class="recommendation-list">${(safeBrain.recommendations || []).map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul></article>
      </section>

      <section class="insight-card">
        <h2>История работы</h2>
        <div class="facebook-table-wrap">
          <table class="facebook-table">
            <thead><tr><th>#</th><th>Тема</th><th>Клики</th><th>CTR</th><th>Выводы</th></tr></thead>
            <tbody>${safeBrain.work_history?.length ? safeBrain.work_history.slice(0, 10).map((item) => `<tr><td>${item.story_number}</td><td>${escapeHtml(item.topic)}</td><td>${item.clicks}</td><td>${escapeHtml(item.ctr)}</td><td>${escapeHtml(item.conclusions)}</td></tr>`).join("") : `<tr><td colspan="5">История работы пока пуста.</td></tr>`}</tbody>
          </table>
        </div>
      </section>
    </main>
    <script>
      document.getElementById("refreshBrainBtn").addEventListener("click", async () => {
        const button = document.getElementById("refreshBrainBtn");
        button.disabled = true;
        button.textContent = "Обновляю...";
        await fetch("/api/autopilot/refresh-brain", { method: "POST" });
        location.reload();
      });
    </script>`);
}

function telegramConfigStatus() {
  const configured = Boolean(process.env.BOT_TOKEN && process.env.CHAT_ID);
  return {
    ok: configured,
    configured,
    has_bot_token: Boolean(process.env.BOT_TOKEN),
    has_chat_id: Boolean(process.env.CHAT_ID),
    has_webhook_secret: Boolean(process.env.TELEGRAM_WEBHOOK_SECRET),
    webhook_url: TELEGRAM_WEBHOOK_URL
  };
}

let telegramDryRunMessageId = 900000;

async function telegramApi(method, payload = {}, multipart = false) {
  if (!process.env.BOT_TOKEN) return null;
  if (process.env.TELEGRAM_DRY_RUN === "true") {
    telegramDryRunMessageId += 1;
    if (method === "getMe") {
      return { ok: true, result: { id: 1, username: "dry_run_bot", first_name: "ИИ-редакция историй" } };
    }
    if (method === "getWebhookInfo") {
      return { ok: true, result: { url: TELEGRAM_WEBHOOK_URL, pending_update_count: 0, allowed_updates: ["message", "callback_query"] } };
    }
    if (method === "getUpdates") {
      return { ok: true, result: [] };
    }
    return { ok: true, result: { message_id: telegramDryRunMessageId, dry_run: true, method } };
  }
  const response = await fetch(`https://api.telegram.org/bot${process.env.BOT_TOKEN}/${method}`, {
    method: "POST",
    headers: multipart ? undefined : { "content-type": "application/json" },
    body: multipart ? payload : JSON.stringify(payload)
  });
  return response.json();
}

function safeTelegramApiResult(result) {
  if (!result) return { ok: false, error_code: "bot_token_missing", description: "BOT_TOKEN is missing." };
  return {
    ok: Boolean(result.ok),
    error_code: result.error_code || null,
    description: result.description || "",
    result: result.result || null
  };
}

async function telegramBotInfo() {
  const result = safeTelegramApiResult(await telegramApi("getMe"));
  return {
    ok: result.ok,
    username: result.result?.username || "",
    first_name: result.result?.first_name || "",
    id_present: Boolean(result.result?.id),
    error_code: result.error_code,
    description: result.description
  };
}

async function telegramWebhookInfo() {
  const config = telegramConfigStatus();
  const bot = await telegramBotInfo();
  const info = safeTelegramApiResult(await telegramApi("getWebhookInfo"));
  return {
    ok: config.configured && bot.ok && info.ok,
    configured: config.configured,
    has_bot_token: config.has_bot_token,
    has_chat_id: config.has_chat_id,
    target_webhook_url: TELEGRAM_WEBHOOK_URL,
    bot_username: bot.username,
    bot: {
      ok: bot.ok,
      username: bot.username,
      first_name: bot.first_name,
      id_present: bot.id_present,
      error_code: bot.error_code,
      description: bot.description
    },
    webhook: {
      ok: info.ok,
      url: info.result?.url || "",
      pending_update_count: Number(info.result?.pending_update_count || 0),
      last_error_message: info.result?.last_error_message || "",
      last_error_date: info.result?.last_error_date || null,
      max_connections: info.result?.max_connections || null,
      allowed_updates: info.result?.allowed_updates || []
    },
    error_code: info.error_code,
    description: info.description
  };
}

async function setTelegramWebhook() {
  if (!telegramConfigStatus().configured) {
    return {
      ok: false,
      configured: false,
      code: "telegram_env_missing",
      message: "BOT_TOKEN or CHAT_ID is missing in environment variables.",
      webhook_url: TELEGRAM_WEBHOOK_URL
    };
  }
  const commands = await registerTelegramCommands();
  const profile = await configureTelegramProfile();
  const webhookPayload = {
    url: TELEGRAM_WEBHOOK_URL,
    allowed_updates: ["message", "callback_query"],
    drop_pending_updates: false
  };
  if (process.env.TELEGRAM_WEBHOOK_SECRET) {
    webhookPayload.secret_token = process.env.TELEGRAM_WEBHOOK_SECRET;
  }
  const result = safeTelegramApiResult(await telegramApi("setWebhook", webhookPayload));
  const info = await telegramWebhookInfo();
  return {
    ok: result.ok,
    configured: true,
    webhook_url: TELEGRAM_WEBHOOK_URL,
    message: result.description || (result.ok ? "Webhook Telegram установлен." : "Webhook Telegram не установлен."),
    set_webhook: {
      ok: result.ok,
      error_code: result.error_code,
      description: result.description
    },
    set_commands: safeTelegramApiResult(commands),
    set_profile: profile,
    webhook_info: info
  };
}

function mainTelegramKeyboard() {
  return {
    keyboard: [
      [{ text: "🧠 Статус" }, { text: "🔍 Поиск идей" }],
      [{ text: "✍️ Создать истории" }, { text: "📚 Черновики" }],
      [{ text: "🎨 Картинки" }, { text: "📅 План" }],
      [{ text: "📦 Пакеты" }, { text: "✅ Готово к публикации" }],
      [{ text: "❓ Помощь" }]
    ],
    resize_keyboard: true,
    is_persistent: true
  };
}

function telegramSafetyFooter() {
  return "Безопасность: автоматическая публикация отключена. Любое одобрение меняет только редакционный статус.";
}

function storyTelegramStatus(story) {
  const labels = {
    draft: "Черновик",
    review: "Ждёт проверки",
    approved: "Одобрено",
    scheduled: "Запланировано",
    published: "Опубликовано",
    rejected: "Отклонено"
  };
  return labels[normalizeStoryStatus(story.status)] || "Черновик";
}

function shortText(text = "", limit = 900) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  return clean.length > limit ? `${clean.slice(0, limit - 3)}...` : clean;
}

function telegramRuLabel(value = "") {
  const key = String(value || "").trim().toLowerCase();
  const labels = {
    draft: "черновик",
    review: "на редакторской проверке",
    approved: "одобрено",
    scheduled: "запланировано",
    published: "опубликовано",
    rejected: "отклонено",
    pending: "ожидает проверки",
    needs_approval: "требуется проверка",
    needs_more_work: "нужна доработка",
    safe: "безопасно",
    needs_edit: "требуются правки",
    ready: "готово",
    not_ready: "не готово",
    blocked: "заблокировано",
    needs_work: "требуется доработка",
    generated: "изображение создано",
    failed: "ошибка",
    needs_review: "требуется проверка",
    selected: "выбрано",
    low: "низкий",
    medium: "средний",
    high: "высокий",
    approved_for_generation: "промпт допущен к генерации",
    needs_prompt_edit: "промпт требует правок",
    reject_visual_concept: "визуальная концепция отклонена",
    engagement_proxy: "предварительная оценка по доступным данным",
    structure_only: "структурная оценка без метрик",
    insufficient_data: "недостаточно данных",
    curiosity: "любопытство",
    comfort: "спокойствие",
    tension: "напряжение",
    anger: "злость",
    betrayal: "предательство",
    shock: "потрясение",
    sadness: "грусть",
    hopelessness: "безнадёжность",
    hope: "надежда",
    love: "любовь",
    justice: "справедливость",
    relief: "облегчение",
    surprise: "удивление",
    "family warmth": "семейное тепло",
    family: "семья",
    inheritance: "наследство",
    loneliness: "одиночество",
    revenge: "месть",
    kindness: "доброта",
    poverty: "бедность",
    wealth: "богатство",
    war: "война",
    mixed: "смешанный",
    short: "короткая",
    long: "длинная",
    "family conflict": "семейный конфликт",
    "family moral conflict": "семейный нравственный конфликт",
    "question hook": "начало с интригующего вопроса",
    "family conflict hook": "начало с семейного конфликта",
    "emotional scene hook": "начало с эмоциональной сцены",
    "hidden truth hook": "начало с раскрытия тайны",
    "inheritance or money hook": "начало с наследства или денег",
    "direct emotional confession": "прямое эмоциональное признание",
    "object-trigger opening": "начало с важного предмета",
    "family argument opening": "начало с семейного спора",
    "question opening": "начало с вопроса",
    "memory opening": "начало с воспоминания",
    "emotional situation opening": "начало с эмоциональной ситуации",
    "short punchy rhythm": "короткий энергичный ритм",
    "mixed human rhythm": "живой смешанный ритм",
    "steady readable rhythm": "ровный читаемый ритм",
    "long dense rhythm": "длинный плотный ритм",
    "short mobile paragraphs": "короткие абзацы для телефона",
    "balanced story paragraphs": "сбалансированные абзацы",
    "dense paragraphs": "слишком плотные абзацы",
    "single-block or underdeveloped rhythm": "один сплошной блок или недостаточно развитый ритм",
    "add 2-4 short dialogue lines": "добавить 2-4 короткие реплики",
    "keep natural short dialogue": "сохранить короткий естественный диалог",
    "hidden object + family silence in the first 2 lines": "скрытый предмет и семейное молчание в первых двух строках",
    "family conflict + emotional question": "семейный конфликт и эмоциональный вопрос",
    "open with a specific object, room, smell, sound or gesture": "начать с конкретного предмета, комнаты, запаха, звука или жеста",
    "put the conflict in the first 3 lines": "показать конфликт в первых трёх строках",
    "add small imperfect details: cold tea, old slippers, unpaid receipt, shaking hands": "добавить несовершенные бытовые детали: остывший чай, старые тапочки, неоплаченный счёт, дрожащие руки",
    "use short dialogue where people avoid saying the whole truth": "использовать короткий диалог, в котором герои избегают всей правды",
    "let the moral appear through action, not a final lecture": "показать смысл через поступок, а не через нравоучение в финале",
    "It was destiny": "Это была судьба",
    "everything changed forever": "всё изменилось навсегда",
    "from that moment on": "с этого момента",
    "lesson learned": "урок усвоен",
    "her heart was full of emotions": "её сердце переполняли эмоции",
    "generic long explanations before the conflict": "длинные общие объяснения до начала конфликта",
    "moral emotional ending": "эмоциональный финал без прямого нравоучения",
    "same peak emotion three drafts in a row": "одна и та же пиковая эмоция в трёх черновиках подряд",
    "flat tension without recovery": "ровное напряжение без эмоционального восстановления",
    cinematic_realism: "кинематографичный реализм",
    emotional_close_up: "эмоциональный крупный план",
    family_conflict_scene: "сцена семейного конфликта",
    mysterious_object_reveal: "раскрытие тайны через предмет",
    facebook_cover_style: "обложка для Facebook",
    original: "оригинал",
    editorial_rewrite: "редакционная версия",
    editorial_second_pass: "вторая редакционная версия"
  };
  return labels[key] || String(value || "");
}

function telegramRussianizeVisibleText(text = "") {
  let result = String(text || "");
  const replacements = [
    ["AI Story Traffic Platform", "ИИ-редакция историй"],
    ["AI Page Analyzer", "Анализ Facebook-страницы"],
    ["Posts analyzed", "Проанализировано публикаций"],
    ["Best themes", "Лучшие темы"],
    ["Best hooks", "Лучшие варианты начала истории"],
    ["Project Brain updated", "Мозг проекта обновлён"],
    ["Project Brain", "Мозг проекта"],
    ["Visual Intelligence", "Визуальный редактор"],
    ["Visual Quality Checker", "Проверка визуальной концепции"],
    ["Image Generator", "Редактор изображений"],
    ["Content Safety AI", "Проверка безопасности"],
    ["AI Editorial Board", "Редакционная коллегия"],
    ["Editorial Rewriter", "Редактор текста"],
    ["Editorial Auto-Pass", "Дополнительная редакционная проверка"],
    ["Human Emotion Engine", "Анализ эмоциональной кривой"],
    ["Style Brain", "Анализ стиля"],
    ["Final Readiness Gate", "Финальная проверка готовности"],
    ["Pre-Publish Simulator", "Предпросмотр перед публикацией"],
    ["Pre-Publish Preview", "Предпросмотр перед публикацией"],
    ["Website Preview", "Предпросмотр на сайте"],
    ["Editorial Score", "Редакционная оценка"],
    ["Editorial:", "Редакционная оценка:"],
    ["Safety Score", "Оценка безопасности"],
    ["Originality Score", "Оценка оригинальности"],
    ["Safety:", "Безопасность:"],
    ["Style realism", "Естественность стиля"],
    ["Emotion peak", "Эмоциональный пик"],
    ["Visual Quality Score", "Оценка визуальной концепции"],
    ["Visual Quality", "Качество визуальной концепции"],
    ["Readiness", "Готовность"],
    ["Reader Retention", "Прогноз удержания читателя"],
    ["Comment Prediction", "Прогноз комментариев"],
    ["Share Prediction", "Прогноз репостов"],
    ["Publication Readiness", "Готовность материала"],
    ["Facebook Risk", "Риск для Facebook"],
    ["Quality Risk", "Риск качества"],
    ["Policy Risk", "Риск нарушения правил"],
    ["Artifact Risk", "Риск артефактов"],
    ["Thumbnail Strength", "Сила миниатюры"],
    ["Emotion Clarity", "Ясность эмоции"],
    ["Recommendation", "Рекомендация"],
    ["Recommendations", "Рекомендации"],
    ["Issues", "Замечания"],
    ["Suggestions", "Предложения"],
    ["What is good", "Что удалось"],
    ["What is weak", "Что нужно улучшить"],
    ["Improvement Plan", "План улучшения"],
    ["Latest Reviews", "Последние проверки"],
    ["Scores", "Оценки"],
    ["Generated Images", "Созданные изображения"],
    ["Story Generator", "Генератор историй"],
    ["Internet Research AI", "Исследователь идей"],
    ["Audience Analyst", "Анализ аудитории"],
    ["Competitor Analyst", "Анализ конкурентов"],
    ["AI Autopilot", "Редакционный автопилот"],
    ["Data Layer", "Слой данных"],
    ["Daily Content Plan", "Ежедневный план материалов"],
    ["Scheduler", "Планировщик"],
    ["Stats", "Статистика"],
    ["Stories:", "Истории:"],
    ["Drafts:", "Черновики:"],
    ["Review:", "На проверке:"],
    ["Approved:", "Одобрено:"],
    ["Scheduled:", "Запланировано:"],
    ["Published:", "Опубликовано:"],
    ["Rejected:", "Отклонено:"],
    ["Views:", "Просмотры:"],
    ["Clicks:", "Переходы:"],
    ["Loaded:", "Загружено:"],
    ["Saved new:", "Сохранено новых:"],
    ["Skipped duplicates:", "Пропущено повторов:"],
    ["Stored total:", "Всего сохранено:"],
    ["Generated:", "Создано:"],
    ["Created:", "Создано:"],
    ["Analyzed:", "Проанализировано:"],
    ["Timelines:", "Эмоциональных шкал:"],
    ["Profiles:", "Профилей:"],
    ["status:", "статус:"],
    ["Status:", "Статус:"],
    ["provider:", "провайдер:"],
    ["quality_score:", "оценка качества:"],
    ["quality:", "качество:"],
    ["image_prompt_id:", "ID промпта:"],
    ["generated_image_id:", "ID изображения:"],
    ["image:", "изображение:"],
    ["rank:", "место:"],
    ["score:", "оценка:"],
    ["risk:", "риск:"],
    ["recommendation:", "рекомендация:"],
    ["concept:", "концепция:"],
    ["draft:", "черновик:"],
    ["package:", "пакет:"],
    ["title:", "заголовок:"],
    ["type:", "тип:"],
    ["revision:", "версия:"],
    ["length:", "длина:"],
    ["safety:", "безопасность:"],
    ["readiness:", "готовность:"],
    ["scheduled:", "время:"],
    ["Similarity:", "Сходство:"],
    ["Hook:", "Начало:"],
    ["Opening:", "Вступление:"],
    ["Emotion:", "Эмоции:"],
    ["Dialogue:", "Диалоги:"],
    ["Rhythm:", "Ритм:"],
    ["Twist:", "Поворот:"],
    ["Ending:", "Финал:"],
    ["Originality:", "Оригинальность:"],
    ["Human realism:", "Человечность:"],
    ["Facebook readability:", "Читаемость для Facebook:"],
    ["Before:", "До:"],
    ["After:", "После:"],
    ["Expected:", "Ожидание:"],
    ["Revision:", "Версия:"],
    ["Final score:", "Итоговая оценка:"],
    ["Second pass used:", "Использована вторая проверка:"],
    ["Already ready:", "Уже готово:"],
    ["Best score:", "Лучшая оценка:"],
    ["Best safety:", "Лучшая оценка безопасности:"],
    ["not needed", "не требуется"],
    ["needs edit", "требуются правки"],
    ["Done.", "Готово."],
    ["No Facebook posting.", "Публикация в Facebook не выполнялась."],
    ["No publishing.", "Публикация не выполнялась."],
    ["No autopublishing.", "Автоматическая публикация отключена."],
    ["Nothing was published.", "Ничего не опубликовано."],
    ["Publishing is disabled.", "Публикация отключена."],
    ["No real image generation.", "Реальное изображение не создавалось."],
    ["No image generation.", "Изображение не создавалось."],
    ["No OpenAI Images call.", "Запрос к OpenAI Images не выполнялся."],
    ["Draft not found.", "Черновик не найден."],
    ["Package is not ready.", "Пакет не готов."],
    ["Visual concept not found.", "Визуальная концепция не найдена."],
    ["Generated image not found.", "Созданное изображение не найдено."],
    ["Untitled draft", "Черновик без заголовка"],
    ["Prompt", "Промпт"],
    ["Preview", "Предпросмотр"],
    ["Blockers", "Причины блокировки"],
    ["Next actions", "Следующие действия"],
    ["None. Package is ready for manual publishing workflow.", "Нет. Пакет прошёл проверку для дальнейшей ручной работы."],
    ["Manual review only. No Facebook publishing is enabled.", "Требуется ручная проверка. Публикация в Facebook отключена."]
  ];
  for (const [from, to] of replacements) result = result.split(from).join(to);
  const statusValues = [
    "approved_for_generation", "reject_visual_concept", "needs_prompt_edit", "editorial_second_pass",
    "editorial_rewrite", "needs_more_work", "needs_approval", "engagement_proxy", "insufficient_data",
    "structure_only", "not_ready", "needs_edit", "needs_work", "needs_review", "approved", "rejected",
    "scheduled", "published", "generated", "selected", "blocked", "pending", "failed", "ready", "draft",
    "low", "medium", "high"
  ];
  for (const value of statusValues) {
    result = result.replace(new RegExp(`\\b${value}\\b`, "gi"), telegramRuLabel(value));
  }
  return result;
}

async function sendTelegramMessage(chatId, text, replyMarkup) {
  return telegramApi("sendMessage", {
    chat_id: chatId,
    text: telegramRussianizeVisibleText(text),
    parse_mode: "HTML",
    disable_web_page_preview: true,
    reply_markup: replyMarkup
  });
}

function splitTelegramTextSafely(text = "", limit = 3000) {
  const paragraphs = String(text || "").replace(/\r\n?/g, "\n").split(/\n{2,}/);
  const chunks = [];
  let current = "";
  const pushCurrent = () => {
    if (current) chunks.push(current);
    current = "";
  };
  for (const paragraph of paragraphs) {
    if (!paragraph) continue;
    const candidate = current ? `${current}\n\n${paragraph}` : paragraph;
    if (candidate.length <= limit) {
      current = candidate;
      continue;
    }
    pushCurrent();
    if (paragraph.length <= limit) {
      current = paragraph;
      continue;
    }
    const words = paragraph.split(/\s+/).filter(Boolean);
    let wordChunk = "";
    for (const word of words) {
      const next = wordChunk ? `${wordChunk} ${word}` : word;
      if (next.length <= limit) {
        wordChunk = next;
      } else {
        if (wordChunk) chunks.push(wordChunk);
        wordChunk = word;
      }
    }
    if (wordChunk) current = wordChunk;
  }
  pushCurrent();
  return chunks;
}

async function sendTelegramLongMessage(chatId, text, replyMarkup, limit = 3400) {
  const source = String(text || "");
  if (source.length <= limit) return sendTelegramMessage(chatId, source, replyMarkup);
  const chunks = splitTelegramTextSafely(source, limit);
  const messageIds = [];
  for (let index = 0; index < chunks.length; index += 1) {
    const result = await sendTelegramMessage(chatId, chunks[index], index === chunks.length - 1 ? replyMarkup : undefined);
    if (result?.result?.message_id) messageIds.push(result.result.message_id);
  }
  return { ok: true, chunks: chunks.length, message_ids: messageIds, result: { message_id: messageIds.at(-1) || null } };
}

async function sendTelegramPhoto(chatId, photo, caption, replyMarkup) {
  if (!photo || photo.startsWith("/")) {
    return sendTelegramMessage(chatId, `${caption}\n\nИзображение: ${photo || "нет"}`, replyMarkup);
  }
  return telegramApi("sendPhoto", {
    chat_id: chatId,
    photo,
    caption: telegramRussianizeVisibleText(caption),
    parse_mode: "HTML",
    reply_markup: replyMarkup
  });
}

async function telegramStart(chatId) {
  return sendTelegramMessage(chatId, [
    "🤖 <b>ИИ-редакция историй</b>",
    "",
    "Личный центр управления историями, идеями, картинками, планом и пакетами публикаций.",
    "",
    "Выберите кнопку ниже или напишите команду:",
    "• /поиск измена — найти идеи",
    "• /создать измена 3 — создать 3 черновика",
    "• /пакеты — посмотреть пакеты на проверку",
    "",
    telegramSafetyFooter()
  ].join("\n"), mainTelegramKeyboard());
}

async function telegramButtonGuide(chatId, text = "") {
  const button = String(text || "").trim();
  const guides = {
    "🔍 Поиск идей": [
      "🔍 <b>Поиск идей</b>",
      "",
      "Я найду похожие эмоциональные темы и сохраню только краткие выводы и ссылки на источники.",
      "",
      "Попробуйте:",
      "/поиск измена",
      "/поиск любовь",
      "/поиск наследство",
      "",
      "Можно указать любую тему после команды /поиск.",
      telegramSafetyFooter()
    ],
    "✍️ Создать истории": [
      "✍️ <b>Создать истории</b>",
      "",
      "Я создам оригинальные черновики на основе Мозга проекта, анализа Facebook и найденных исследовательских сигналов.",
      "",
      "Попробуйте:",
      "/создать рассказ мать и дочь",
      "/создать рассказ тёща и зять",
      "Можно приложить свой файл .txt с подписью /импорт.",
      "",
      "После генерации:",
      "/черновики",
      "/черновик 1",
      "/одобрить 1",
      "",
      telegramSafetyFooter()
    ],
    "🎨 Картинки": [
      "🎨 <b>Картинки</b>",
      "",
      "Сейчас система создаёт промпты, а не сами изображения.",
      "",
      "Попробуйте:",
      "/картинка 1 — создать 3 промпта для черновика #1",
      "/картинки — очередь промптов",
      "/промпт_картинки 1 — полный промпт",
      "/одобрить_картинку 1 — одобрить промпт",
      "",
      telegramSafetyFooter()
    ],
    "📅 План": [
      "📅 <b>План публикаций</b>",
      "",
      "Планировщик собирает черновик, одобренный промпт картинки и время публикации.",
      "",
      "Попробуйте:",
      "/план — план на завтра",
      "/план неделя — план на 7 дней",
      "/очередь — запланированные черновики",
      "/одобрить_план — одобрить расписание без публикации",
      "",
      telegramSafetyFooter()
    ],
    "📦 Пакеты": [
      "📦 <b>Пакеты публикаций</b>",
      "",
      "Пакет объединяет историю, одобренный промпт картинки и слот расписания.",
      "",
      "Попробуйте:",
      "/создать_пакет 1",
      "/пакеты",
      "/пакет 1",
      "/одобрить_пакет 1",
      "/отклонить_пакет 1",
      "",
      telegramSafetyFooter()
    ]
  };
  const guide = guides[button];
  if (!guide) return null;
  return sendTelegramMessage(chatId, guide.join("\n"), mainTelegramKeyboard());
}

async function telegramStories(chatId) {
  const stories = readStories().slice(0, 8);
  if (!stories.length) return sendTelegramMessage(chatId, "Историй пока нет.", mainTelegramKeyboard());
  const text = stories.map((story, index) => `${index + 1}. <b>${escapeHtml(story.title)}</b>\nСтатус: ${storyTelegramStatus(story)}\nТема: ${escapeHtml(story.category)}\nИзображение: ${story.image ? "есть" : "нет"}\nДата: ${escapeHtml((story.created_at || "").slice(0, 10))}`).join("\n\n");
  return sendTelegramMessage(chatId, `📖 <b>Последние истории</b>\n\n${text}`, {
    inline_keyboard: stories.map((story) => [{ text: shortText(story.title, 42), callback_data: `story:${story.id}` }]).concat([[{ text: "⬅ Меню", callback_data: "menu:start" }]])
  });
}

async function telegramStoryDetails(chatId, id) {
  const story = readStories().find((item) => item.id === id);
  if (!story) return sendTelegramMessage(chatId, "История не найдена.", mainTelegramKeyboard());
  const text = `📖 <b>${escapeHtml(story.title)}</b>\n\nСтатус: ${storyTelegramStatus(story)}\n\n📝 <b>Facebook-пост</b>\n${escapeHtml(shortText(story.facebook_text, 900))}\n\n🌐 <b>Продолжение сайта</b>\n${escapeHtml(shortText(story.website_text, 900))}\n\n🖼 <b>Изображение</b>\n${escapeHtml(story.image || "нет")}`;
  return sendTelegramMessage(chatId, text, {
    inline_keyboard: [
      [{ text: "✅ Одобрить", callback_data: `approve:${story.id}` }, { text: "✏ Изменить", callback_data: `rewrite:${story.id}` }],
      [{ text: "❌ Отклонить", callback_data: `reject:${story.id}` }],
      [{ text: "⬅ Истории", callback_data: "menu:stories" }]
    ]
  });
}

async function telegramImages(chatId) {
  const stories = readStories().filter((story) => story.image).slice(0, 8);
  if (!stories.length) return sendTelegramMessage(chatId, "Изображений пока нет.", mainTelegramKeyboard());
  const text = stories.map((story, index) => `${index + 1}. ${escapeHtml(story.category)} — ${escapeHtml(shortText(story.title, 80))}\nДата: ${escapeHtml((story.created_at || "").slice(0, 10))}`).join("\n\n");
  return sendTelegramMessage(chatId, `🖼 <b>Последние изображения</b>\n\n${text}`, {
    inline_keyboard: stories.map((story) => [{ text: shortText(story.title, 42), callback_data: `image:${story.id}` }]).concat([[{ text: "⬅ Меню", callback_data: "menu:start" }]])
  });
}

async function telegramImageDetails(chatId, id) {
  const story = readStories().find((item) => item.id === id);
  if (!story) return sendTelegramMessage(chatId, "Изображение не найдено.", mainTelegramKeyboard());
  const caption = `🖼 <b>${escapeHtml(story.title)}</b>\n\nПромпт:\n${escapeHtml(shortText(story.ai_assistant_notes || "Промпт пока не сохранён.", 900))}`;
  return sendTelegramPhoto(chatId, story.image, caption, {
    inline_keyboard: [
      [{ text: "🔄 Изменить", callback_data: `rewrite:${story.id}` }, { text: "✅ Одобрить", callback_data: `approve:${story.id}` }],
      [{ text: "❌ Отклонить", callback_data: `reject:${story.id}` }],
      [{ text: "⬅ Изображения", callback_data: "menu:images" }]
    ]
  });
}

async function telegramImageQueueV2(chatId) {
  const items = latestImageQueueItems(10);
  if (!items.length) return sendTelegramMessage(chatId, "Промптов для картинок пока нет. Сначала создайте черновики: /создать измена 3, потом /картинка 1.", mainTelegramKeyboard());
  const text = items.map((item, index) => [
    `${index + 1}. <b>${escapeHtml(shortText(item.story_title || "Черновик без заголовка", 90))}</b>`,
    `стиль: ${escapeHtml(telegramRuLabel(item.style || "промпт к истории"))}`,
    `статус: ${escapeHtml(telegramRuLabel(item.status || "needs_approval"))}`,
    `черновик: ${escapeHtml(shortText(item.draft_id || item.story_idea_id || "", 32))}`
  ].join("\n")).join("\n\n");
  return sendTelegramMessage(chatId, `<b>Очередь промптов для картинок</b>\n\n${text}\n\n/промпт_картинки 1 — полный промпт\n/одобрить_картинку 1 — одобрить\n/отклонить_картинку 1 — отклонить\n\nКартинки автоматически не генерируются.`, mainTelegramKeyboard());
}

async function telegramImagePromptDetailsV2(chatId, numberText = "1") {
  const item = imageQueueItemByNumber(numberText);
  if (!item) return sendTelegramMessage(chatId, "Промпт не найден. Используйте /картинки, чтобы увидеть номера 1-10.", mainTelegramKeyboard());
  const visual = item.visual_analysis || {};
  const text = [
    `<b>Промпт картинки ${escapeHtml(numberText)}</b>`,
    "",
    `<b>${escapeHtml(item.story_title || "Черновик без заголовка")}</b>`,
    `стиль: ${escapeHtml(telegramRuLabel(item.style || "промпт к истории"))}`,
    `статус: ${escapeHtml(telegramRuLabel(item.status || "needs_approval"))}`,
    "",
    `<b>Визуальный анализ</b>`,
    `сцена: ${escapeHtml(visual.main_scene || "")}`,
    `персонажи: ${escapeHtml(visual.characters || "")}`,
    `эмоция: ${escapeHtml(visual.emotion || "")}`,
    `место: ${escapeHtml(visual.setting || "")}`,
    `время: ${escapeHtml(visual.time_of_day || "")}`,
    `конфликт: ${escapeHtml(visual.visual_conflict || "")}`,
    "",
    `<b>Промпт</b>`,
    escapeHtml(item.prompt || ""),
    "",
    "Это только промпт. Изображение не создаётся автоматически. Публикации нет."
  ].join("\n");
  return sendTelegramLongMessage(chatId, text, mainTelegramKeyboard());
}

async function telegramCreateImagePrompts(chatId, draftNumber = "1") {
  const result = await createImagePromptsForGeneratedDraft(draftNumber || "1");
  if (!result.ok) return sendTelegramMessage(chatId, escapeHtml(result.message || "Черновик не найден. Используйте /черновики."), mainTelegramKeyboard());
  const text = result.prompts.map((item, index) => [
    `${index + 1}. ${telegramRuLabel(item.style)}`,
    `статус: ${telegramRuLabel(item.status)}`,
    `промпт: ${shortText(item.prompt, 420)}`
  ].join("\n")).join("\n\n");
  return sendTelegramLongMessage(chatId, `<b>Редактор изображений: промпты</b>\n\nЧерновик: ${escapeHtml(result.draft_title)}\nСоздано промптов: ${result.created_count}\n\n${escapeHtml(text)}\n\n/картинки — очередь\n/промпт_картинки 1 — полный промпт\n/одобрить_картинку 1 — одобрить промпт\n\nИзображения автоматически не создаются.`, mainTelegramKeyboard());
}

async function telegramApproveImageCommand(chatId, numberText = "1") {
  const item = await updateImageQueueStatusByNumber(numberText, "approved");
  return sendTelegramMessage(chatId, item ? `Промпт картинки ${numberText} одобрен.\nСтиль: ${escapeHtml(item.style || "")}\nСтатус: ${escapeHtml(item.status)}\n\nИзображение не создано и ничего не опубликовано.` : "Промпт не найден. Используйте /картинки.", mainTelegramKeyboard());
}

async function telegramRejectImageCommand(chatId, numberText = "1") {
  const item = await updateImageQueueStatusByNumber(numberText, "rejected");
  return sendTelegramMessage(chatId, item ? `Промпт картинки ${numberText} отклонён.\nСтиль: ${escapeHtml(item.style || "")}\nСтатус: ${escapeHtml(item.status)}\n\nНичего не создано и не опубликовано.` : "Промпт не найден. Используйте /картинки.", mainTelegramKeyboard());
}

async function telegramGenerateImageV3(chatId, numberText = "1") {
  const result = await generateImageV3(numberText || "1");
  if (!result.ok) {
    return sendTelegramLongMessage(chatId, [
      "<b>Редактор изображений</b>",
      "",
      `Статус: ${escapeHtml(telegramRuLabel(result.status || "failed"))}`,
      `Код ошибки: ${escapeHtml(result.code || "")}`,
      "Изображение создать не удалось. Проверьте настройку сервиса и одобрение промпта.",
      "",
      "Публикация в Facebook и автоматическая публикация отключены."
    ].join("\n"), mainTelegramKeyboard());
  }
  const image = result.generated_image || {};
  const imageRef = String(image.image_url || "").startsWith("http")
    ? image.image_url
    : "сохранено в PostgreSQL";
  return sendTelegramLongMessage(chatId, [
    "<b>Редактор изображений</b>",
    "",
    `Провайдер: ${escapeHtml(result.provider || "OpenAI Images")}`,
    `Статус: ${escapeHtml(telegramRuLabel(image.status || "needs_review"))}`,
    `Предварительная техническая оценка: ${Number(image.quality_score || 0)}/100`,
    `ID промпта: ${escapeHtml(image.image_prompt_id || "")}`,
    `ID изображения: ${escapeHtml(image.id || "")}`,
    `Изображение: ${escapeHtml(imageRef)}`,
    "",
    "/картинки_готовые - список",
    "/одобрить_готовую_картинку 1 - одобрить",
    "/отклонить_готовую_картинку 1 - отклонить",
    "",
    "Публикация в Facebook и автоматическая публикация отключены."
  ].join("\n"), mainTelegramKeyboard());
}

async function telegramGeneratedImages(chatId) {
  const images = latestGeneratedImages(10);
  if (!images.length) return sendTelegramMessage(chatId, "Созданных изображений пока нет. Сначала одобрите промпт, затем используйте /сгенерировать_картинку 1.", mainTelegramKeyboard());
  const text = images.map((image, index) => [
    `${index + 1}. <b>${escapeHtml(shortText(image.image_prompt_id || image.id, 80))}</b>`,
    `статус: ${escapeHtml(telegramRuLabel(image.status || "needs_review"))}`,
    `провайдер: ${escapeHtml(image.provider || "OpenAI Images")}`,
    `предварительная техническая оценка: ${Number(image.quality_score || 0)}/100`,
    `черновик: ${escapeHtml(shortText(image.draft_id || "", 32))}`,
    `изображение: ${String(image.image_url || "").startsWith("http") ? escapeHtml(image.image_url) : "сохранено в PostgreSQL"}`
  ].join("\n")).join("\n\n");
  return sendTelegramLongMessage(chatId, `<b>Созданные изображения</b>\n\n${text}\n\n/одобрить_готовую_картинку 1\n/отклонить_готовую_картинку 1\n\nПубликация отключена.`, mainTelegramKeyboard());
}

async function telegramApproveGeneratedImage(chatId, numberText = "1") {
  const image = await updateGeneratedImageStatus(numberText || "1", "approved");
  return sendTelegramMessage(chatId, image
    ? `Созданное изображение ${escapeHtml(numberText)} одобрено.\nСтатус: ${escapeHtml(telegramRuLabel(image.status))}\nПредварительная техническая оценка: ${Number(image.quality_score || 0)}/100\n\nПубликация в Facebook не выполнялась.`
    : "Созданное изображение не найдено. Используйте /картинки_готовые.", mainTelegramKeyboard());
}

async function telegramRejectGeneratedImage(chatId, numberText = "1") {
  const image = await updateGeneratedImageStatus(numberText || "1", "rejected");
  return sendTelegramMessage(chatId, image
    ? `Созданное изображение ${escapeHtml(numberText)} отклонено.\nСтатус: ${escapeHtml(telegramRuLabel(image.status))}\n\nПубликация в Facebook не выполнялась.`
    : "Созданное изображение не найдено. Используйте /картинки_готовые.", mainTelegramKeyboard());
}

async function telegramCreateVisualConcepts(chatId, numberText = "1") {
  const result = await createVisualConceptsForRef(numberText || "1");
  if (!result.ok) {
    return sendTelegramMessage(chatId, [
      "<b>Визуальный редактор</b>",
      "",
      "Черновик или пакет не найден.",
      "",
      "Реальное изображение не создавалось. Публикация в Facebook не выполнялась."
    ].join("\n"), mainTelegramKeyboard());
  }
  const text = result.concepts.slice(0, 5).map((item, index) => [
    `${index + 1}. <b>${escapeHtml(item.title)}</b>`,
    `место: ${Number(item.rank || 0)} | прогноз CTR ${Number(item.ctr_score || 0)} | эмоция ${Number(item.emotion_score || 0)} | реализм ${Number(item.realism_score || 0)} | риск ${Number(item.risk_score || 0)}`,
    escapeHtml(shortText(item.description || "", 160)),
    `промпт: ${escapeHtml(shortText(item.prompt || "", 360))}`
  ].join("\n")).join("\n\n");
  return sendTelegramLongMessage(chatId, [
    "<b>Визуальный редактор</b>",
    "",
    `ID черновика: ${escapeHtml(result.draft_id || "")}`,
    `ID пакета: ${escapeHtml(result.package_id || "")}`,
    `Лучшая концепция: ${escapeHtml(result.image_critic.best_concept_title || "")}`,
    "",
    text,
    "",
    "/выбрать_визуал 1 - выбрать лучший концепт",
    "/визуалы - последние концепты",
    "",
    "Запрос к OpenAI Images не выполнялся. Публикация в Facebook не выполнялась."
  ].join("\n"), mainTelegramKeyboard());
}

async function telegramVisualConcepts(chatId) {
  const concepts = latestVisualConcepts(10);
  if (!concepts.length) return sendTelegramMessage(chatId, "Визуальных концепций пока нет. Используйте /визуал 1.", mainTelegramKeyboard());
  const text = concepts.map((item, index) => [
    `${index + 1}. <b>${escapeHtml(item.title || item.concept_type)}</b>`,
    `статус: ${escapeHtml(telegramRuLabel(item.status || "draft"))} | место: ${Number(item.rank || 0)}`,
    `прогноз CTR ${Number(item.ctr_score || 0)} | эмоция ${Number(item.emotion_score || 0)} | реализм ${Number(item.realism_score || 0)} | риск ${Number(item.risk_score || 0)}`,
    `черновик: ${escapeHtml(shortText(item.draft_id || "", 32))}`,
    `пакет: ${escapeHtml(shortText(item.package_id || "", 32))}`,
    escapeHtml(shortText(item.description || item.prompt || "", 220))
  ].join("\n")).join("\n\n");
  return sendTelegramLongMessage(chatId, `<b>Визуальные концепции</b>\n\n${text}\n\n/выбрать_визуал 1\n\nРеальное изображение не создавалось. Публикация в Facebook не выполнялась.`, mainTelegramKeyboard());
}

async function telegramSelectVisualConcept(chatId, numberText = "1") {
  const selected = await selectVisualConcept(numberText || "1");
  return sendTelegramMessage(chatId, selected
    ? [
        "<b>Визуальная концепция выбрана</b>",
        "",
        `Название: ${escapeHtml(selected.title || "")}`,
        `Место: ${Number(selected.rank || 0)} | прогноз CTR ${Number(selected.ctr_score || 0)}/100`,
        `Статус: ${escapeHtml(telegramRuLabel(selected.status || ""))}`,
        "",
        "Эта концепция выбрана для пакета и предпросмотра. Старые промпты не удалены.",
        "Реальное изображение не создавалось. Публикация в Facebook не выполнялась."
      ].join("\n")
    : "Визуальная концепция не найдена. Используйте /визуалы.", mainTelegramKeyboard());
}

async function telegramCheckVisualQuality(chatId, numberText = "1") {
  const result = await createVisualQualityReview(numberText || "1");
  if (!result.ok) {
    return sendTelegramMessage(chatId, [
      "<b>Проверка визуальной концепции</b>",
      "",
      escapeHtml(result.message || "Визуальная концепция не найдена."),
      "",
      "Изображение не создавалось. Публикация в Facebook не выполнялась."
    ].join("\n"), mainTelegramKeyboard());
  }
  const review = result.review || {};
  const issues = (review.issues_json || []).slice(0, 5).map((item) => `• ${item.message}`).join("\n") || "• Существенных замечаний нет";
  const suggestions = (review.suggestions_json || []).slice(0, 5).map((item) => `• ${item}`).join("\n") || "• Сохраните текущий фокус промпта.";
  return sendTelegramLongMessage(chatId, [
    "<b>Проверка визуальной концепции</b>",
    "",
    `Оценка визуальной концепции: ${Number(review.visual_quality_score || 0)}/100`,
    `Риск артефактов: ${escapeHtml(telegramRuLabel(review.artifact_risk || "medium"))}`,
    `Сила миниатюры: ${Number(review.thumbnail_strength || 0)}/100`,
    `Ясность эмоции: ${Number(review.emotion_clarity || 0)}/100`,
    `Рекомендация: ${escapeHtml(telegramRuLabel(review.recommendation || ""))}`,
    "",
    "<b>Замечания к промпту</b>",
    escapeHtml(issues),
    "",
    "<b>Как улучшить промпт</b>",
    escapeHtml(suggestions),
    "",
    "Запрос к OpenAI Images не выполнялся. Публикация в Facebook не выполнялась."
  ].join("\n"), mainTelegramKeyboard());
}

async function telegramVisualQuality(chatId) {
  const data = buildVisualQualityDashboardData();
  const reviews = data.latest_reviews.slice(0, 8).map((item, index) => [
    `${index + 1}. оценка концепции ${Number(item.visual_quality_score || 0)}/100`,
    `риск: ${telegramRuLabel(item.artifact_risk || "medium")}`,
    `рекомендация: ${telegramRuLabel(item.recommendation || "")}`,
    `концепция: ${shortText(item.visual_concept_id || "", 32)}`
  ].join("\n")).join("\n\n") || "Проверок визуальных концепций пока нет. Используйте /проверить_визуал 1.";
  return sendTelegramLongMessage(chatId, [
    "<b>Проверка визуальных концепций</b>",
    "",
    `Средняя оценка концепций: ${Number(data.average_quality_score || 0)}/100`,
    `Допущено к генерации: ${data.approved_concepts.length}`,
    `Требуют правки промпта: ${data.needs_prompt_edit.length}`,
    `Отклонено: ${data.rejected_concepts.length}`,
    "",
    escapeHtml(reviews),
    "",
    "Проверялся только текст концепции и промпта. Реальное изображение не оценивалось и публикация не выполнялась."
  ].join("\n"), mainTelegramKeyboard());
}

async function telegramAudience(chatId) {
  const insights = buildAudienceInsights();
  const posts = readFacebookPosts();
  const hasEngagementMetrics = posts.some((post) => [
    post.likes_count,
    post.comments_count,
    post.shares_count,
    post.reach_count,
    post.link_clicks_count
  ].some((value) => Number(value || 0) > 0));
  const topics = insights.best_topics.slice(0, 3).map((item, index) => `${index + 1}. ${item.name}`).join("\n") || "Недостаточно данных";
  const emotions = insights.best_emotions.slice(0, 3).map((item) => `• ${item.name}`).join("\n") || "Недостаточно данных";
  const warnings = (insights.data_warnings || []).slice(0, 3).map((item) => `• ${item}`).join("\n") || "Предупреждений нет.";
  const metricNotice = hasEngagementMetrics
    ? "Показатели вовлечённости доступны: темы и эмоции ранжированы по результатам."
    : "Meta не предоставила достаточные показатели вовлечённости. Ниже показаны частые темы и эмоции, а не лучшие по результатам.";
  return sendTelegramMessage(chatId, `👨‍👩‍👧 <b>Анализ аудитории</b>\n\n${escapeHtml(insights.data_notice)}\n${metricNotice}\n\n${hasEngagementMetrics ? "Лучшие темы" : "Часто встречающиеся темы"}:\n${topics}\n\n${hasEngagementMetrics ? "Лучшие эмоции" : "Часто встречающиеся эмоции"}:\n${emotions}\n\n${hasEngagementMetrics ? "Лучшее время" : "Частое окно публикации"}:\n${escapeHtml(insights.best_time || "недостаточно данных")}\n\nКаких данных не хватает:\n${escapeHtml(warnings)}`, mainTelegramKeyboard());
}

async function telegramCompetitors(chatId) {
  const analysis = buildCompetitorAnalysis();
  const competitors = analysis.competitors.slice(0, 5).map((item) => `• ${escapeHtml(item.name)} — ${Number(item.followers_count || 0)} подписчиков`).join("\n") || "Конкуренты ещё не добавлены.";
  const topics = analysis.popular_topics.slice(0, 4).map((item) => `• ${item.name}`).join("\n") || "Нет данных";
  const images = analysis.best_images.slice(0, 3).map((item) => `• ${item.name}`).join("\n") || "Нет данных";
  return sendTelegramMessage(chatId, `👥 <b>Анализ конкурентов</b>\n\n${competitors}\n\nПопулярные темы:\n${topics}\n\nПопулярные изображения:\n${images}`, mainTelegramKeyboard());
}

async function telegramAutopilot(chatId) {
  const status = autopilotStatus().map(([name, mark]) => `${name}\n${mark}`).join("\n\n");
  const brain = readProjectBrain().updated_at ? readProjectBrain() : rebuildProjectBrain();
  const realData = buildRealDataLayer();
  const warnings = realData.warnings.slice(0, 4).map((item) => `• ${item}`).join("\n") || "Критичных пробелов нет.";
  return sendTelegramMessage(chatId, `🤖 <b>Редакционный автопилот</b>\n\n${status}\n\nСлой данных:\n${escapeHtml(realData.notice)}\n\nЧего не хватает:\n${escapeHtml(warnings)}\n\nРекомендации:\n${escapeHtml((brain.recommendations || []).slice(0, 4).join("\n"))}`, mainTelegramKeyboard());
}

async function telegramStatus(chatId) {
  const fb = facebookConfigStatus();
  const tg = telegramConfigStatus();
  const realData = buildRealDataLayer();
  const brain = readProjectBrain().updated_at ? readProjectBrain() : rebuildProjectBrain();
  const storageLabel = storageMode === "postgres" ? "PostgreSQL подключена" : "локальный резервный режим JSON";
  return sendTelegramMessage(chatId, `🧠 <b>Статус системы</b>\n\nTelegram: ${tg.configured ? "подключён" : "не подключён"}\nFacebook: ${fb.configured ? "подключён" : "не подключён"}\nБаза данных: ${storageLabel}\nМозг проекта: ${brain.updated_at ? "активен" : "нужно обновить"}\n\n${escapeHtml(realData.notice)}\n\nСледующие действия:\n/поиск измена — найти идеи\n/создать измена 3 — создать черновики\n/пакеты — проверить пакеты\n\n${telegramSafetyFooter()}`, mainTelegramKeyboard());
}

async function telegramStats(chatId) {
  const stories = readStories();
  const posts = readFacebookPosts();
  const brain = readProjectBrain().updated_at ? readProjectBrain() : rebuildProjectBrain();
  const stats = brain.publication_statistics || {};
  return sendTelegramMessage(chatId, `📊 <b>Статистика</b>\n\nИсторий: ${stories.length}\nЧерновиков: ${stats.draft || 0}\nНа проверке: ${stats.review || 0}\nОдобрено: ${stats.approved || 0}\nЗапланировано: ${stats.scheduled || 0}\nОпубликовано: ${stats.published || 0}\nОтклонено: ${stats.rejected || 0}\n\nЗагружено публикаций Facebook: ${posts.length}\nПросмотры: ${stats.total_views || 0}\nПереходы: ${stats.total_clicks || 0}`, mainTelegramKeyboard());
}

async function telegramLoadPosts(chatId) {
  const result = await loadFacebookPosts();
  const summary = result.summary || {};
  return sendTelegramMessage(chatId, `<b>Загрузка публикаций Facebook</b>\n\n${escapeHtml(result.ok ? "Загрузка завершена." : (result.message || "Не удалось загрузить публикации."))}\n\nЗагружено: ${summary.loaded_posts || summary.loaded || 0}\nСохранено новых: ${summary.saved_new_posts || 0}\nПропущено повторов: ${summary.skipped_duplicates || 0}\nВсего сохранено: ${readFacebookPosts().length}\n\nНичего не опубликовано.`, mainTelegramKeyboard());
}

async function telegramAnalyze(chatId) {
  const analysis = buildAIPageAnalysis();
  await updateProjectBrain();
  const posts = readFacebookPosts();
  const hasEngagement = posts.some((item) =>
    Number(item.total_score || 0) > 0
    || Number(item.likes_count || 0) > 0
    || Number(item.comments_count || 0) > 0
    || Number(item.shares_count || 0) > 0
    || Number(item.link_clicks_count || 0) > 0
  );
  const frequentThemes = countBy(posts, (item) => item.detected_topic || detectTopic(item.message || ""))
    .slice(0, 3)
    .map((item, index) => `${index + 1}. ${item.name} (${item.count} публикаций)`)
    .join("\n") || "Данных пока нет";
  const engagedThemes = hasEngagement
    ? analysis.best_themes.filter((item) => Number(item.avg_score || 0) > 0).slice(0, 3).map((item, index) => `${index + 1}. ${item.name} (средняя оценка ${item.avg_score})`).join("\n")
    : "";
  const hooks = analysis.best_hooks.slice(0, 3).map((item) => `• ${telegramRuLabel(item.name)}`).join("\n") || "Данных пока нет";
  return sendTelegramMessage(chatId, [
    "<b>Анализ Facebook-страницы</b>",
    "",
    `Проанализировано публикаций: ${analysis.posts_analyzed}.`,
    "",
    "<b>Часто встречающиеся темы</b>",
    frequentThemes,
    "",
    hasEngagement
      ? `<b>Темы с подтверждённой вовлечённостью</b>\n${engagedThemes || "Недостаточно отличающихся показателей."}`
      : "Meta не предоставила достаточные показатели вовлечённости, поэтому определить самые успешные темы пока нельзя.",
    "",
    "<b>Часто используемые варианты начала истории</b>",
    hooks,
    "",
    "Мозг проекта обновлён. Рекомендации будут уточняться после появления измеримых реакций и переходов."
  ].join("\n"), mainTelegramKeyboard());
}

async function telegramResearch(chatId, category = "") {
  const result = await runInternetStoryResearch({ category, limit: 20 });
  const emotions = countBy(result.stories || [], (item) => item.emotion || "unknown")
    .slice(0, 5)
    .map((item) => `• ${telegramRuLabel(item.name)}: ${item.count}`)
    .join("\n") || "Эмоций пока нет";
  const topStories = (result.stories || [])
    .slice(0, 5)
    .map((item, index) => {
      const title = telegramMaterialIsRussian(item.title)
        ? item.title
        : `Материал по теме «${telegramRuLabel(result.category)}»`;
      return `${index + 1}. ${title}\nИсточник: ${item.source}\nВирусный потенциал: ${item.viral_score}/100\nСходство с аудиторией: ${item.similarity_score}/100`;
    })
    .join("\n\n") || "Историй для анализа пока нет";
  return sendTelegramMessage(chatId, `<b>Исследователь идей</b>\n\nКатегория: ${escapeHtml(telegramRuLabel(result.category))}\nПровайдер: ${escapeHtml(result.provider_used)}\nИсточник данных: ${result.source_status === "live_search" ? "живой поиск" : "резервные примеры"}\nНайдено: ${result.results_count}\nСохранено новых: ${result.saved_new}\nПропущено повторов: ${result.skipped_duplicates}\n\nЧастые эмоции:\n${escapeHtml(emotions)}\n\nПять идей:\n${escapeHtml(topStories)}\n\nСохраняются только краткие выводы и ссылки. Исходные тексты не копируются.`, mainTelegramKeyboard());
}

async function telegramIdeas(chatId) {
  const result = await generateStoryIdeas({ count: 3 });
  const ideas = result.new_ideas.map((idea, index) => {
    const title = telegramMaterialIsRussian(idea.title)
      ? idea.title
      : `Новая история: ${telegramRuLabel(idea.topic || idea.category || "семья")}`;
    return `${index + 1}. ${title}\nЭмоция: ${telegramRuLabel(idea.emotion)}`;
  }).join("\n\n");
  return sendTelegramMessage(chatId, `<b>Генератор историй</b>\n\nСоздано: ${result.generated_count}\n\n${escapeHtml(ideas)}\n\nСтатус: требуется проверка. Ничего не опубликовано.`, mainTelegramKeyboard());
}

function parseTelegramCategoryAndCount(args = [], defaultCategory = "betrayal", defaultCount = 3) {
  const parts = Array.isArray(args) ? args : String(args || "").split(/\s+/).filter(Boolean);
  const last = parts[parts.length - 1];
  const count = /^\d+$/.test(last || "") ? Math.max(1, Math.min(Number(last), 8)) : defaultCount;
  const categoryParts = /^\d+$/.test(last || "") ? parts.slice(0, -1) : parts;
  return {
    category: categoryParts.join(" ").trim() || defaultCategory,
    count
  };
}

function latestGeneratedDrafts(limit = 10) {
  return [...readGeneratedStories()]
    .sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0))
    .slice(0, limit);
}

function generatedDraftByNumber(numberText) {
  const index = Number(numberText);
  if (!Number.isInteger(index) || index < 1) return null;
  return latestGeneratedDrafts(10)[index - 1] || null;
}

async function updateGeneratedDraftStatusByNumber(numberText, status) {
  const draft = generatedDraftByNumber(numberText);
  if (!draft) return null;
  const generated = readGeneratedStories();
  const updated = generated.map((item) => item.id === draft.id
    ? {
        ...item,
        status,
        approval_required: true,
        publish_allowed: false,
        updated_at: new Date().toISOString()
      }
    : item);
  await writeGeneratedStories(updated);
  return updated.find((item) => item.id === draft.id);
}

async function importOwnerStory(chatId, doc) {
  const formatMessage = "Отправьте свой рассказ файлом .txt в UTF-8 до 80 КБ. На первой строке заголовок, дальше рассказ от 8 000 до 20 000 знаков. Между абзацами оставьте пустую строку.";
  if (!/\.txt$/iu.test(doc.file_name || "") || !(doc.file_size > 0 && doc.file_size <= 80000)) {
    return sendTelegramMessage(chatId, formatMessage);
  }
  let raw;
  try {
    const file = await telegramApi("getFile", { file_id: doc.file_id });
    const target = file?.result?.file_path;
    if (!file?.ok || !/^documents\/[A-Za-z0-9_-]+\.txt$/i.test(target) || file.result.file_size > 80000) throw new Error();
    const response = await fetch("https://api.telegram.org/file/bot" + process.env.BOT_TOKEN + "/" + target, {
      signal: AbortSignal.timeout(9000), redirect: "error"
    });
    if (!response.ok || Number(response.headers.get("content-length")) > 80000) throw new Error();
    const bytes = await response.arrayBuffer();
    if (bytes.byteLength > 80000) throw new Error();
    raw = new TextDecoder("utf-8", { fatal: true }).decode(bytes).replace(/\r\n?/gu, "\n").trim();
  } catch {
    return sendTelegramMessage(chatId, formatMessage);
  }
  const [title, ...lines] = raw.split("\n");
  const full_story = lines.join("\n").trim();
  const draft = { title: title.trim(), full_story, hook: full_story.split(/\n\s*\n/u)[0], moral: "" };
  if (!validateLongformDraft(draft).ok || /[\u0000-\u0008\u000B-\u001F]/u.test(raw)) {
    return sendTelegramMessage(chatId, formatMessage);
  }
  return telegramGenerateStory(chatId, ["рассказ", "семья"], true, draft);
}

async function telegramGenerateStory(chatId, args = [], allowExternal = false, ownerDraft = null) {
  const parts = [...args];
  const format = { "короткая": "short", "средняя": "medium", "длинная": "long" };
  const first = String(parts[0] || "").toLowerCase();
  const feature = first === "рассказ";
  if (feature) parts.shift();
  const length = feature ? "long" : Object.hasOwn(format, first) ? format[parts.shift().toLowerCase()] : "medium";
  const { category, count } = parseTelegramCategoryAndCount(parts, feature ? "семья" : "betrayal", 1);
  if (feature && (!allowExternal || (!ownerDraft && !(process.env.STORY_TEXT_PROVIDER === "openai" && process.env.OPENAI_API_KEY)))) {
    return sendTelegramMessage(chatId, "Генерация больших рассказов отключена. Свой рассказ можно прислать файлом .txt с подписью /импорт.");
  }
  let result;
  try {
    result = await generateOriginalStoriesV2({ category, length, count: feature ? 1 : count, feature, ownerDraft }, { allowExternal });
  } catch (error) {
    const message = error.message === "owner_archive_match" ? "В архиве есть похожий текст или сюжет. Второй экземпляр не добавлен."
      : error.message === "story_text_quality_gate_failed" ? "Текст не прошёл проверку длины, структуры или повторов. Проверьте абзацы и начало рассказа."
      : "Подготовку рассказа завершить не удалось. Проверьте /черновики перед повторной попыткой.";
    return sendTelegramMessage(chatId, message);
  }
  const previews = result.stories.map((story, index) => [
    `${index + 1}. ${story.title}`,
    `эмоция: ${telegramRuLabel(story.emotion)}`,
    `объём: ${story.story_quality?.word_count ?? "не проверен"} слов`,
    story.story_quality?.archive?.facebook ? `сверено с публикациями Facebook: ${story.story_quality.archive.facebook}` : "архив Facebook пуст, сверка с прошлыми публикациями недоступна",
    ...(story.story_quality?.archive?.copied_passage ? ["Найден совпадающий фрагмент."] : []),
    ...(story.story_quality?.archive?.similar_plot ? ["Есть похожее сочетание событий и развязки."] : []),
    ...(story.story_quality?.editor_notes || []),
    `редакционная оценка: ${story.editorial_review?.editorial_score || "ожидается"}/100`,
    `проверка текста: ${story.story_quality?.ready && story.content_safety_review?.recommendation === "safe" ? "пройдена, прочитайте перед публикацией" : "не пройдена, выгрузка закрыта"}`,
    `крючок: ${story.hook}`
  ].join("\n")).join("\n\n");
  const text = [
    "<b>Генератор историй</b>",
    "",
    `Создано черновиков: ${result.count}`,
    `Категория: ${escapeHtml(telegramRuLabel(normalizeResearchCategory(category)))}`,
    "Статус: требуется проверка",
    "",
    escapeHtml(previews),
    "",
    "/черновики — очередь черновиков",
    "/черновик 1 — прочитать полностью",
    "/проверить_историю 1 — редакторский отчёт",
    "/одобрить 1 или /отклонить 1 — принять решение по черновику",
    "/текст_для_фейсбука 1 — забрать полный одобренный текст",
    "",
    "Ничего не опубликовано."
  ].join("\n");
  return sendTelegramLongMessage(chatId, text, mainTelegramKeyboard());
}

async function telegramPlan(chatId) {
  if (!readStoryIdeas().length) await generateStoryIdeas({ count: 3 });
  await enqueueImagePromptsForIdeas();
  const result = await createDailyContentPlan({ days: 1, slots_per_day: 3 });
  const plan = result.plan.slice(0, 3).map((item) => `- ${item.local_time_hint}: ${item.title}`).join("\n");
  return sendTelegramMessage(chatId, `<b>Ежедневный план материалов</b>\n\nСоздано позиций: ${result.created_count}\n\n${escapeHtml(plan)}\n\nКаждая позиция заблокирована до прохождения обязательных проверок.`, mainTelegramKeyboard());
}

function scheduleLine(item, index) {
  return [
    `${index + 1}. ${item.title || item.draft_id}`,
    `время: ${new Date(item.scheduled_time).toLocaleString("ru-RU")}`,
    `тема: ${telegramRuLabel(item.theme || "история")} / ритм: ${telegramRuLabel(item.rhythm_step || "mixed")}`,
    `эмоция: ${telegramRuLabel(item.emotion || "mixed")}`,
    `картинка: ${item.image_prompt_id ? "одобренный промпт прикреплён" : "нет одобренного промпта"}`,
    `статус: ${telegramRuLabel(item.status || "draft")}`
  ].join("\n");
}

async function telegramSchedule(chatId, args = []) {
  const mode = String(args[0] || "").toLowerCase();
  if (mode === "week" || mode === "неделя") {
    const result = await createSchedulerV2Plan({ days: 7, slots_per_day: 3 });
    const text = result.plan.slice(0, 10).map(scheduleLine).join("\n\n") || "План не создан.";
    const warnings = result.warnings.length ? `\n\nПредупреждения:\n${result.warnings.map((item) => `- ${item}`).join("\n")}` : "";
    return sendTelegramLongMessage(chatId, `<b>Планировщик v2: план на 7 дней</b>\n\nСоздано слотов: ${result.created_count}\n\n${escapeHtml(text)}${escapeHtml(warnings)}\n\n/очередь — посмотреть запланированные черновики\n/одобрить_план — одобрить расписание без публикации\n\nАвтопубликация отключена.`, mainTelegramKeyboard());
  }
  let tomorrow = scheduleItemsForTomorrow();
  if (!tomorrow.length) {
    await createSchedulerV2Plan({ days: 1, slots_per_day: 3 });
    tomorrow = scheduleItemsForTomorrow();
  }
  const text = tomorrow.map(scheduleLine).join("\n\n") || "План на завтра пуст. Сначала создайте черновики и одобрите промпты картинок.";
  return sendTelegramLongMessage(chatId, `<b>Планировщик v2: план на завтра</b>\n\n${escapeHtml(text)}\n\n/план неделя — план на 7 дней\n/очередь — очередь\n/перенести 1 завтра 19:30 — перенести слот\n/убрать_из_плана 1 — убрать из расписания\n\nАвтопубликация отключена.`, mainTelegramKeyboard());
}

async function telegramQueue(chatId) {
  const queue = scheduledQueueItems(20);
  if (!queue.length) return sendTelegramMessage(chatId, "Очередь расписания пустая. Сначала используйте /план или /план неделя.", mainTelegramKeyboard());
  return sendTelegramLongMessage(chatId, `<b>Очередь запланированных черновиков</b>\n\n${escapeHtml(queue.map(scheduleLine).join("\n\n"))}\n\n/перенести 1 завтра 19:30 — перенести\n/убрать_из_плана 1 — убрать из расписания`, mainTelegramKeyboard());
}

async function telegramMoveSchedule(chatId, args = []) {
  const [numberText, dayText, timeText] = args;
  if (!numberText || !dayText || !timeText) return sendTelegramMessage(chatId, "Формат команды: /перенести 1 завтра 19:30", mainTelegramKeyboard());
  const item = await moveScheduledPost(numberText, dayText, timeText);
  return sendTelegramMessage(chatId, item ? `Слот #${numberText} перенесён\n${escapeHtml(item.title || item.draft_id)}\nНовое время: ${escapeHtml(new Date(item.scheduled_time).toLocaleString("ru-RU"))}\n\nПубликация не выполнялась.` : "Запланированный черновик не найден. Используйте /очередь.", mainTelegramKeyboard());
}

async function telegramUnschedule(chatId, numberText) {
  const item = await unschedulePost(numberText || "1");
  return sendTelegramMessage(chatId, item ? `Черновик #${numberText || "1"} удалён из расписания: ${escapeHtml(item.title || item.draft_id)}\n\nНичего не опубликовано.` : "Запланированный черновик не найден. Используйте /очередь.", mainTelegramKeyboard());
}

async function telegramApproveSchedule(chatId) {
  const result = await approveSchedulerV2();
  return sendTelegramMessage(chatId, `<b>Расписание одобрено</b>\n\nОдобрено слотов: ${result.approved_count}\n\nПубликация остаётся отключённой. Одобрение меняет только статус расписания.`, mainTelegramKeyboard());
}

function packageLine(pkg, index) {
  const details = publishingPackageDetails(pkg);
  const readiness = readinessGateCheckPackageSync(pkg);
  const scheduleText = details?.schedule?.scheduled_time
    ? new Date(details.schedule.scheduled_time).toLocaleString("ru-RU")
    : "нет расписания";
  return [
    `${index + 1}. ${details?.draft?.title || pkg.draft_id}`,
    `статус: ${readiness.status === "ready" ? "готово к ручной публикации" : telegramRuLabel(pkg.status || "review")}`,
    `изображение: ${telegramPackageImageStatus(details)}`,
    `расписание: ${scheduleText}`
  ].join("\n");
}

function publishingPackageTelegramKeyboard(pkg = {}) {
  const id = String(pkg.id || "");
  const previewUrl = `${PUBLIC_BASE_URL}/story-preview/${encodeURIComponent(id)}`;
  return {
    inline_keyboard: [
      [
        { text: "📖 Полный рассказ", callback_data: `pkg:story:${id}` },
        { text: "📘 Текст для Facebook", callback_data: `pkg:facebook:${id}` }
      ],
      [
        { text: "💬 Первый комментарий", callback_data: `pkg:comment:${id}` },
        { text: "🌐 Открыть на сайте", url: previewUrl }
      ],
      [
        { text: "✅ Одобрить", callback_data: `pkg:approve:${id}` },
        { text: "✏️ Изменить текст", callback_data: `pkg:edit:${id}` }
      ],
      [
        { text: "🔄 Переделать", callback_data: `pkg:rewrite:${id}` },
        { text: "🖼 Изменить изображение", callback_data: `pkg:image:${id}` }
      ],
      [
        { text: "🕒 Время", callback_data: `pkg:time:${id}` },
        { text: "❌ Отклонить", callback_data: `pkg:reject:${id}` }
      ],
      [
        { text: "📦 К очереди", callback_data: "pkg:queue" }
      ]
    ]
  };
}

function telegramMaterialIsRussian(text = "") {
  const humanText = String(text || "")
    .replace(/https?:\/\/\S+/gi, " ")
    .replace(/\b[a-z0-9-]+(?:\.[a-z0-9-]+)+\b/gi, " ");
  const letters = humanText.match(/\p{L}/gu) || [];
  if (!letters.length) return false;
  const cyrillic = letters.filter((letter) => /\p{Script=Cyrillic}/u.test(letter)).length;
  return cyrillic / letters.length >= 0.55;
}

function telegramPackageLanguageChecks(pkg = {}, details = publishingPackageDetails(pkg)) {
  const draft = details?.draft || {};
  return {
    title: telegramMaterialIsRussian(draft.title),
    summary: telegramMaterialIsRussian(draft.hook || draft.why_it_should_work),
    full_story: telegramMaterialIsRussian(draft.full_story),
    facebook_fragment: telegramMaterialIsRussian(pkg.facebook_fragment),
    first_comment: telegramMaterialIsRussian(pkg.comment_text)
  };
}

async function ensureRussianPackageForTelegram(pkg = {}, allowRewrite = true) {
  const checks = telegramPackageLanguageChecks(pkg);
  if (Object.values(checks).every(Boolean)) return { ok: true, package: pkg, language_checks: checks, rewritten: false };
  if (!allowRewrite) {
    return { ok: false, code: "telegram_material_language_failed", package: pkg, language_checks: checks };
  }
  const rewrite = await rewriteDraftFromEditorialReview(pkg.draft_id, "", { language: "ru" });
  if (!rewrite.ok || !rewrite.improved_draft?.id) {
    return { ok: false, code: "telegram_material_language_failed", package: pkg, language_checks: checks };
  }
  const packageResult = await createPublishingPackageFromDraft(rewrite.improved_draft.id);
  if (!packageResult.ok) {
    return { ok: false, code: "telegram_material_language_failed", package: pkg, language_checks: checks };
  }
  const rewrittenChecks = telegramPackageLanguageChecks(packageResult.package);
  return {
    ok: Object.values(rewrittenChecks).every(Boolean),
    code: Object.values(rewrittenChecks).every(Boolean) ? "" : "telegram_material_language_failed",
    package: packageResult.package,
    original_package_id: pkg.id,
    language_checks: rewrittenChecks,
    rewritten: true
  };
}

function telegramPackageImageStatus(details = {}) {
  const state = details.image_readiness?.state || "image_prompt_missing";
  const labels = {
    image_prompt_missing: "промпт и изображение отсутствуют",
    image_prompt_ready: "промпт изображения готов, самого изображения ещё нет",
    image_uploaded: "изображение загружено, но ещё не проверено",
    image_checked: "изображение проверено",
    image_rejected: "изображение отклонено",
    image_ready_for_publishing: "изображение готово к ручной публикации"
  };
  return labels[state] || "статус изображения неизвестен";
}

function telegramPackageDisplayStatus(pkg = {}, readiness = readinessGateCheckPackageSync(pkg)) {
  if (pkg.status === "rejected") return "отклонено";
  if (readiness.status === "ready") return "готово к ручной публикации";
  if (readiness.blockers_json?.length) return "требуется доработка";
  return "на редакторской проверке";
}

function publishingPackageTelegramCard(pkg = {}) {
  const details = publishingPackageDetails(pkg);
  const draft = details?.draft || {};
  const editorial = latestEditorialReviewForDraft(draft.id) || {};
  const safety = latestContentSafetyReviewForDraft(draft.id) || {};
  const style = readStyleBrainProfiles().find((item) => item.source_reference === `generated:${draft.id}`) || {};
  const emotion = latestEmotionTimelineForDraft(draft.id) || {};
  const selectedVisual = selectedVisualConceptForPackage(pkg.id, draft.id);
  const visualQuality = selectedVisual ? latestVisualQualityReviewForConcept(selectedVisual.id) : null;
  const readiness = readinessGateCheckPackageSync(pkg);
  const fragment = pkg.fragment_metrics || {};
  const recommendation = fragment.recommendation || {};
  const scheduleText = details?.schedule?.scheduled_time
    ? new Date(details.schedule.scheduled_time).toLocaleString("ru-RU")
    : "не назначено";
  const previewUrl = `${PUBLIC_BASE_URL}/story-preview/${encodeURIComponent(pkg.id)}`;
  return [
    "<b>📦 Публикационный пакет</b>",
    "",
    `<b>${escapeHtml(draft.title || pkg.draft_id || "История")}</b>`,
    `Статус: <b>${escapeHtml(telegramPackageDisplayStatus(pkg, readiness))}</b>`,
    `Кратко: ${escapeHtml(shortText(draft.hook || draft.why_it_should_work || "", 420))}`,
    "",
    "<b>Качество</b>",
    `Редакционная оценка: ${Number(editorial.editorial_score || draft.final_editorial_score || 0)}/100`,
    `Безопасность: ${escapeHtml(telegramRuLabel(safety.recommendation || draft.final_safety_recommendation || "pending"))}`,
    `Естественность стиля: ${Number(style.human_realism_score || 0)}/100`,
    `Эмоциональный пик: ${escapeHtml(telegramRuLabel(emotion.peak_emotion || "не определён"))} (${Number(emotion.peak_position || 0)}%)`,
    `Качество визуальной концепции: ${visualQuality ? `${Number(visualQuality.visual_quality_score || 0)}/100` : "не проверено"}`,
    `Готовность: ${Number(readiness.readiness_score || 0)}/100, ${escapeHtml(telegramRuLabel(readiness.status || "blocked"))}`,
    "",
    `Изображение: ${escapeHtml(telegramPackageImageStatus(details))}`,
    `Время: ${escapeHtml(scheduleText)}`,
    `Предпросмотр: ${escapeHtml(previewUrl)}`,
    "",
    "<b>Важно:</b> одобрение меняет только статус. Публикация в Facebook и автопубликация отключены."
  ].join("\n");
}

function telegramPackageFacebookText(pkg = {}) {
  const fragment = pkg.fragment_metrics || {};
  const recommendation = fragment.recommendation || {};
  const breakPoint = fragment.break_point
    ? telegramRussianizeVisibleText(fragment.break_point)
    : "после первого конкретного конфликта, до признания или главного поворота";
  return [
    "<b>📘 Текст для Facebook</b>",
    "",
    escapeHtml(pkg.facebook_fragment || "Текст для Facebook не создан."),
    "",
    `<b>Объём:</b> ${Number(fragment.characters || 0)} знаков, ${Number(fragment.words || 0)} слов, ${Number(fragment.paragraphs || 0)} абзацев`,
    `<b>Точка эмоционального обрыва:</b> ${escapeHtml(breakPoint)}`,
    `<b>Рекомендация Мозга проекта:</b> уверенность ${Number(recommendation.confidence_score || 0)}%, ${escapeHtml(telegramRuLabel(recommendation.evidence_mode || "insufficient_data"))}`,
    "",
    "Ссылка в этот текст не добавлена. Она находится только в первом комментарии."
  ].join("\n");
}

function telegramPackageCommentText(pkg = {}) {
  return [
    "<b>💬 Первый комментарий</b>",
    "",
    escapeHtml(pkg.comment_text || "Первый комментарий не создан."),
    "",
    "Ссылка привязана к этому публикационному пакету и используется для отслеживания переходов."
  ].join("\n");
}

function telegramStoryChunksIntegrity(fullStory = "", chunks = []) {
  const normalize = (value) => String(value || "").replace(/\s+/g, " ").trim();
  const source = normalize(fullStory);
  const joined = normalize(chunks.join("\n\n"));
  return {
    complete: source === joined,
    source_characters: String(fullStory || "").length,
    normalized_characters: source.length,
    parts: chunks.length,
    sha256: crypto.createHash("sha256").update(source).digest("hex")
  };
}

async function sendTelegramPackageStory(chatId, pkg = {}, replyMarkup) {
  const details = publishingPackageDetails(pkg);
  const story = String(details?.draft?.full_story || details?.story?.website_text || "").trim();
  if (!story) return { ok: false, code: "full_story_missing", message_ids: [], parts: 0, integrity: telegramStoryChunksIntegrity("", []) };
  const chunks = splitTelegramTextSafely(story, 700);
  const integrity = telegramStoryChunksIntegrity(story, chunks);
  if (!integrity.complete) return { ok: false, code: "story_split_integrity_failed", message_ids: [], parts: chunks.length, integrity };
  const messageIds = [];
  for (let index = 0; index < chunks.length; index += 1) {
    const result = await sendTelegramMessage(
      chatId,
      `<b>📖 Рассказ, часть ${index + 1} из ${chunks.length}</b>\n\n${escapeHtml(chunks[index])}`,
      index === chunks.length - 1 ? replyMarkup : undefined
    );
    if (!result?.ok) return { ok: false, code: "telegram_story_delivery_failed", message_ids: messageIds, parts: chunks.length, integrity };
    if (result.result?.message_id) messageIds.push(result.result.message_id);
  }
  return { ok: true, message_ids: messageIds, parts: chunks.length, integrity };
}

async function sendPublishingPackageToTelegram(pkgRef, chatId = process.env.CHAT_ID) {
  const sourcePackage = typeof pkgRef === "object" ? pkgRef : readinessPackageByRef(pkgRef);
  if (!sourcePackage || !chatId) {
    return { ok: false, code: !sourcePackage ? "package_not_found" : "telegram_chat_missing" };
  }
  const language = await ensureRussianPackageForTelegram(sourcePackage, true);
  if (!language.ok) {
    return { ok: false, code: language.code, package_id: sourcePackage.id, language_checks: language.language_checks };
  }
  const pkg = language.package;
  const details = publishingPackageDetails(pkg);
  const messageIds = [];
  const card = await sendTelegramMessage(chatId, publishingPackageTelegramCard(pkg));
  if (card?.result?.message_id) messageIds.push(card.result.message_id);
  if (!card?.ok) return { ok: false, code: "telegram_package_card_failed", package_id: pkg.id };
  if (details?.image_readiness?.image_ready && /^https?:\/\//i.test(details.generated_image?.image_url || "")) {
    const photo = await sendTelegramPhoto(
      chatId,
      details.generated_image.image_url,
      "<b>🖼 Одобренное изображение</b>\nИзображение проверено и готово к дальнейшей ручной работе."
    );
    if (photo?.result?.message_id) messageIds.push(photo.result.message_id);
  }
  const storyResult = await sendTelegramPackageStory(chatId, pkg);
  messageIds.push(...storyResult.message_ids);
  if (!storyResult.ok) return { ok: false, code: storyResult.code, package_id: pkg.id, story_integrity: storyResult.integrity };
  const facebook = await sendTelegramLongMessage(chatId, telegramPackageFacebookText(pkg));
  messageIds.push(...(facebook?.message_ids || [facebook?.result?.message_id]).filter(Boolean));
  const comment = await sendTelegramMessage(chatId, telegramPackageCommentText(pkg));
  if (comment?.result?.message_id) messageIds.push(comment.result.message_id);
  const controls = await sendTelegramMessage(
    chatId,
    "<b>Редакторское управление</b>\n\nПроверьте весь рассказ, текст для Facebook, первый комментарий, изображение и время. Одобрение не запускает публикацию.",
    publishingPackageTelegramKeyboard(pkg)
  );
  if (controls?.result?.message_id) messageIds.push(controls.result.message_id);
  const resultOk = Boolean(card?.ok && storyResult.ok && facebook?.ok && comment?.ok && controls?.ok);
  const delivery = {
    status: resultOk ? "delivered" : "failed",
    delivered_at: resultOk ? new Date().toISOString() : null,
    message_id: messageIds.at(-1) || null,
    message_ids: messageIds,
    story_parts: storyResult.parts,
    story_integrity: storyResult.integrity,
    language_checks: language.language_checks,
    rewritten_to_russian: language.rewritten,
    original_package_id: language.original_package_id || "",
    error: resultOk ? "" : "telegram_delivery_failed"
  };
  const updated = { ...pkg, telegram_delivery: delivery, updated_at: new Date().toISOString() };
  await writePublishingPackages(readPublishingPackages().map((item) => item.id === pkg.id ? updated : item));
  return { ok: resultOk, package_id: pkg.id, delivery };
}

async function telegramPackages(chatId) {
  const packages = latestPublishingPackages(10);
  if (!packages.length) return sendTelegramMessage(chatId, "Пакетов публикаций пока нет. Используйте /создать_пакет 1.", mainTelegramKeyboard());
  return sendTelegramLongMessage(chatId, `<b>Пакеты публикаций</b>\n\n${escapeHtml(packages.map(packageLine).join("\n\n"))}\n\n/пакет 1 — детали\n/одобрить_пакет 1 — одобрить без публикации\n/отклонить_пакет 1 — отклонить`, mainTelegramKeyboard());
}

async function telegramPackageDetails(chatId, numberText = "1") {
  const pkg = publishingPackageByNumber(numberText);
  const details = publishingPackageDetails(pkg);
  if (!details?.draft) return sendTelegramMessage(chatId, "Пакет не найден. Используйте /пакеты, чтобы увидеть номера 1-10.", mainTelegramKeyboard());
  return sendPublishingPackageToTelegram(pkg, chatId);
}

async function telegramCreatePackage(chatId, draftNumber = "1") {
  const result = await createPublishingPackageFromDraft(draftNumber || "1");
  if (!result.ok) return sendTelegramMessage(chatId, escapeHtml(result.message || "Не удалось создать пакет."), mainTelegramKeyboard());
  return sendPublishingPackageToTelegram(result.package, chatId);
}

async function telegramApprovePackage(chatId, numberText = "1") {
  const pkg = await updatePublishingPackageStatus(numberText, "approved");
  if (!pkg) return sendTelegramMessage(chatId, "Пакет не найден. Используйте /пакеты.", mainTelegramKeyboard());
  if (pkg.safety_blocked || pkg.approval_blocked) {
    const blockers = (pkg.readiness_blockers || []).map((item) => `• ${item.message}`).join("\n") || "Пакет не прошёл обязательные проверки.";
    return sendTelegramLongMessage(chatId, [
      `Пакет ${escapeHtml(numberText)} пока нельзя одобрить.`,
      "",
      escapeHtml(blockers),
      "",
      "Статус оставлен «на редакторской проверке». Публикация не запускалась."
    ].join("\n"), mainTelegramKeyboard());
  }
  const details = publishingPackageDetails(pkg);
  return sendTelegramMessage(chatId, `Пакет ${numberText} одобрен.\nЗаголовок: ${escapeHtml(details?.draft?.title || pkg.draft_id)}\nСтатус: ${escapeHtml(telegramPackageDisplayStatus(pkg))}\n\nОдобрение изменило только статус. Публикация не запускалась.`, mainTelegramKeyboard());
}

async function telegramRejectPackage(chatId, numberText = "1") {
  const pkg = await updatePublishingPackageStatus(numberText, "rejected");
  if (!pkg) return sendTelegramMessage(chatId, "Пакет не найден. Используйте /пакеты.", mainTelegramKeyboard());
  const details = publishingPackageDetails(pkg);
  return sendTelegramMessage(chatId, `Пакет ${numberText} отклонён.\nЗаголовок: ${escapeHtml(details?.draft?.title || pkg.draft_id)}\nСтатус: ${escapeHtml(telegramRuLabel(pkg.status))}\n\nНичего не опубликовано.`, mainTelegramKeyboard());
}

async function telegramReadyPackages(chatId) {
  const packages = readyPublishingPackages().slice(0, 10);
  if (!packages.length) return sendTelegramMessage(chatId, "Пакетов, прошедших все обязательные проверки, пока нет. Используйте /проверить_готовность 1.", mainTelegramKeyboard());
  return sendTelegramLongMessage(chatId, `<b>Готово к дальнейшей ручной работе</b>\n\n${escapeHtml(packages.map(packageLine).join("\n\n"))}\n\nПубликация остаётся ручной и отключённой.`, mainTelegramKeyboard());
}

function telegramReadinessGateText(result = {}) {
  const blockers = result.blockers_json || [];
  const nextActions = result.next_actions_json || [];
  return [
    "<b>Финальная проверка готовности</b>",
    "",
    `<b>${escapeHtml(result.title || result.package_id || "Пакет")}</b>`,
    `Статус: ${escapeHtml(telegramRuLabel(result.status || "blocked"))}`,
    `Оценка готовности: ${Number(result.readiness_score || 0)}/100`,
    `Статус пакета: ${escapeHtml(telegramRuLabel(result.details?.package_status || "отсутствует"))}`,
    `Редакционная оценка: ${Number(result.editorial?.final_editorial_score || 0)}/100`,
    `Безопасность: ${escapeHtml(telegramRuLabel(result.safety_review?.recommendation || "отсутствует"))}`,
    `Изображение: ${escapeHtml(telegramPackageImageStatus({ image_readiness: { state: result.details?.image_state || "image_prompt_missing" } }))}`,
    `Расписание: ${escapeHtml(result.details?.scheduled_time || "отсутствует")}`,
    "Автоматическая публикация: отключена",
    "",
    blockers.length
      ? `<b>Причины блокировки</b>\n${blockers.map((item) => `• ${item.message}`).join("\n")}`
      : "<b>Причины блокировки</b>\nНет. Пакет прошёл обязательные проверки.",
    "",
    nextActions.length
      ? `<b>Следующие действия</b>\n${nextActions.map((item) => `• ${item.message}`).join("\n")}`
      : "<b>Следующие действия</b>\nВыполните ручную проверку. Публикация в Facebook отключена."
  ].join("\n");
}

async function telegramCheckReadinessGate(chatId, numberText = "1") {
  const result = await readinessGateCheckPackage(numberText || "1");
  return sendTelegramLongMessage(chatId, telegramReadinessGateText(result), mainTelegramKeyboard());
}

async function telegramReadyGatePackages(chatId) {
  const dashboard = buildReadinessGateDashboardData();
  if (!dashboard.ready_packages.length) {
    return sendTelegramLongMessage(chatId, [
      "<b>Готовые пакеты</b>",
      "",
      "Пока нет пакетов, которые прошли все ворота готовности.",
      `Заблокировано: ${dashboard.blocked_count}`,
      `Требуют доработки: ${dashboard.needs_work_count}`,
      "",
      "Проверьте конкретный пакет: /проверить_готовность 1"
    ].join("\n"), mainTelegramKeyboard());
  }
  const text = dashboard.ready_packages.slice(0, 10).map((item, index) => [
    `${index + 1}. <b>${escapeHtml(item.title || item.package_id)}</b>`,
    `оценка: ${Number(item.readiness_score || 0)}/100`,
    `время: ${escapeHtml(item.details?.scheduled_time || "отсутствует")}`,
    `ID пакета: ${escapeHtml(item.package_id)}`
  ].join("\n")).join("\n\n");
  return sendTelegramLongMessage(chatId, `<b>Готовые пакеты</b>\n\n${text}\n\nПубликация всё ещё отключена.`, mainTelegramKeyboard());
}

async function telegramReadinessBlockers(chatId, numberText = "1") {
  const result = await readinessGateCheckPackage(numberText || "1");
  const blockers = result.blockers_json || [];
  if (!blockers.length) return sendTelegramMessage(chatId, `У пакета ${escapeHtml(numberText)} нет причин блокировки. Оценка готовности: ${Number(result.readiness_score || 0)}/100`, mainTelegramKeyboard());
  const text = blockers.map((item, index) => [
    `${index + 1}. <b>${escapeHtml(item.message)}</b>`,
    `Важность: ${item.severity === "hard" ? "обязательное исправление" : "требует внимания"}`,
    `Следующее действие: ${escapeHtml(item.next_action)}`
  ].join("\n")).join("\n\n");
  return sendTelegramLongMessage(chatId, `<b>Причины блокировки пакета ${escapeHtml(numberText)}</b>\n\n${text}`, mainTelegramKeyboard());
}

function telegramPrepublishPreviewText(result = {}) {
  if (!result.ok) {
    const readiness = result.readiness || {};
    const blockers = (readiness.blockers_json || []).slice(0, 6).map((item) => `- ${item.code}: ${item.message}`).join("\n");
    return [
      "<b>Предпросмотр перед публикацией</b>",
      "",
      "Пакет не прошёл финальную проверку и не может получить предпросмотр.",
      `Статус: ${escapeHtml(telegramRuLabel(readiness.status || "blocked"))}`,
      `Оценка готовности: ${Number(readiness.readiness_score || 0)}/100`,
      "",
      blockers ? `<b>Причины блокировки</b>\n${escapeHtml(blockers)}` : "Причины блокировки не возвращены.",
      "",
      "Публикация не запускалась."
    ].join("\n");
  }
  const preview = result.preview || {};
  const checklist = (preview.checklist_json || []).map((item) => `${item.passed ? "ДА" : "НЕТ"} ${item.item}`).join("\n");
  const warnings = (preview.risk_warnings_json || []).map((item) => `- ${item.message}`).join("\n");
  return [
    "<b>Предпросмотр перед публикацией</b>",
    "",
    `<b>${escapeHtml(result.draft?.title || preview.package_id || "")}</b>`,
    `ID пакета: ${escapeHtml(preview.package_id || "")}`,
    `Время: ${escapeHtml(preview.scheduled_time || "")}`,
    `Оценка безопасности: ${Number(preview.safety_score || 0)}/100`,
    `Редакционная оценка: ${Number(preview.editorial_score || 0)}/100`,
    `Оценка готовности: ${Number(preview.readiness_score || 0)}/100`,
    "",
    "<b>Текст для Facebook</b>",
    escapeHtml(shortText(preview.post_text || "", 1200)),
    "",
    "<b>Изображение и промпт</b>",
    escapeHtml(shortText(result.image_prompt?.prompt || preview.image_prompt_id || "отсутствуют", 800)),
    "",
    "<b>Ожидаемая реакция аудитории</b>",
    escapeHtml(preview.expected_reaction || ""),
    "",
    warnings ? `<b>Предупреждения о рисках</b>\n${escapeHtml(warnings)}` : "<b>Предупреждения о рисках</b>\nНет.",
    "",
    checklist ? `<b>Итоговая проверка</b>\n${escapeHtml(checklist)}` : "",
    "",
    "Публикация не выполнялась. Разрешения на запись в Facebook не используются."
  ].join("\n");
}

async function telegramPrepublishPreview(chatId, numberText = "1") {
  const result = await createPrepublishPreviewForPackage(numberText || "1");
  return sendTelegramLongMessage(chatId, telegramPrepublishPreviewText(result), mainTelegramKeyboard());
}

async function telegramPrepublishPreviews(chatId) {
  const previews = latestPrepublishPreviews(10);
  if (!previews.length) return sendTelegramMessage(chatId, "Предпросмотров пока нет. Используйте /предпросмотр 1 для готового пакета.", mainTelegramKeyboard());
  const text = previews.map((preview, index) => [
    `${index + 1}. <b>${escapeHtml(preview.package_id)}</b>`,
    `время: ${escapeHtml(preview.scheduled_time || "отсутствует")}`,
    `оценки: безопасность ${Number(preview.safety_score || 0)} / редактура ${Number(preview.editorial_score || 0)} / готовность ${Number(preview.readiness_score || 0)}`,
    `реакция: ${escapeHtml(shortText(preview.expected_reaction || "", 140))}`
  ].join("\n")).join("\n\n");
  return sendTelegramLongMessage(chatId, `<b>Предпросмотры перед публикацией</b>\n\n${text}\n\nПубликация не включена.`, mainTelegramKeyboard());
}

async function telegramDrafts(chatId) {
  const drafts = latestGeneratedDrafts(10);
  if (!drafts.length) return sendTelegramMessage(chatId, "Черновиков пока нет. Сначала используйте /создать измена 3.", mainTelegramKeyboard());
  const text = drafts.map((draft, index) => [
    `${index + 1}. <b>${escapeHtml(draft.title)}</b>`,
    `категория: ${escapeHtml(telegramRuLabel(draft.category || ""))}`,
    `эмоция: ${escapeHtml(telegramRuLabel(draft.emotion || ""))}`,
    `оценка: ${Number(draft.viral_prediction_score || 0)}/100`,
    `статус: ${escapeHtml(telegramRuLabel(draft.status || "needs_approval"))}`
  ].join("\n")).join("\n\n");
  return sendTelegramMessage(chatId, `<b>Черновики историй</b>\n\n${text}\n\n/черновик 1 — полный текст\n/approve 1 — одобрить черновик\n/reject 1 — отклонить черновик\n\nАвтопубликации нет.`, mainTelegramKeyboard());
}

async function telegramDraftDetails(chatId, numberText) {
  const draft = generatedDraftByNumber(numberText);
  if (!draft) return sendTelegramMessage(chatId, "Черновик не найден. Используйте /черновики, чтобы увидеть номера 1-10.", mainTelegramKeyboard());
  const header = [
    `<b>Черновик ${escapeHtml(numberText)}</b>`,
    "",
    `<b>${escapeHtml(draft.title)}</b>`,
    `категория: ${escapeHtml(telegramRuLabel(draft.category || ""))}`,
    `эмоция: ${escapeHtml(telegramRuLabel(draft.emotion || ""))}`,
    `знаков: ${String(draft.full_story || "").length}`,
    `статус: ${escapeHtml(telegramRuLabel(draft.status || "needs_approval"))}`,
    "",
    "<b>Полная история</b>",
    escapeHtml(draft.full_story || ""),
    "",
    ...(draft.story_quality?.editor_notes || []).map(note => escapeHtml(note)),
    draft.story_quality?.archive?.facebook
      ? `Сверено с публикациями Facebook: ${draft.story_quality.archive.facebook}.`
      : "Для сравнения нет загруженных публикаций Facebook.",
    "",
    "Нужна проверка. Используйте /одобрить 1 или /отклонить 1. Автопубликации нет."
  ].join("\n");
  return sendTelegramLongMessage(chatId, header, mainTelegramKeyboard());
}

async function telegramExportFullStory(chatId, ref = "1", excerpt = false) {
  if (!process.env.CHAT_ID || String(chatId) !== String(process.env.CHAT_ID)) {
    return sendTelegramMessage(chatId, "Выгрузка доступна только владельцу.");
  }
  const draft = generatedDraftByRef(ref);
  if (!draft) return sendTelegramMessage(chatId, "История не найдена. Номера есть в /черновики.", mainTelegramKeyboard());
  if (draft.status !== "approved") {
    return sendTelegramMessage(chatId, "Здесь можно забрать только одобренную историю. Сначала прочитайте черновик и одобрите его.", mainTelegramKeyboard());
  }
  if (!draft.story_quality?.ready) {
    return sendTelegramMessage(chatId, "История не прошла проверку текста. Для публикации выберите другую или доработайте эту.", mainTelegramKeyboard());
  }
  const safety = latestContentSafetyReviewForDraft(draft.id);
  if (draft.story_quality && safety?.recommendation !== "safe") {
    return sendTelegramMessage(chatId, "История не прошла проверку безопасности и оригинальности. Выберите другой черновик.", mainTelegramKeyboard());
  }
  if (!readyForCopy(draft)) {
    return sendTelegramMessage(chatId, "Проверка перед выгрузкой выявила изменения или совпадение с архивом. Повторите проверку текста.", mainTelegramKeyboard());
  }
  const complete = String(draft.full_story || "").trim();
  const story = excerpt ? facebookExcerpt(complete) : complete;
  if (excerpt && !story) return sendTelegramMessage(chatId, "Не нашёл подходящей границы между абзацами. Доступен полный текст.");
  const title = String(draft.title || "").trim();
  if (!story) return sendTelegramMessage(chatId, "У этой истории нет полного текста.", mainTelegramKeyboard());
  const alreadyHasTitle = title && story.split(/\r?\n/, 1)[0].trim() === title;
  const text = title && !alreadyHasTitle ? `${title}\n\n${story}` : story;
  let result;
  if (text.length <= 4096) {
    result = await telegramApi("sendMessage", { chat_id: chatId, text, link_preview_options: { is_disabled: true } });
  } else {
    const form = new FormData();
    form.append("chat_id", String(chatId));
    form.append("document", new Blob([text], { type: "text/plain;charset=utf-8" }), excerpt ? "story-excerpt.txt" : "story-for-facebook.txt");
    result = await telegramApi("sendDocument", form, true);
  }
  if (!result?.ok) return sendTelegramMessage(chatId, "Telegram не принял текст. Попробуйте ещё раз.", mainTelegramKeyboard());
  return result;
}

async function telegramApproveCommand(chatId, id) {
  if (!id) return telegramDrafts(chatId);
  if (/^\d+$/.test(String(id))) {
    const selected = generatedDraftByNumber(id);
    if (selected && !selected.story_quality?.ready) {
      return sendTelegramMessage(chatId, "Этот черновик не прошёл проверку текста. Доработайте его или выберите другую историю.", mainTelegramKeyboard());
    }
    if (selected?.story_quality && latestContentSafetyReviewForDraft(selected.id)?.recommendation !== "safe") {
      return sendTelegramMessage(chatId, "Черновик не прошёл проверку безопасности и оригинальности.", mainTelegramKeyboard());
    }
    if (selected && !readyForCopy(selected)) return sendTelegramMessage(chatId, "В тексте есть изменения или совпадение с архивом. Одобрение остановлено.");
    const draft = await updateGeneratedDraftStatusByNumber(id, "approved");
    return sendTelegramMessage(chatId, draft ? `Черновик ${id} одобрен: ${escapeHtml(draft.title)}\nМатериал не опубликован.` : "Черновик не найден. Используйте /черновики, чтобы увидеть номера 1-10.", draft ? {
      inline_keyboard: [[{ text: "📋 Забрать полный текст", callback_data: `copy_story:${draft.id}` }],
        [{ text: "Отрывок без ссылки", callback_data: `excerpt:${draft.id}` }]]
    } : mainTelegramKeyboard());
  }
  const result = setStoryStatusFromTelegram(id, "approve");
  return sendTelegramMessage(chatId, result ? `✅ Одобрено: ${escapeHtml(result.title)}\nСтатус: ${escapeHtml(telegramRuLabel(result.status))}\n\nАвтоматической публикации не было.` : "История не найдена.", mainTelegramKeyboard());
}

async function telegramRejectCommand(chatId, id) {
  if (!id) return telegramDrafts(chatId);
  if (/^\d+$/.test(String(id))) {
    const draft = await updateGeneratedDraftStatusByNumber(id, "rejected");
    return sendTelegramMessage(chatId, draft ? `Черновик ${id} отклонён: ${escapeHtml(draft.title)}\nСтатус: ${escapeHtml(telegramRuLabel(draft.status))}\n\nНичего не удалено и не опубликовано.` : "Черновик не найден. Используйте /черновики, чтобы увидеть номера 1-10.", mainTelegramKeyboard());
  }
  const result = setStoryStatusFromTelegram(id, "reject");
  return sendTelegramMessage(chatId, result ? `❌ Отклонено: ${escapeHtml(result.title)}\nСтатус: ${escapeHtml(telegramRuLabel(result.status))}\n\nНичего не удалено и не опубликовано.` : "История не найдена.", mainTelegramKeyboard());
}

async function telegramSettings(chatId) {
  const fb = facebookConfigStatus();
  const tg = telegramConfigStatus();
  return sendTelegramMessage(chatId, `⚙ <b>Настройки</b>\n\nFacebook API: ${fb.configured ? "✅" : "⏳"}\nTelegram: ${tg.configured ? "✅" : "⏳"}\nPostgreSQL: ${pgPool ? "✅" : "резервный режим JSON"}\n\nСекреты хранятся только локально в .env или в переменных окружения.`, mainTelegramKeyboard());
}

function telegramBrainStatsText(recommendations = buildProjectBrainV2Recommendations()) {
  const topEmotions = recommendations.best_emotions.length
    ? recommendations.best_emotions.slice(0, 3).map((item, index) => `${index + 1}. ${escapeHtml(telegramRuLabel(item.name))} — оценка ${item.avg_score}`).join("\n")
    : "Пока недостаточно данных.";
  const topHooks = recommendations.best_hook_types.length
    ? recommendations.best_hook_types.slice(0, 3).map((item, index) => `${index + 1}. ${escapeHtml(telegramRuLabel(item.name))} — оценка ${item.avg_score}`).join("\n")
    : "Пока недостаточно данных.";
  const avoid = recommendations.avoid_topics.length
    ? recommendations.avoid_topics.slice(0, 4).map((item) => `• ${escapeHtml(telegramRuLabel(item.name))} — слабая оценка ${item.avg_score}`).join("\n")
    : "Пока нет слабых тем. Продолжайте собирать данные.";
  const next = recommendations.suggested_next_story_type || {};
  return [
    "🧠 <b>Мозг проекта v2</b>",
    "",
    `Структурных профилей историй: ${recommendations.dna_count}`,
    `Уверенность анализа: ${recommendations.confidence_score}%`,
    "",
    "<b>Топ эмоции</b>",
    topEmotions,
    "",
    "<b>Лучшие варианты начала истории</b>",
    topHooks,
    "",
    "<b>Следующая рекомендованная история</b>",
    `Тема: ${escapeHtml(telegramRuLabel(next.theme || "family conflict"))}`,
    `Эмоция: ${escapeHtml(telegramRuLabel(next.emotion || "hope"))}`,
    `Начало: ${escapeHtml(telegramRuLabel(next.hook_type || "hidden truth hook"))}`,
    `Конфликт: ${escapeHtml(telegramRuLabel(next.conflict_type || "family moral conflict"))}`,
    `Длина: ${escapeHtml(next.story_length === "medium" ? "средняя" : telegramRuLabel(next.story_length || "medium"))}`,
    "",
    "<b>Что избегать</b>",
    avoid,
    "",
    escapeHtml(recommendations.dna_count
      ? `Рекомендация основана на ${recommendations.dna_count} структурных профилях историй. Система учитывает накопленные темы, эмоции, варианты начала и конфликты.`
      : "Данных пока недостаточно. Сначала загрузите публикации Facebook, создайте истории или выполните исследование идей."),
    "",
    "Безопасность: полные чужие тексты не сохраняются. Публикации нет."
  ].join("\n");
}

async function telegramBrain(chatId, args = []) {
  const mode = String(args[0] || "").toLowerCase();
  if (mode === "обновить" || mode === "refresh") {
    const result = await refreshProjectBrainV2Expansion();
    return sendTelegramLongMessage(chatId, [
      "🧠 <b>Мозг проекта v2 обновлён</b>",
      "",
      `Импортировано из Facebook: ${result.facebook_imported}`,
      `Импортировано созданных историй: ${result.generated_imported}`,
      `Импортировано исследований: ${result.research_imported}`,
      `Структурных профилей историй: ${result.story_dna_count}`,
      `Уверенность анализа: ${result.confidence_score}%`,
      "",
      telegramBrainStatsText(result.recommendations)
    ].join("\n"), mainTelegramKeyboard());
  }
  return sendTelegramLongMessage(chatId, telegramBrainStatsText(), mainTelegramKeyboard());
}

async function telegramBrainRecommendations(chatId) {
  return sendTelegramLongMessage(chatId, telegramBrainStatsText(buildProjectBrainV2Recommendations()), mainTelegramKeyboard());
}

function telegramStyleBrainStatsText(recommendations = buildStyleBrainRecommendations(readStyleBrainProfiles())) {
  const stats = recommendations.statistics || buildStyleBrainStatistics(readStyleBrainProfiles());
  const makeHuman = recommendations.how_to_make_stories_more_human
    .slice(0, 4)
    .map((item) => `• ${telegramRuLabel(item)}`)
    .join("\n");
  const avoid = recommendations.words_structures_to_avoid
    .slice(0, 5)
    .map((item) => `• ${telegramRuLabel(item)}`)
    .join("\n");
  return [
    "✍️ <b>Анализ стиля v1</b>",
    "",
    `Профилей: ${stats.profiles_count}`,
    `Сила начала: ${stats.hook_strength}%`,
    `Эмоциональная интенсивность: ${stats.emotional_intensity}%`,
    `Доля диалогов: ${stats.dialogue_density}%`,
    `Риск скучного текста: ${stats.boring_risk}%`,
    `Естественность: ${stats.human_realism_score}%`,
    "",
    "<b>Рекомендации</b>",
    `Вступление: ${escapeHtml(telegramRuLabel(recommendations.ideal_opening_style))}`,
    `Начало: ${escapeHtml(telegramRuLabel(recommendations.ideal_hook_type))}`,
    `Диалоги: ${escapeHtml(telegramRuLabel(recommendations.ideal_dialogue_density))}`,
    `Ритм абзацев: ${escapeHtml(telegramRuLabel(recommendations.paragraph_rhythm))}`,
    "",
    "<b>Сделать живее</b>",
    escapeHtml(makeHuman),
    "",
    "<b>Избегать</b>",
    escapeHtml(avoid),
    "",
    "Безопасность: анализ стиля хранит только структурные сигналы и ничего не публикует."
  ].join("\n");
}

async function telegramStyleBrain(chatId, args = []) {
  const mode = String(args[0] || "").toLowerCase();
  if (mode === "обновить" || mode === "refresh" || mode === "update") {
    const result = await refreshStyleBrainV1();
    return sendTelegramLongMessage(chatId, [
      "✍️ <b>Анализ стиля обновлён</b>",
      "",
      `Проанализировано: ${result.analyzed}`,
      `Профилей: ${result.profiles_count}`,
      "",
      telegramStyleBrainStatsText(result.recommendations)
    ].join("\n"), mainTelegramKeyboard());
  }
  return sendTelegramLongMessage(chatId, telegramStyleBrainStatsText(), mainTelegramKeyboard());
}

async function telegramStyleBrainRecommendations(chatId) {
  return sendTelegramLongMessage(chatId, telegramStyleBrainStatsText(buildStyleBrainRecommendations(readStyleBrainProfiles())), mainTelegramKeyboard());
}

function telegramEmotionEngineText(recommendations = buildEmotionEngineRecommendations(readEmotionTimelines())) {
  const stats = recommendations.statistics || buildEmotionEngineStatistics(readEmotionTimelines());
  const curve = recommendations.best_emotional_curve.join(" -> ");
  const avoid = recommendations.emotions_to_avoid_repeating
    .slice(0, 5)
    .map((item) => `• ${telegramRuLabel(item)}`)
    .join("\n");
  const tips = [
    "• начать с любопытства или спокойствия, а не с объяснения",
    "• усиливать напряжение каждые 2-3 абзаца через конкретные бытовые детали",
    "• поместить самый сильный момент примерно на 65-75% истории",
    "• после пика дать читателю живую сцену эмоционального восстановления",
    `• завершить эмоцией «${telegramRuLabel(recommendations.best_ending_emotion)}», а не только нравоучением`
  ].join("\n");
  const rhythm = String(recommendations.recommended_story_rhythm || "").startsWith("fast hook")
    ? `быстрое начало → раннее напряжение → резкий пик на ${recommendations.ideal_peak_position} → тёплое восстановление`
    : `медленное любопытство → растущее напряжение → эмоциональный пик на ${recommendations.ideal_peak_position} → удовлетворяющий финал`;
  return [
    "💓 <b>Анализ эмоциональной кривой v1</b>",
    "",
    `Эмоциональных шкал: ${stats.timelines_count}`,
    `Средняя позиция пика: ${stats.average_peak_position}%`,
    `Удовлетворённость финалом: ${stats.average_ending_satisfaction}%`,
    `Эмоциональное восстановление читателя: ${stats.average_reader_recovery}%`,
    `Изменчивость эмоций: ${stats.average_volatility}%`,
    "",
    "<b>Рекомендации</b>",
    `Лучшая кривая: ${escapeHtml(curve.split(" -> ").map(telegramRuLabel).join(" → "))}`,
    `Идеальный пик: ${escapeHtml(telegramRuLabel(recommendations.ideal_peak_position))}`,
    `Лучшая эмоция финала: ${escapeHtml(telegramRuLabel(recommendations.best_ending_emotion))}`,
    `Ритм: ${escapeHtml(rhythm)}`,
    "",
    "<b>Как усилить следующую историю</b>",
    escapeHtml(tips),
    "",
    "<b>Не повторять слишком часто</b>",
    escapeHtml(avoid),
    "",
    "Безопасность: сохраняются только эмоциональные сигналы. Публикации нет."
  ].join("\n");
}

async function telegramEmotionEngine(chatId, args = []) {
  const mode = String(args[0] || "").toLowerCase();
  if (mode === "обновить" || mode === "refresh" || mode === "update") {
    const result = await refreshEmotionEngineV1();
    return sendTelegramLongMessage(chatId, [
      "💓 <b>Анализ эмоциональной кривой обновлён</b>",
      "",
      `Проанализировано: ${result.analyzed}`,
      `Эмоциональных шкал: ${result.timelines_count}`,
      "",
      telegramEmotionEngineText(result.recommendations)
    ].join("\n"), mainTelegramKeyboard());
  }
  if (mode === "рекомендации" || mode === "recommendations") {
    return telegramEmotionRecommendations(chatId);
  }
  return sendTelegramLongMessage(chatId, telegramEmotionEngineText(), mainTelegramKeyboard());
}

async function telegramEmotionRecommendations(chatId) {
  return sendTelegramLongMessage(chatId, telegramEmotionEngineText(buildEmotionEngineRecommendations(readEmotionTimelines())), mainTelegramKeyboard());
}

function telegramContentSafetyReviewText(resultOrReview = {}) {
  const review = resultOrReview.review || resultOrReview;
  if (!review?.id) return "Проверка безопасности не найдена.";
  const issues = (review.issues_json || [])
    .slice(0, 8)
    .map((item) => `• ${item.message || item}`)
    .join("\n") || "Критичных замечаний нет.";
  const suggestions = (review.suggestions_json || [])
    .slice(0, 8)
    .map((item) => `• ${item.message || item}`)
    .join("\n") || "Можно оставить как есть после ручной проверки.";
  return [
    "🛡 <b>Проверка безопасности</b>",
    "",
    `Оценка безопасности: ${Number(review.safety_score || 0)}/100`,
    `Оценка оригинальности: ${Number(review.originality_score || 0)}/100`,
    `Риск для Facebook: ${escapeHtml(telegramRuLabel(review.facebook_risk || "low"))}`,
    `Риск качества: ${escapeHtml(telegramRuLabel(review.quality_risk || "low"))}`,
    `Риск нарушения правил: ${escapeHtml(telegramRuLabel(review.policy_risk || "low"))}`,
    `Рекомендация: ${escapeHtml(telegramRuLabel(review.recommendation || "needs_edit"))}`,
    "",
    "<b>Замечания</b>",
    escapeHtml(issues),
    "",
    "<b>Предложения</b>",
    escapeHtml(suggestions),
    "",
    "Публикация не запускается. Запись в Facebook отключена."
  ].join("\n");
}

async function telegramCheckDraftSafety(chatId, numberText = "1") {
  const result = await checkContentSafetyDraft(numberText || "1");
  if (!result.ok) return sendTelegramMessage(chatId, escapeHtml(result.message || "Черновик не найден."), mainTelegramKeyboard());
  return sendTelegramLongMessage(chatId, telegramContentSafetyReviewText(result), mainTelegramKeyboard());
}

async function telegramCheckPackageSafety(chatId, numberText = "1") {
  const result = await checkContentSafetyPackage(numberText || "1");
  if (!result.ok) return sendTelegramMessage(chatId, escapeHtml(result.message || "Пакет не найден."), mainTelegramKeyboard());
  return sendTelegramLongMessage(chatId, telegramContentSafetyReviewText(result), mainTelegramKeyboard());
}

async function telegramContentSafetyStatus(chatId) {
  const data = buildContentSafetyDashboardData();
  const latest = data.latest_reviews.slice(0, 5).map((item, index) =>
    `${index + 1}. безопасность ${item.safety_score}/100, оригинальность ${item.originality_score}/100, ${telegramRuLabel(item.recommendation)}`
  ).join("\n") || "Проверок пока нет.";
  return sendTelegramLongMessage(chatId, [
    "🛡 <b>Проверка безопасности</b>",
    "",
    `Всего проверок: ${data.reviews_count}`,
    `Средняя оценка безопасности: ${data.average_safety_score}/100`,
    `Черновики высокого риска: ${data.high_risk_drafts.length}`,
    `Требуют правок: ${data.needs_edit_drafts.length}`,
    `Безопасные пакеты: ${data.safe_packages.length}`,
    "",
    "<b>Последние проверки</b>",
    escapeHtml(latest),
    "",
    "/проверить_черновик 1 — проверить черновик",
    "/проверить_пакет 1 — проверить пакет",
    "",
    "Публикации нет. Проверка безопасности блокирует готовность при наличии риска."
  ].join("\n"), mainTelegramKeyboard());
}

function telegramEditorialReviewText(resultOrReview = {}, full = false) {
  const review = resultOrReview.review || resultOrReview;
  const draft = resultOrReview.draft || readGeneratedStories().find((item) => item.id === review.draft_id) || {};
  const strengths = (review.strengths_json || []).slice(0, full ? 10 : 4).map((item) => `• ${item}`).join("\n") || "• Сильные стороны пока не сохранены.";
  const weaknesses = (review.weaknesses_json || []).slice(0, full ? 10 : 4).map((item) => `• ${item}`).join("\n") || "• Замечания пока не сохранены.";
  const plan = (review.improvement_plan_json || []).slice(0, full ? 10 : 5).map((item) => `• ${item}`).join("\n") || "• План улучшения пока не сохранён.";
  const metrics = [
    `Сила начала: ${Number(review.hook_score || 0)}/100`,
    `Качество вступления: ${Number(review.opening_score || 0)}/100`,
    `Эмоциональное развитие: ${Number(review.emotion_score || 0)}/100`,
    `Диалоги: ${Number(review.dialogue_score || 0)}/100`,
    `Ритм: ${Number(review.rhythm_score || 0)}/100`,
    `Поворот: ${Number(review.twist_score || 0)}/100`,
    `Сила финала: ${Number(review.ending_score || 0)}/100`,
    `Человечность: ${Number(review.human_score || 0)}/100`,
    `Читаемость для Facebook: ${Number(review.facebook_score || 0)}/100`,
    `Оригинальность: ${Number(review.originality_score || 0)}/100`
  ].join("\n");
  return [
    "<b>Редакционная коллегия</b>",
    "",
    `<b>${escapeHtml(draft.title || "Созданная история")}</b>`,
    `Редакционная оценка: ${Number(review.editorial_score || 0)}/100`,
    `Прогноз удержания читателя: ${Number(review.reader_retention_prediction || 0)}/100`,
    `Прогноз комментариев: ${Number(review.comment_prediction || 0)}/100`,
    `Прогноз репостов: ${Number(review.share_prediction || 0)}/100`,
    `Готовность материала: ${escapeHtml(telegramRuLabel(review.publication_readiness || "needs_edit"))}`,
    "",
    "<b>Оценки</b>",
    escapeHtml(metrics),
    "",
    "<b>Что удалось</b>",
    escapeHtml(strengths),
    "",
    "<b>Что нужно улучшить</b>",
    escapeHtml(weaknesses),
    "",
    "<b>План улучшения</b>",
    escapeHtml(plan),
    "",
    "Оригинальный черновик не изменён. Публикация отключена. Проверка безопасности обязательна."
  ].join("\n");
}

async function telegramLatestEditorialReview(chatId) {
  await refreshEditorialReviewsFromDatabase();
  const review = latestEditorialReviews(1)[0];
  if (!review) {
    return sendTelegramMessage(chatId, "Редакторских отчётов пока нет. Запусти /проверить_историю 1 или создай новый черновик.", mainTelegramKeyboard());
  }
  return sendTelegramLongMessage(chatId, telegramEditorialReviewText(review, false), mainTelegramKeyboard());
}

async function telegramRunEditorialReview(chatId, numberText = "1") {
  const result = await createEditorialReviewForDraft(numberText || "1");
  if (!result.ok) return sendTelegramMessage(chatId, escapeHtml(result.message || "Черновик не найден."), mainTelegramKeyboard());
  return sendTelegramLongMessage(chatId, telegramEditorialReviewText(result, true), mainTelegramKeyboard());
}

async function telegramEditorialReport(chatId, numberText = "1") {
  await refreshEditorialReviewsFromDatabase();
  const draft = generatedDraftByRef(numberText || "1");
  let review = draft ? latestEditorialReviewForDraft(draft.id) : editorialReviewByNumber(numberText || "1");
  let result = null;
  if (!review && draft) {
    result = await createEditorialReviewForDraft(draft.id, { draft });
    review = result.review;
  }
  if (!review) {
    return sendTelegramMessage(chatId, "Редакторский отчёт не найден. Используй /проверить_историю 1.", mainTelegramKeyboard());
  }
  return sendTelegramLongMessage(chatId, telegramEditorialReviewText(result || review, true), mainTelegramKeyboard());
}

async function telegramImproveDraft(chatId, numberText = "1") {
  const result = await rewriteDraftFromEditorialReview(numberText || "1", "", { language: "ru" });
  if (!result.ok) return sendTelegramMessage(chatId, escapeHtml(result.message || "Черновик не найден."), mainTelegramKeyboard());
  const improved = result.improved_draft || {};
  const review = result.editorial_review || {};
  const safety = result.content_safety_review || {};
  const text = [
    "<b>Редактор текста</b>",
    "",
    `<b>${escapeHtml(improved.title || "Улучшенный черновик")}</b>`,
    `Версия: ${Number(improved.revision_number || 0)}`,
    `Оценка до: ${Number(result.score_before || 0)}/100`,
    `Оценка после: ${Number(result.score_after || 0) || "ожидается"}/100`,
    `Ожидаемая оценка: ${Number(result.expected_editorial_score || 0)}/100`,
    `Готовность: ${escapeHtml(telegramRuLabel(review.publication_readiness || "pending"))}`,
    `Безопасность: ${escapeHtml(telegramRuLabel(safety.recommendation || "pending"))}`,
    `Статус: ${escapeHtml(telegramRuLabel(improved.status || "needs_approval"))}`,
    "",
    "<b>Новое начало</b>",
    escapeHtml(shortText(improved.hook || "", 700)),
    "",
    "/версии 1 — показать цепочку версий",
    "/сравнить 1 2 — сравнить две версии",
    "",
    "Оригинал не изменён. Публикация отключена."
  ].join("\n");
  return sendTelegramLongMessage(chatId, text, mainTelegramKeyboard());
}

async function telegramImproveToReady(chatId, numberText = "1") {
  const result = await improveDraftToReady(numberText || "1");
  if (!result.ok) return sendTelegramMessage(chatId, "Черновик не найден.", mainTelegramKeyboard());
  const finalDraft = result.final_draft || {};
  const firstScore = result.first_pass ? Number(result.first_pass.editorial_review?.editorial_score || 0) : null;
  const finalScore = Number(result.final_editorial_score || 0);
  const finalSafety = result.final_safety_recommendation || "pending";
  const text = [
    "<b>Дополнительная редакционная проверка</b>",
    "",
    `<b>${escapeHtml(finalDraft.title || "Улучшенный черновик")}</b>`,
    `Уже был готов: ${result.already_ready ? "да" : "нет"}`,
    `Первый проход: ${firstScore === null ? "не требовался" : `${firstScore}/100`}`,
    `Использован второй проход: ${result.second_pass_used ? "да" : "нет"}`,
    `Итоговая оценка: ${finalScore}/100`,
    `Безопасность: ${escapeHtml(telegramRuLabel(finalSafety))}`,
    `Достигнут порог 75: ${result.reached_ready ? "да" : "требуются правки"}`,
    `Тип версии: ${escapeHtml(telegramRuLabel(finalDraft.revision_type || "editorial_rewrite"))}`,
    `Статус: ${escapeHtml(telegramRuLabel(finalDraft.status || "needs_approval"))}`,
    "",
    "<b>Начало истории</b>",
    escapeHtml(shortText(finalDraft.hook || "", 700)),
    "",
    "/готовность 1 — состояние готовности",
    "/версии 1 — цепочка версий",
    "",
    "Оригинал сохранён. Проверка безопасности не обходилась. Публикация отключена."
  ].join("\n");
  return sendTelegramLongMessage(chatId, text, mainTelegramKeyboard());
}

async function telegramDraftReadiness(chatId, numberText = "1") {
  const result = await editorialReadinessStatus(numberText || "1");
  if (!result.ok) return sendTelegramMessage(chatId, "Черновик не найден.", mainTelegramKeyboard());
  const rows = result.versions.slice(-5).map((item, index) => [
    `${index + 1}. <b>${escapeHtml(shortText(item.title || item.id, 60))}</b>`,
    `тип: ${escapeHtml(telegramRuLabel(item.revision_type || "original"))}`,
    `оценка: ${Number(item.editorial_score || 0)}/100`,
    `безопасность: ${escapeHtml(telegramRuLabel(item.safety_recommendation || "pending"))}`,
    `второй проход: ${item.second_pass_used ? "да" : "нет"}`,
    `статус: ${escapeHtml(telegramRuLabel(item.status || ""))}`
  ].join("\n")).join("\n\n");
  const text = [
    "<b>Редакционная готовность черновика</b>",
    "",
    `Достигнут порог 75: ${result.reached_ready ? "да" : "нет"}`,
    `Использован второй проход: ${result.second_pass_used ? "да" : "нет"}`,
    `Лучшая оценка: ${Number(result.best?.editorial_score || 0)}/100`,
    `Лучшая оценка безопасности: ${escapeHtml(telegramRuLabel(result.best?.safety_recommendation || "pending"))}`,
    "",
    rows,
    "",
    "Публикация отключена. Это только редакционная оценка готовности."
  ].join("\n");
  return sendTelegramLongMessage(chatId, text, mainTelegramKeyboard());
}

async function telegramDraftVersions(chatId, numberText = "1") {
  await refreshGeneratedStoriesFromDatabase();
  const versions = await editorialRevisionChainAsync(numberText || "1");
  if (!versions.length) return sendTelegramMessage(chatId, "Версии не найдены. Используй /черновики, чтобы увидеть номера.", mainTelegramKeyboard());
  const text = versions.map((draft, index) => {
    const review = latestEditorialReviewForDraft(draft.id);
    return [
      `${index + 1}. <b>${escapeHtml(draft.title || "")}</b>`,
      `тип: ${escapeHtml(telegramRuLabel(draft.revision_type || "original"))}`,
      `версия: ${Number(draft.revision_number || 0)}`,
      `оценка: ${Number(review?.editorial_score || draft.previous_editorial_score || 0)}/100`,
      `статус: ${escapeHtml(telegramRuLabel(draft.status || ""))}`,
      `id: ${escapeHtml(shortText(draft.id || "", 16))}`
    ].join("\n");
  }).join("\n\n");
  return sendTelegramLongMessage(chatId, `<b>Версии черновика</b>\n\n${text}\n\n/сравнить 1 2 — сравнить два черновика из последних 10.`, mainTelegramKeyboard());
}

async function telegramCompareDrafts(chatId, leftRef = "1", rightRef = "2") {
  await refreshGeneratedStoriesFromDatabase();
  await refreshEditorialReviewsFromDatabase();
  const left = generatedDraftByRef(leftRef);
  const right = generatedDraftByRef(rightRef);
  if (!left || !right) return sendTelegramMessage(chatId, "Не нашёл один из черновиков. Используй /черновики и затем /сравнить 1 2.", mainTelegramKeyboard());
  const leftReview = latestEditorialReviewForDraft(left.id);
  const rightReview = latestEditorialReviewForDraft(right.id);
  const leftText = contentSafetyTextFromDraft(left);
  const rightText = contentSafetyTextFromDraft(right);
  const text = [
    "<b>Сравнение черновиков</b>",
    "",
    `<b>1. ${escapeHtml(left.title || "")}</b>`,
    `оценка: ${Number(leftReview?.editorial_score || 0)}/100`,
    `готовность: ${escapeHtml(telegramRuLabel(leftReview?.publication_readiness || "pending"))}`,
    `длина: ${leftText.length} знаков`,
    `статус: ${escapeHtml(telegramRuLabel(left.status || ""))}`,
    "",
    `<b>2. ${escapeHtml(right.title || "")}</b>`,
    `оценка: ${Number(rightReview?.editorial_score || 0)}/100`,
    `готовность: ${escapeHtml(telegramRuLabel(rightReview?.publication_readiness || "pending"))}`,
    `длина: ${rightText.length} знаков`,
    `статус: ${escapeHtml(telegramRuLabel(right.status || ""))}`,
    "",
    "<b>Начало 1</b>",
    escapeHtml(shortText(left.hook || "", 420)),
    "",
    "<b>Начало 2</b>",
    escapeHtml(shortText(right.hook || "", 420)),
    "",
    `Сходство: ${contentSafetySimilarity(leftText, rightText)}%`,
    "Ничего не опубликовано."
  ].join("\n");
  return sendTelegramLongMessage(chatId, text, mainTelegramKeyboard());
}

async function telegramForceBrainSync(chatId) {
  return telegramBrain(chatId, ["обновить"]);
}

async function legacyTelegramHelp(chatId) {
  return sendTelegramMessage(chatId, `<b>ИИ-редакция историй: команды</b>\n\n/статус — состояние подключений\n/статистика — статистика историй и переходов\n/черновики — черновики на проверке\n/одобрить ID — одобрить историю локально\n/отклонить ID — отклонить историю локально\n/помощь — список команд\n\nОдобрение меняет только редакционный статус. Автоматической публикации нет.`, mainTelegramKeyboard());
}

async function telegramHelp(chatId) {
  return sendTelegramMessage(chatId, [
    "<b>ИИ-редакция историй: команды</b>",
    "",
    "<b>Русский интерфейс</b>",
    "/старт — главное меню",
    "/статус — статус системы",
    "/поиск измена — найти идеи и тренды",
    "/создать рассказ мать и дочь — большой рассказ для читателей 40+",
    "/создать рассказ тёща и зять — один рассказ на 8–20 тысяч знаков",
    "/импорт — укажите в подписи к своему файлу .txt",
    "/отрывок 1 — первая половина до границы абзаца, без ссылки",
    "/создать короткая семья — создать одну историю на 250–400 слов",
    "/создать средняя семья — создать одну историю на 500–750 слов",
    "/текст_для_фейсбука 1 — чистый полный текст после одобрения",
    "/черновики — последние черновики",
    "/черновик 1 — полный текст черновика",
    "/картинка 1 — создать 3 промпта картинки",
    "/картинки — очередь промптов",
    "/одобрить_картинку 1 — одобрить промпт",
    "/сгенерировать_картинку 1 — создать изображение из одобренного промпта",
    "/картинки_готовые — готовые сгенерированные картинки",
    "/одобрить_готовую_картинку 1 — одобрить готовую картинку",
    "/отклонить_готовую_картинку 1 — отклонить готовую картинку",
    "/план — план на завтра",
    "/план неделя — план на 7 дней",
    "/очередь — очередь расписания",
    "/создать_пакет 1 — собрать пакет на проверку",
    "/пакеты — последние пакеты",
    "/пакет 1 — детали пакета",
    "/одобрить_пакет 1 — одобрить пакет без публикации",
    "/отклонить_пакет 1 — отклонить пакет",
    "/готово — одобренные пакеты",
    "/проверить_готовность 1 — финальная проверка пакета",
    "/готовые — пакеты, прошедшие все ворота",
    "/блокеры 1 — что мешает пакету пройти проверку",
    "/предпросмотр 1 — показать, что было бы опубликовано",
    "/предпросмотры — последние предпросмотры",
    "/мозг — состояние Мозга проекта",
    "/мозг обновить — импорт сигналов Facebook, генератора и исследований",
    "/обновить_мозг — принудительная полная синхронизация Мозга проекта",
    "/рекомендации — рекомендации Мозга проекта",
    "/стиль — анализ стиля",
    "/стиль обновить — проанализировать данные Facebook, созданные истории, исследования и одобренные пакеты",
    "/стиль рекомендации — рекомендации по живому стилю",
    "/эмоции — анализ эмоциональной кривой",
    "/эмоции обновить — пересчитать эмоциональные шкалы",
    "/эмоции рекомендации — рекомендации по эмоциональной кривой",
    "/безопасность — состояние проверки безопасности",
    "/проверить_черновик 1 — проверить безопасность и оригинальность",
    "/проверить_пакет 1 — проверить безопасность и оригинальность пакета",
    "/редактор — последний редакторский отчёт",
    "/проверить_историю 1 — запустить редакционную проверку",
    "/отчет 1 — полный редакторский отчёт по черновику",
    "/улучшить 1 — создать улучшенную версию черновика",
    "/версии 1 — показать все версии черновика",
    "/сравнить 1 2 — сравнить два черновика",
    "/помощь — эта справка",
    "",
    "/улучшить_до_готовности 1 — выполнить не более двух редакционных проходов",
    "/готовность 1 — показать редакционную готовность",
    "",
    "<b>Примечание</b>",
    "Старые английские команды сохранены для совместимости, но все ответы и подсказки бота отображаются по-русски.",
    "",
    "Кнопки снизу показывают подсказки для ежедневной работы.",
    "",
    telegramSafetyFooter(),
    "Публикации в Facebook нет."
  ].join("\n"), mainTelegramKeyboard());
}

function telegramCommandList() {
  return [
    { command: "start", description: "Главное меню" },
    { command: "status", description: "Статус системы" },
    { command: "load_posts", description: "Загрузить посты Facebook" },
    { command: "analyze", description: "Анализ постов" },
    { command: "research", description: "Поиск идей" },
    { command: "generate", description: "Создать черновики" },
    { command: "drafts", description: "Черновики" },
    { command: "draft", description: "Открыть черновик" },
    { command: "image", description: "Создать промпты картинки" },
    { command: "images", description: "Очередь промптов" },
    { command: "image_prompt", description: "Полный промпт" },
    { command: "approve_image", description: "Одобрить промпт" },
    { command: "reject_image", description: "Отклонить промпт" },
    { command: "generate_image", description: "Создать изображение из одобренного промпта" },
    { command: "generated_images", description: "Последние созданные изображения" },
    { command: "approve_generated_image", description: "Одобрить созданное изображение" },
    { command: "reject_generated_image", description: "Отклонить созданное изображение" },
    { command: "visual", description: "Создать пять визуальных концепций" },
    { command: "visuals", description: "Последние визуальные концепции" },
    { command: "select_visual", description: "Выбрать визуальную концепцию" },
    { command: "check_visual", description: "Проверить визуальную концепцию" },
    { command: "visual_quality", description: "Последние проверки визуальных концепций" },
    { command: "schedule", description: "План публикаций" },
    { command: "queue", description: "Очередь расписания" },
    { command: "packages", description: "Пакеты публикаций" },
    { command: "package", description: "Детали пакета" },
    { command: "create_package", description: "Создать пакет" },
    { command: "approve_package", description: "Одобрить пакет" },
    { command: "reject_package", description: "Отклонить пакет" },
    { command: "ready", description: "Готово к публикации" },
    { command: "move", description: "Перенести слот" },
    { command: "unschedule", description: "Убрать из расписания" },
    { command: "approve_schedule", description: "Одобрить расписание" },
    { command: "stats", description: "Статистика" },
    { command: "brain", description: "Состояние Мозга проекта" },
    { command: "update_brain", description: "Обновить Мозг проекта" },
    { command: "recommendations", description: "Рекомендации мозга" },
    { command: "style", description: "Анализ стиля" },
    { command: "update_style", description: "Обновить анализ стиля" },
    { command: "style_recommendations", description: "Рекомендации по стилю" },
    { command: "emotions", description: "Анализ эмоциональной кривой" },
    { command: "update_emotions", description: "Обновить эмоциональные данные" },
    { command: "emotion_recommendations", description: "Рекомендации по эмоциям" },
    { command: "safety", description: "Состояние проверки безопасности" },
    { command: "check_draft", description: "Проверить безопасность черновика" },
    { command: "check_package", description: "Проверить безопасность пакета" },
    { command: "editor", description: "Последняя редакционная проверка" },
    { command: "review_story", description: "Проверить историю редактором" },
    { command: "editorial_report", description: "Полный редакционный отчёт" },
    { command: "improve", description: "Создать улучшенную версию" },
    { command: "improve_to_ready", description: "Улучшить историю до готовности" },
    { command: "readiness", description: "Показать редакционную готовность" },
    { command: "check_ready", description: "Проверить готовность пакета" },
    { command: "ready_packages", description: "Пакеты, прошедшие проверку" },
    { command: "blockers", description: "Причины блокировки пакета" },
    { command: "preview", description: "Предпросмотр пакета" },
    { command: "previews", description: "Последние предпросмотры" },
    { command: "versions", description: "Показать версии черновика" },
    { command: "compare", description: "Сравнить два черновика" },
    { command: "approve", description: "Одобрить черновик" },
    { command: "reject", description: "Отклонить черновик" },
    { command: "help", description: "Помощь" }
  ];
}

async function registerTelegramCommands() {
  if (!telegramConfigStatus().configured) return null;
  const commands = telegramCommandList();
  const russian = await telegramApi("setMyCommands", { commands, language_code: "ru" });
  await telegramApi("setMyCommands", { commands });
  return russian;
}

async function configureTelegramProfile() {
  if (!telegramConfigStatus().configured) return { ok: false, configured: false };
  const name = "ИИ-редакция историй";
  const shortDescription = "Русская ИИ-редакция жизненных историй: проверка, аналитика и подготовка материалов.";
  const description = "Личный редакционный центр для жизненных историй. Показывает полный текст, Facebook-фрагмент, первый комментарий, проверки и рекомендации. Публикация возможна только после решения владельца.";
  const results = [];
  for (const payload of [
    ["setMyName", { name }],
    ["setMyName", { name, language_code: "ru" }],
    ["setMyShortDescription", { short_description: shortDescription }],
    ["setMyShortDescription", { short_description: shortDescription, language_code: "ru" }],
    ["setMyDescription", { description }],
    ["setMyDescription", { description, language_code: "ru" }]
  ]) {
    results.push({ method: payload[0], ...(safeTelegramApiResult(await telegramApi(payload[0], payload[1]))) });
  }
  return { ok: results.every((item) => item.ok), results };
}

async function setStoryStatusFromTelegram(id, action) {
  const stories = readStories();
  const story = stories.find((item) => item.id === id);
  if (!story) return null;
  if (action === "approve") {
    story.status = "approved";
    story.ai_assistant_notes = [story.ai_assistant_notes || "", "Telegram: одобрено редактором, автоматической публикации не было."].filter(Boolean).join("\n");
  }
  if (action === "rewrite") {
    story.status = "review";
    story.ai_assistant_notes = [story.ai_assistant_notes || "", "Telegram: запрошены правки, требуется проверка редактором."].filter(Boolean).join("\n");
  }
  if (action === "reject" || action === "delete") {
    story.status = "rejected";
    story.ai_assistant_notes = [story.ai_assistant_notes || "", "Telegram: отклонено, история сохранена для журнала проверки и не опубликована."].filter(Boolean).join("\n");
  }
  story.updated_at = new Date().toISOString();
  await writeStories(stories.map((item) => item.id === id ? story : item));
  return { title: story.title, status: storyTelegramStatus(story) };
}

async function handlePublishingPackageCallback(chatId, data) {
  if (data === "pkg:queue") return telegramPackages(chatId);
  const [, action, packageId] = data.split(":");
  const pkg = readinessPackageByRef(packageId);
  if (!pkg) return sendTelegramMessage(chatId, "Публикационный пакет не найден.", mainTelegramKeyboard());
  if (action === "story") return sendTelegramPackageStory(chatId, pkg, publishingPackageTelegramKeyboard(pkg));
  if (action === "facebook") return sendTelegramLongMessage(chatId, telegramPackageFacebookText(pkg), publishingPackageTelegramKeyboard(pkg));
  if (action === "comment") return sendTelegramMessage(chatId, telegramPackageCommentText(pkg), publishingPackageTelegramKeyboard(pkg));
  if (action === "approve") {
    const updated = await updatePublishingPackageStatus(pkg.id, "approved");
    if (updated?.safety_blocked || updated?.approval_blocked) {
      const blockers = (updated.readiness_blockers || []).map((item) => `• ${item.message}`).join("\n") || "Пакет не прошёл обязательные проверки.";
      return sendTelegramLongMessage(chatId, [
        "<b>Пакет пока нельзя одобрить</b>",
        "",
        escapeHtml(blockers),
        "",
        "Статус оставлен «на редакторской проверке». Материал не опубликован."
      ].join("\n"), publishingPackageTelegramKeyboard(updated));
    }
    return sendTelegramLongMessage(chatId, publishingPackageTelegramCard(updated), publishingPackageTelegramKeyboard(updated));
  }
  if (action === "reject") {
    const updated = await updatePublishingPackageStatus(pkg.id, "rejected");
    return sendTelegramLongMessage(chatId, publishingPackageTelegramCard(updated), publishingPackageTelegramKeyboard(updated));
  }
  if (action === "edit") {
    await updatePublishingPackageStatus(pkg.id, "review");
    return sendTelegramMessage(chatId, [
      "<b>Пакет возвращён на редактирование</b>",
      `Используйте /улучшить ${pkg.draft_id} для новой редакционной версии или откройте черновик в админке.`,
      "Исходная версия сохранена. Ничего не опубликовано."
    ].join("\n"), publishingPackageTelegramKeyboard(pkg));
  }
  if (action === "rewrite") {
    const result = await rewriteDraftFromEditorialReview(pkg.draft_id, "", { language: "ru" });
    if (!result.ok) return sendTelegramMessage(chatId, escapeHtml(result.message || "Не удалось переделать текст."), publishingPackageTelegramKeyboard(pkg));
    const improved = result.improved_draft || {};
    return sendTelegramLongMessage(chatId, [
      "<b>Создана новая редакционная версия</b>",
      "",
      `<b>${escapeHtml(improved.title || "Новая версия")}</b>`,
      `Редакционная оценка: ${Number(result.score_after || 0)}/100`,
      `Безопасность: ${escapeHtml(telegramRuLabel(result.content_safety_review?.recommendation || "pending"))}`,
      `ID нового черновика: ${escapeHtml(improved.id || "")}`,
      "",
      "Исходный текст не перезаписан. Создайте пакет для новой версии после проверки."
    ].join("\n"), mainTelegramKeyboard());
  }
  if (action === "image") {
    const result = await createVisualConceptsForRef(pkg.id);
    return sendTelegramMessage(chatId, result.ok
      ? `Создано визуальных концепций: ${result.concepts.length}. Лучшая: ${escapeHtml(result.image_critic.best_concept_title)}. Используйте /визуалы для выбора.`
      : escapeHtml(result.message || "Не удалось создать визуальные концепции."), publishingPackageTelegramKeyboard(pkg));
  }
  if (action === "time") {
    return sendTelegramMessage(chatId, "Чтобы изменить время, отправьте: /перенести 1 завтра 19:30. Номер слота смотрите в /очередь. Публикация не запускается.", publishingPackageTelegramKeyboard(pkg));
  }
  return sendTelegramMessage(chatId, "Неизвестное действие пакета.", publishingPackageTelegramKeyboard(pkg));
}

async function handleTelegramCallback(callback) {
  const chatId = callback.message.chat.id;
  const data = callback.data || "";
  if (process.env.CHAT_ID && String(chatId) !== String(process.env.CHAT_ID)) {
    await telegramApi("answerCallbackQuery", {
      callback_query_id: callback.id,
      text: "Эта кнопка доступна только владельцу.",
      show_alert: true
    });
    return null;
  }
  await telegramApi("answerCallbackQuery", { callback_query_id: callback.id });
  if (data.startsWith("pkg:")) return handlePublishingPackageCallback(chatId, data);
  if (data.startsWith("excerpt:")) return telegramExportFullStory(chatId, data.slice("excerpt:".length), true);
  if (data.startsWith("copy_story:")) return telegramExportFullStory(chatId, data.slice("copy_story:".length));
  if (data === "menu:start") return telegramStart(chatId);
  if (data === "menu:stories") return telegramStories(chatId);
  if (data === "menu:images") return telegramImageQueueV2(chatId);
  if (data === "menu:audience" || data === "menu:analytics") return telegramAudience(chatId);
  if (data === "menu:competitors") return telegramCompetitors(chatId);
  if (data === "menu:autopilot") return telegramAutopilot(chatId);
  if (data === "menu:settings") return telegramSettings(chatId);
  if (data.startsWith("story:")) return telegramStoryDetails(chatId, data.split(":")[1]);
  if (data.startsWith("image:")) return telegramImageDetails(chatId, data.split(":")[1]);
  if (data.startsWith("approve:") || data.startsWith("rewrite:") || data.startsWith("reject:") || data.startsWith("delete:")) {
    const [action, id] = data.split(":");
    const result = await setStoryStatusFromTelegram(id, action);
    return sendTelegramMessage(chatId, result ? `Готово: ${escapeHtml(result.title)}\nСтатус: ${escapeHtml(result.status)}` : "История не найдена.", mainTelegramKeyboard());
  }
}

function telegramCommandParts(text = "") {
  const parts = String(text || "").trim().split(/\s+/).filter(Boolean);
  const raw = (parts[0] || "").toLowerCase();
  return {
    command: raw.replace(/@[\w_]+$/, ""),
    args: parts.slice(1)
  };
}

async function claimTelegramUpdate(update = {}) {
  const updateId = Number(update.update_id);
  if (!Number.isFinite(updateId)) return { claimed: true, update_id: null };
  const eventType = update.callback_query ? "callback_query" : update.message ? "message" : "other";
  if (pgPool) {
    const result = await pgPool.query(
      `insert into telegram_updates (update_id, event_type, status, error_message, processed_at)
       values ($1,$2,'processing','',now())
       on conflict (update_id) do nothing
       returning update_id`,
      [updateId, eventType]
    );
    return { claimed: result.rowCount === 1, update_id: updateId };
  }
  const existing = readTelegramUpdates().some((item) => Number(item.update_id) === updateId);
  if (existing) return { claimed: false, update_id: updateId };
  await writeTelegramUpdates([{
    update_id: updateId,
    event_type: eventType,
    status: "processing",
    error_message: "",
    processed_at: new Date().toISOString()
  }, ...readTelegramUpdates()].slice(0, 500));
  return { claimed: true, update_id: updateId };
}

async function completeTelegramUpdate(updateId, status = "processed", errorMessage = "") {
  if (!Number.isFinite(Number(updateId))) return;
  const current = readTelegramUpdates().find((item) => Number(item.update_id) === Number(updateId)) || {};
  const item = {
    ...current,
    update_id: Number(updateId),
    status,
    error_message: shortText(errorMessage, 500),
    processed_at: new Date().toISOString()
  };
  storageCache.telegramUpdates = [
    item,
    ...readTelegramUpdates().filter((entry) => Number(entry.update_id) !== Number(updateId))
  ].slice(0, 500);
  writeJsonBackup(TELEGRAM_UPDATES_FILE, storageCache.telegramUpdates);
  await persistTelegramUpdates([item]);
}

async function handleTelegramUpdate(update = {}, { trustedSource = false } = {}) {
  const claim = await claimTelegramUpdate(update);
  if (!claim.claimed) {
    return {
      ok: true,
      duplicate: true,
      update_id: claim.update_id,
      handled: false
    };
  }
  try {
    const chat = update.message?.chat || update.callback_query?.message?.chat;
    if (chat && process.env.CHAT_ID && String(chat.id) === String(process.env.CHAT_ID)) {
      await refreshStoryArchive();
    }
    if (update.message) await handleTelegramMessage(update.message, { trustedSource });
    if (update.callback_query) await handleTelegramCallback(update.callback_query);
    await completeTelegramUpdate(claim.update_id, "processed");
    return {
      ok: true,
      duplicate: false,
      update_id: claim.update_id,
      handled: Boolean(update.message || update.callback_query)
    };
  } catch (error) {
    await completeTelegramUpdate(claim.update_id, "failed", error.message || "telegram_update_failed");
    throw error;
  }
}

async function handleTelegramMessage(message, { trustedSource = false } = {}) {
  const chatId = message.chat.id;
  const text = (message.text || "").trim();
  const { command, args } = telegramCommandParts(text);
  if (process.env.CHAT_ID && String(chatId) !== String(process.env.CHAT_ID)) {
    return sendTelegramMessage(chatId, "Этот бот привязан к другому CHAT_ID.");
  }
  if (message.document && /^\/(?:импорт|import)(?:@\w+)?$/iu.test(String(message.caption || "").trim())) {
    if (!trustedSource || !process.env.BOT_TOKEN || !process.env.CHAT_ID ||
      String(chatId) !== String(process.env.CHAT_ID) || message.chat.type !== "private" ||
      String(message.from?.id) !== String(chatId)) return null;
    return importOwnerStory(chatId, message.document);
  }
  if (text === "🧠 Статус") return telegramStatus(chatId);
  if (text === "📚 Черновики") return telegramDrafts(chatId);
  if (text === "✅ Готово к публикации") return telegramReadyPackages(chatId);
  if (text === "❓ Помощь") return telegramHelp(chatId);
  if (["🔍 Поиск идей", "✍️ Создать истории", "🎨 Картинки", "📅 План", "📦 Пакеты"].includes(text)) {
    return telegramButtonGuide(chatId, text);
  }
  if (command === "/start") return telegramStart(chatId);
  if (command === "/старт") return telegramStart(chatId);
  if (command === "/help" || command === "/помощь") return telegramHelp(chatId);
  if (command === "/status" || command === "/статус") return telegramStatus(chatId);
  if (command === "/load_posts" || command === "/загрузить_посты") return telegramLoadPosts(chatId);
  if (command === "/analyze" || command === "/анализ") return telegramAnalyze(chatId);
  if (command === "/research" || command === "/поиск") return telegramResearch(chatId, args.join(" "));
  if (command === "/generate" || command === "/создать") {
    const allowExternal = trustedSource && Boolean(process.env.BOT_TOKEN && process.env.CHAT_ID) &&
      message.chat.type === "private" && String(message.from?.id) === String(chatId);
    return telegramGenerateStory(chatId, args, allowExternal);
  }
  if (command === "/ideas") return telegramIdeas(chatId);
  if (command === "/plan") return telegramPlan(chatId);
  if (command === "/schedule" || command === "/план") return telegramSchedule(chatId, args);
  if (command === "/queue" || command === "/очередь") return telegramQueue(chatId);
  if (command === "/move" || command === "/перенести") return telegramMoveSchedule(chatId, args);
  if (command === "/unschedule" || command === "/убрать_из_плана") return telegramUnschedule(chatId, args[0]);
  if (command === "/approve_schedule" || command === "/одобрить_план") return telegramApproveSchedule(chatId);
  if (command === "/packages" || command === "/пакеты") return telegramPackages(chatId);
  if (command === "/package" || command === "/пакет") return telegramPackageDetails(chatId, args[0] || "1");
  if (command === "/create_package" || command === "/создать_пакет") return telegramCreatePackage(chatId, args[0] || "1");
  if (command === "/approve_package" || command === "/одобрить_пакет") return telegramApprovePackage(chatId, args[0] || "1");
  if (command === "/reject_package" || command === "/отклонить_пакет") return telegramRejectPackage(chatId, args[0] || "1");
  if (command === "/ready" || command === "/готово") return telegramReadyPackages(chatId);
  if (command === "/check_ready" || command === "/проверить_готовность") return telegramCheckReadinessGate(chatId, args[0] || "1");
  if (command === "/ready_packages" || command === "/готовые") return telegramReadyGatePackages(chatId);
  if (command === "/blockers" || command === "/блокеры") return telegramReadinessBlockers(chatId, args[0] || "1");
  if (command === "/preview" || command === "/предпросмотр") return telegramPrepublishPreview(chatId, args[0] || "1");
  if (command === "/previews" || command === "/предпросмотры") return telegramPrepublishPreviews(chatId);
  if (command === "/update_brain" || command === "/обновить_мозг") return telegramForceBrainSync(chatId);
  if (command === "/brain" || command === "/мозг") return telegramBrain(chatId, args);
  if (command === "/recommendations" || command === "/рекомендации") return telegramBrainRecommendations(chatId);
  if (command === "/style" || command === "/стиль") {
    if (String(args[0] || "").toLowerCase() === "рекомендации") return telegramStyleBrainRecommendations(chatId);
    return telegramStyleBrain(chatId, args);
  }
  if (command === "/update_style") return telegramStyleBrain(chatId, ["refresh"]);
  if (command === "/style_recommendations") return telegramStyleBrainRecommendations(chatId);
  if (command === "/emotions" || command === "/эмоции") return telegramEmotionEngine(chatId, args);
  if (command === "/update_emotions") return telegramEmotionEngine(chatId, ["refresh"]);
  if (command === "/emotion_recommendations") return telegramEmotionRecommendations(chatId);
  if (command === "/safety" || command === "/безопасность") return telegramContentSafetyStatus(chatId);
  if (command === "/check_draft" || command === "/проверить_черновик") return telegramCheckDraftSafety(chatId, args[0] || "1");
  if (command === "/check_package" || command === "/проверить_пакет") return telegramCheckPackageSafety(chatId, args[0] || "1");
  if (command === "/editor" || command === "/редактор") return telegramLatestEditorialReview(chatId);
  if (command === "/review_story" || command === "/проверить_историю") return telegramRunEditorialReview(chatId, args[0] || "1");
  if (command === "/editorial_report" || command === "/отчет" || command === "/отчёт") return telegramEditorialReport(chatId, args[0] || "1");
  if (command === "/improve_to_ready" || command === "/улучшить_до_готовности") return telegramImproveToReady(chatId, args[0] || "1");
  if (command === "/readiness" || command === "/готовность") return telegramDraftReadiness(chatId, args[0] || "1");
  if (command === "/improve" || command === "/улучшить") return telegramImproveDraft(chatId, args[0] || "1");
  if (command === "/versions" || command === "/версии") return telegramDraftVersions(chatId, args[0] || "1");
  if (command === "/compare" || command === "/сравнить") return telegramCompareDrafts(chatId, args[0] || "1", args[1] || "2");
  if (command === "/stats" || command === "/статистика") return telegramStats(chatId);
  if (command === "/drafts" || command === "/черновики") return telegramDrafts(chatId);
  if (command === "/excerpt" || command === "/отрывок") return telegramExportFullStory(chatId, args[0], true);
  if (command === "/facebook_text" || command === "/текст_для_фейсбука") return telegramExportFullStory(chatId, args[0]);
  if (command === "/draft" || command === "/черновик") return telegramDraftDetails(chatId, args[0]);
  if (command === "/approve" || command === "/одобрить") return telegramApproveCommand(chatId, args[0]);
  if (command === "/reject" || command === "/отклонить") return telegramRejectCommand(chatId, args[0]);
  if (command === "/stories" || command === "/истории") return telegramStories(chatId);
  if (command === "/image" || command === "/картинка") return telegramCreateImagePrompts(chatId, args[0] || "1");
  if (command === "/images" || command === "/картинки") return telegramImageQueueV2(chatId);
  if (command === "/image_prompt" || command === "/промпт_картинки") return telegramImagePromptDetailsV2(chatId, args[0] || "1");
  if (command === "/approve_image" || command === "/одобрить_картинку") return telegramApproveImageCommand(chatId, args[0] || "1");
  if (command === "/reject_image" || command === "/отклонить_картинку") return telegramRejectImageCommand(chatId, args[0] || "1");
  if (command === "/generate_image" || command === "/сгенерировать_картинку") return telegramGenerateImageV3(chatId, args[0] || "1");
  if (command === "/generated_images" || command === "/картинки_готовые") return telegramGeneratedImages(chatId);
  if (command === "/approve_generated_image" || command === "/одобрить_готовую_картинку") return telegramApproveGeneratedImage(chatId, args[0] || "1");
  if (command === "/reject_generated_image" || command === "/отклонить_готовую_картинку") return telegramRejectGeneratedImage(chatId, args[0] || "1");
  if (command === "/visual" || command === "/визуал") return telegramCreateVisualConcepts(chatId, args[0] || "1");
  if (command === "/visuals" || command === "/визуалы") return telegramVisualConcepts(chatId);
  if (command === "/select_visual" || command === "/выбрать_визуал") return telegramSelectVisualConcept(chatId, args[0] || "1");
  if (command === "/check_visual" || command === "/проверить_визуал") return telegramCheckVisualQuality(chatId, args[0] || "1");
  if (command === "/visual_quality" || command === "/качество_визуала") return telegramVisualQuality(chatId);
  if (command === "/audience" || command === "/аудитория") return telegramAudience(chatId);
  if (command === "/competitors" || command === "/конкуренты") return telegramCompetitors(chatId);
  if (command === "/autopilot" || command === "/автопилот") return telegramAutopilot(chatId);
  if (command === "/settings" || command === "/настройки") return telegramSettings(chatId);
  return telegramStart(chatId);
}

let telegramOffset = 0;
let telegramPolling = false;
const telegramDailyState = { morning: "", evening: "" };

async function pollTelegram() {
  if (!telegramConfigStatus().configured || telegramPolling) return;
  telegramPolling = true;
  try {
    const result = await telegramApi("getUpdates", { offset: telegramOffset, timeout: 20, allowed_updates: ["message", "callback_query"] });
    for (const update of result?.result || []) {
      telegramOffset = update.update_id + 1;
      await handleTelegramUpdate(update, { trustedSource: true });
    }
  } catch (error) {
    console.warn(`Telegram polling failed: ${error.message}`);
  } finally {
    telegramPolling = false;
  }
}

async function sendDailyTelegramReports() {
  if (!telegramConfigStatus().configured) return;
  const nowDate = new Date();
  const dateKey = nowDate.toISOString().slice(0, 10);
  const hour = nowDate.getHours();
  const brain = readProjectBrain().updated_at ? readProjectBrain() : rebuildProjectBrain();
  const realData = buildRealDataLayer();
  if (hour >= 8 && hour < 10 && telegramDailyState.morning !== dateKey) {
    telegramDailyState.morning = dateKey;
    await sendTelegramMessage(process.env.CHAT_ID, `Доброе утро, Алексей.\n\nСегодня рекомендую:\n\n📖 История:\n${escapeHtml(brain.best_topics?.[0]?.topic || "Мать и взрослый сын")}\n\n🖼 Изображение:\n${escapeHtml(brain.best_images?.[0]?.image_type || "Пожилая женщина на кухне")}\n\n🕒 Время:\n${escapeHtml(brain.best_times?.[0]?.time || "19:00")}\n\n📈 Основано на:\n• анализе аудитории\n• анализе конкурентов\n• Мозге проекта`, mainTelegramKeyboard());
    if (realData.warnings.length) {
      await sendTelegramMessage(process.env.CHAT_ID, `⚠ <b>Данных не хватает</b>\n\n${escapeHtml(realData.warnings.slice(0, 4).map((item) => `• ${item}`).join("\n"))}`, mainTelegramKeyboard());
    }
  }
  if (hour >= 21 && hour < 23 && telegramDailyState.evening !== dateKey) {
    telegramDailyState.evening = dateKey;
    const storiesToday = readStories().filter((story) => (story.created_at || "").slice(0, 10) === dateKey);
    await sendTelegramMessage(process.env.CHAT_ID, `Отчёт за день:\n\nСоздано историй: ${storiesToday.length}\nСоздано изображений: ${storiesToday.filter((story) => story.image).length}\nЛучший пост: ${escapeHtml(readFacebookPosts()[0]?.message ? shortText(readFacebookPosts()[0].message, 120) : "недостаточно данных")}\nЛучшее изображение: ${escapeHtml(brain.best_images?.[0]?.image_type || "недостаточно данных")}\nЛучшее время: ${escapeHtml(brain.best_times?.[0]?.time || "недостаточно данных")}`, mainTelegramKeyboard());
    if (realData.warnings.length) {
      await sendTelegramMessage(process.env.CHAT_ID, `⚠ <b>Статус слоя реальных данных</b>\n\n${escapeHtml(realData.notice)}\n\n${escapeHtml(realData.warnings.slice(0, 4).map((item) => `• ${item}`).join("\n"))}`, mainTelegramKeyboard());
    }
  }
}

function startTelegramControlCenter() {
  if (!telegramConfigStatus().configured) {
    console.log("Telegram Control Center: disabled. Set BOT_TOKEN and CHAT_ID to enable.");
    return;
  }
  console.log("Telegram Control Center: enabled.");
  configureTelegramProfile().catch((error) => console.warn(`Telegram profile setup failed: ${error.message}`));
  registerTelegramCommands().catch((error) => console.warn(`Telegram setMyCommands failed: ${error.message}`));
  setInterval(pollTelegram, 2500);
  setInterval(sendDailyTelegramReports, 60 * 1000);
  sendTelegramMessage(process.env.CHAT_ID, "🤖 ИИ-редакция историй запущена.\n\nПубликация отключена. Доступны уведомления, просмотр, одобрение и отклонение.", mainTelegramKeyboard());
}

async function createCompetitor(payload) {
  const name = String(payload.name || "").trim();
  const url = String(payload.url || "").trim();
  const category = String(payload.category || "Facebook-страница").trim();
  if (!name || !url) return { error: "Заполните название и ссылку конкурента." };
  const now = new Date().toISOString();
  const competitors = readCompetitors();
  const existing = competitors.find((item) => item.url === url);
  const competitor = {
    id: existing?.id || crypto.randomUUID(),
    name,
    url,
    category,
    followers_count: Number(payload.followers_count || 0),
    notes: String(payload.notes || "").trim(),
    added_at: existing?.added_at || now,
    updated_at: now
  };
  const next = existing
    ? competitors.map((item) => item.id === existing.id ? competitor : item)
    : [competitor, ...competitors];
  await writeCompetitors(next);
  return competitor;
}

function renderRankList(items, emptyText) {
  if (!items.length) return `<p class="empty-table">${escapeHtml(emptyText)}</p>`;
  return `<ol class="insight-list">${items.map((item) => `<li><strong>${escapeHtml(item.name)}</strong><span>${item.posts_count} постов · рейтинг ${item.avg_score} · клики ${item.avg_clicks}</span></li>`).join("")}</ol>`;
}

function renderAudienceInsights() {
  const insights = buildAudienceInsights();
  return layout("Audience Insights", `${renderHeader()}
    <main class="insights-page">
      <section class="insights-hero">
        <p class="kicker">Audience Analyst</p>
        <h1>Audience Insights</h1>
        <p>Анализ Facebook-постов, тем, эмоций, длины текста, времени публикации и переходов на сайт.</p>
      </section>

      <section class="insight-card">
        <h2>Real Data Layer</h2>
        <p><strong>${escapeHtml(insights.data_notice)}</strong></p>
        <div class="autopilot-status-grid">
          ${Object.values(insights.data_sources).map((source) => `<article><span>${escapeHtml(source.label)}</span><strong>${escapeHtml(source.status)}</strong><p>${escapeHtml(source.message)}</p></article>`).join("")}
        </div>
        ${insights.data_warnings.length ? `<ul class="recommendation-list">${insights.data_warnings.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>` : ""}
      </section>

      <section class="insight-summary-grid">
        <article><span>Постов в базе</span><strong>${insights.posts_count}</strong></article>
        <article><span>Лучшее время</span><strong>${escapeHtml(insights.best_time)}</strong></article>
        <article><span>Лучший день</span><strong>${escapeHtml(insights.best_weekday)}</strong></article>
        <article><span>Лучшая длина</span><strong>${escapeHtml(insights.best_length)}</strong></article>
      </section>

      <section class="insight-grid">
        <article class="insight-card"><h2>Лучшие темы</h2>${renderRankList(insights.best_topics, "Пока нет данных по темам.")}</article>
        <article class="insight-card"><h2>Лучшие эмоции</h2>${renderRankList(insights.best_emotions, "Пока нет данных по эмоциям.")}</article>
        <article class="insight-card"><h2>Лучшее время публикации</h2>${renderRankList(insights.time_analysis, "Пока нет данных по времени.")}</article>
        <article class="insight-card"><h2>Лучшая длина Facebook-поста</h2>${renderRankList(insights.length_analysis, "Пока нет данных по длине.")}</article>
      </section>

      <section class="insight-card">
        <h2>Лучший тип изображения</h2>
        <p>${escapeHtml(insights.best_image_type)}</p>
      </section>

      <section class="insight-card">
        <h2>Рекомендации</h2>
        <ul class="recommendation-list">${insights.recommendations.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>
      </section>

      <section class="insight-card">
        <h2>Лучшие посты</h2>
        <div class="facebook-table-wrap">
          <table class="facebook-table">
            <thead><tr><th>Дата</th><th>Тема</th><th>Эмоция</th><th>Длина</th><th>Абзацы</th><th>Лайки</th><th>Комментарии</th><th>Репосты</th><th>Клики</th><th>Рейтинг</th></tr></thead>
            <tbody>${insights.best_posts.length ? insights.best_posts.map((post) => `<tr><td>${escapeHtml(post.published_at ? new Date(post.published_at).toLocaleDateString("ru-RU") : "")}</td><td>${escapeHtml(post.detected_topic)}</td><td>${escapeHtml(post.detected_emotion)}</td><td>${post.text_length}</td><td>${post.paragraphs_count}</td><td>${post.likes_count}</td><td>${post.comments_count}</td><td>${post.shares_count}</td><td>${post.link_clicks_count}</td><td><strong>${post.total_score}</strong></td></tr>`).join("") : `<tr><td colspan="10">Загрузите посты в Facebook Integration.</td></tr>`}</tbody>
          </table>
        </div>
      </section>

      <section class="insight-card">
        <h2>Слабые посты</h2>
        <div class="facebook-table-wrap">
          <table class="facebook-table">
            <thead><tr><th>Дата</th><th>Тема</th><th>Эмоция</th><th>Длина</th><th>Абзацы</th><th>Лайки</th><th>Комментарии</th><th>Репосты</th><th>Клики</th><th>Рейтинг</th></tr></thead>
            <tbody>${insights.weak_posts.length ? insights.weak_posts.map((post) => `<tr><td>${escapeHtml(post.published_at ? new Date(post.published_at).toLocaleDateString("ru-RU") : "")}</td><td>${escapeHtml(post.detected_topic)}</td><td>${escapeHtml(post.detected_emotion)}</td><td>${post.text_length}</td><td>${post.paragraphs_count}</td><td>${post.likes_count}</td><td>${post.comments_count}</td><td>${post.shares_count}</td><td>${post.link_clicks_count}</td><td><strong>${post.total_score}</strong></td></tr>`).join("") : `<tr><td colspan="10">Нет реальных данных для сравнения слабых постов.</td></tr>`}</tbody>
          </table>
        </div>
      </section>
    </main>
    <footer class="footer">Audience Analyst помогает всем ИИ-помощникам улучшать истории на основе вашей аудитории.</footer>`);
}

function pick(list, seed) {
  const hash = crypto.createHash("sha256").update(seed).digest();
  return list[hash[0] % list.length];
}

function buildStoryDraft(payload, req) {
  const guidance = audienceGuidance();
  const topic = String(payload.topic || "").trim() || pick(writerThemes, Date.now().toString());
  const category = categories.includes(payload.category) ? payload.category : "Жизненные истории";
  const emotion = String(payload.emotion || "").trim() || "тихая тревога и надежда";
  const length = ["short", "medium", "long"].includes(payload.length) ? payload.length : "medium";
  const seed = `${topic}|${category}|${emotion}|${Date.now()}`;
  const names = [
    ["Нина Петровна", "Марина", "Виктор"],
    ["Галина", "Ольга", "Сергей"],
    ["Раиса", "Тамара", "Андрей"],
    ["Елена", "Светлана", "Игорь"]
  ];
  const [main, relative, man] = pick(names, seed);
  const place = pick(["маленьком городе у вокзала", "старой квартире на пятом этаже", "дачном поселке", "доме на окраине"], seed + "place");
  const secret = pick([
    "старая расписка оказалась не долгом, а признанием",
    "ключ от кладовки вел к коробке с чужими письмами",
    "забытый номер телефона принадлежал человеку, которого все считали пропавшим",
    "семейная фотография была сделана совсем не в тот год, который называли родные"
  ], seed + "secret");
  const twist = pick([
    "самый резкий человек в семье все эти годы молча защищал ее",
    "наследство оказалось не деньгами, а правом узнать правду",
    "обида, которую она носила много лет, держалась на чужой лжи",
    "человек, которого она винила, на самом деле спас ее от беды"
  ], seed + "twist");
  const title = `${main} думала, что ${topic} разрушит семью, но правда оказалась совсем другой`;
  const facebookText = `${main} жила спокойно, пока в ${place} не нашла вещь, которую от нее прятали много лет. Сначала она решила, что это обычная семейная мелочь. Но чем дальше читала, тем сильнее дрожали руки. ${relative} всегда просила не поднимать эту тему, а ${man} при одном упоминании уходил из комнаты. И только теперь ${main} поняла: в их семье молчали не из гордости. Молчали из страха...`;
  const middle = length === "long"
    ? `\n\nНа следующий день она пошла к соседке, которая помнила их семью еще молодой. Та долго не хотела говорить, поправляла платок, смотрела в окно и повторяла: \"Не мне это рассказывать\". Но потом все же принесла старую тетрадь.\n\nВ тетради были даты, короткие записи и имя, которое в доме ${main} никогда не произносили вслух.`
    : "";
  const websiteText = `${main} сидела на кухне до поздней ночи. Чай остыл, часы на стене стучали слишком громко, а найденная вещь лежала перед ней, будто ждала, когда она наконец решится посмотреть правде в глаза.\n\nУтром она позвонила ${relative}. Та сначала молчала, потом сказала усталым голосом:\n\n- Значит, дошло и до этого. Я надеялась, что ты не узнаешь так поздно.\n\n${main} не стала кричать. В ее возрасте уже понимаешь: если человек молчал десятилетиями, значит, там не просто упрямство. Там боль, стыд или страх.\n\nОказалось, что ${secret}. Из-за этого в семье поссорились почти все. Одни хотели сохранить лицо перед соседями, другие боялись потерять последнее. А ${main} все эти годы видела только верхушку этой старой обиды.${middle}\n\n- Почему вы мне не сказали? - спросила она.\n\n${relative} вытерла глаза ладонью и ответила:\n\n- Потому что думали, ты нас не простишь.\n\nЭти слова ударили сильнее самой правды. ${main} вдруг поняла, сколько лет люди могут жить рядом и бояться одного честного разговора.\n\nВечером пришел ${man}. Он долго стоял у двери, будто не решался войти. Потом положил на стол конверт и сказал:\n\n- Здесь то, что должно было быть твоим с самого начала.\n\nВнутри были не только документы. Там лежала записка, написанная неровным почерком: \"Если она когда-нибудь спросит, скажите ей, что я любила ее больше, чем могла показать\".\n\n${main} перечитывала эти строки несколько раз. И тогда случился тот самый поворот: ${twist}.\n\nОна не простила всех сразу. Так в жизни редко бывает. Но впервые за много лет ей стало легче дышать. Не потому, что правда оказалась красивой. А потому, что правда наконец стала общей.\n\nИногда семья рушится не от скандала. Иногда ее медленно разрушает молчание. И если хоть один человек решится заговорить, у остальных появляется шанс вернуться друг к другу.`;

  const temporaryCode = shortCode();
  return {
    title,
    category,
    image: "/assets/default-story-cover.png",
    facebook_text: facebookText,
    website_text: websiteText,
    short_url: absoluteUrl(req, `/s/${temporaryCode}`),
    comment_text: `Продолжение истории читайте здесь: ${absoluteUrl(req, `/s/${temporaryCode}`)}`,
    ai_assistant_notes: `Story Writer: тема "${topic}", категория "${category}", эмоция "${emotion}", объем "${length}". Черновик оригинальный: другие персонажи, ситуация, финал и структура.\n${guidance}`
  };
}

function humanRewrite(text) {
  const source = String(text || "").trim();
  if (!source) return "";
  const idea = source
    .replace(/\s+/g, " ")
    .replace(/как искусственный интеллект|нейросеть|данный текст/gi, "")
    .slice(0, 900);
  return `Я взял этот текст только как идею и сделал новую, более живую версию: с другими персонажами, другой ситуацией, другим финалом и более простым человеческим языком.\n\nВалентина Сергеевна не любила жаловаться. В ее возрасте люди часто говорят: \"Да что уж теперь\", а потом тихо несут свое дальше. Но в тот вечер она сидела у окна и все никак не могла убрать со стола старую записку.\n\nВ записке было всего несколько строк. Ничего громкого, никаких красивых слов. Просто просьба приехать и поговорить, пока еще не поздно.\n\nСначала Валентина рассердилась. Столько лет молчали, делали вид, что ничего не случилось, а теперь вдруг \"поговорить\". Она даже хотела порвать бумагу, но рука не поднялась.\n\nНа следующий день она все-таки поехала. Дорога заняла меньше часа, а казалось, будто она возвращается на тридцать лет назад. У подъезда стояла женщина, которую Валентина сразу узнала, хотя та сильно постарела.\n\n- Я боялась, что ты не придешь, - сказала женщина.\n\n- Я и сама боялась, - честно ответила Валентина.\n\nОни долго сидели на кухне. Говорили не сразу. Сначала был чай, потом неловкие паузы, потом слезы. И только к вечеру выяснилось главное: та старая обида, из-за которой развалилась семья, выросла из чужих слов. Кто-то когда-то сказал неправду, кто-то промолчал, кто-то решил, что гордость важнее родных.\n\nВалентина слушала и чувствовала не радость, а усталость. Слишком много лет ушло на молчание.\n\n- Почему ты не пришла раньше? - спросила она.\n\n- Думала, ты меня ненавидишь.\n\nВалентина посмотрела на нее и вдруг поняла: они обе прожили полжизни рядом с одной и той же болью, только каждая в своей комнате.\n\nДомой она вернулась поздно. Записку не выбросила. Положила в коробку с фотографиями. Не потому, что все стало хорошо. А потому, что в тот день правда наконец перестала быть чужой.\n\nИсходная идея для ориентира: ${idea}`;
}

function findAny(text, variants, fallback) {
  const lower = String(text || "").toLowerCase();
  return variants.find((item) => lower.includes(item.toLowerCase())) || fallback;
}

function buildImagePrompt(payload) {
  const guidance = audienceGuidance();
  const title = String(payload.title || "").trim();
  const facebookText = String(payload.facebook_text || "").trim();
  const websiteText = String(payload.website_text || "").trim();
  const allText = `${title}\n${facebookText}\n${websiteText}`;
  const emotion = String(payload.emotion || "").trim()
    || findAny(allText, ["тревога", "обида", "надежда", "стыд", "растерянность", "молчание", "напряжение"], "тихая тревога и сдержанная надежда");
  const age = String(payload.age || "").trim()
    || findAny(allText, ["мать", "свекровь", "бабушка", "сын", "дочь"], "женщина 55-65 лет и взрослый родственник 30-45 лет");
  const place = String(payload.place || "").trim()
    || findAny(allText, ["кухня", "квартира", "дом", "больничный коридор", "деревенский двор", "дача"], "обычная кухня в старой квартире");
  const conflict = String(payload.conflict || "").trim()
    || findAny(allText, ["наследство", "измена", "письмо", "конверт", "тайна", "ссора", "сын", "свекровь"], "семейная тайна, которая всплыла после долгого молчания");
  const scene = findAny(`${place} ${conflict}`, [
    "пожилая женщина на кухне",
    "семейный конфликт в квартире",
    "мужчина и женщина за столом",
    "мать с взрослым сыном",
    "свекровь и невестка",
    "женщина с письмом в руках",
    "старый дом",
    "больничный коридор",
    "деревенский двор",
    "семейный ужин с напряжением"
  ], place);

  return {
    analysis: { title, emotion, age, place, conflict, scene },
    prompt: `Фотореалистичная редакционная бытовая фотография для истории в Facebook. Сцена: ${scene}. Главная эмоция: ${emotion}. Персонажи: ${age}. Место: ${place}. Визуальный конфликт: ${conflict}. Изображение должно выглядеть как настоящая повседневная семейная фотография из Восточной Европы: естественные лица, несовершенная текстура кожи, обычная одежда, скромные домашние детали, жилой интерьер, без гламура и рекламной постановки. Покажите напряжённый эмоциональный момент до или после важного разговора через тонкий язык тела и правдоподобную мимику. Естественный свет из окна или тёплый свет кухни, документальный стиль, объектив 35 мм, небольшая реалистичная глубина резкости, горизонтальная композиция 16:9, сильный визуальный крючок для ленты Facebook, один ясный главный объект, без текста, логотипов и водяного знака.\n\nРекомендация анализа аудитории: ${guidance}\n\nИсключить: мультяшность, иллюстрацию, пластиковые лица, искусственную кожу, чрезмерно идеальных людей, глянцевую модную съёмку, фантазию, афишу мелодрамы, искажённые руки, лишние пальцы, нечитаемый текст, неестественные улыбки, тяжёлые фильтры, сюрреалистический свет и вид стоковой фотографии.`
  };
}

function stripLinks(text) {
  return String(text || "")
    .replace(/https?:\/\/\S+/gi, "")
    .replace(/\b(?:www\.)\S+\.\S+/gi, "")
    .replace(/Продолжение истории читайте здесь:\s*/gi, "")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

function splitSentences(text) {
  return stripLinks(text)
    .split(/(?<=[.!?…])\s+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean);
}

function optimizeFacebookPost(payload) {
  const guidance = audienceGuidance();
  const title = stripLinks(payload.title);
  const source = stripLinks(payload.facebook_text || payload.website_text || title);
  const website = stripLinks(payload.website_text);
  const sentences = splitSentences(source);
  const continuation = splitSentences(website);
  const hook = sentences[0] || title || "Она думала, что обычный разговор ничего не изменит.";
  const second = sentences[1] || "Но одна фраза заставила ее замолчать и посмотреть на родных совсем иначе.";
  const conflict = continuation.find((line) => /молч|тайн|письм|конверт|наслед|сын|дочь|свекров|измен|обид|страх/i.test(line))
    || "В семье слишком долго делали вид, что ничего не произошло.";
  const breakLine = continuation.find((line) => /понял|узнал|открыл|сказал|нашла|увидел/i.test(line))
    || "И только вечером она поняла, почему все эти годы от нее прятали правду.";
  const post = [
    `${hook}`,
    `${second}`,
    `${conflict}`,
    `${breakLine}`,
    "А дальше случилось то, чего она совсем не ожидала..."
  ].join("\n\n");

  return {
    facebook_text: stripLinks(post),
    notes: `Facebook Post Optimizer: пост укорочен, разбит на абзацы, ссылка удалена, обрыв поставлен перед продолжением.\n${guidance}`
  };
}

function createCommentLink(payload) {
  const shortUrl = String(payload.short_url || "").trim();
  return {
    comment_text: shortUrl
      ? `Продолжение истории читайте здесь: ${shortUrl}`
      : "Продолжение истории читайте здесь: [сначала сохраните историю, чтобы получить короткую ссылку]"
  };
}

function paragraphize(text) {
  const sentences = splitSentences(text);
  const paragraphs = [];
  for (let index = 0; index < sentences.length; index += 2) {
    paragraphs.push(sentences.slice(index, index + 2).join(" "));
  }
  return paragraphs.filter(Boolean).join("\n\n");
}

function buildSeoDescription(text) {
  const clean = stripLinks(text).replace(/\s+/g, " ");
  return clean.length > 158 ? `${clean.slice(0, 155).trim()}...` : clean;
}

function optimizeWebsiteStory(payload) {
  const stories = readStories();
  const id = String(payload.id || "");
  const category = String(payload.category || "");
  const originalTitle = stripLinks(payload.title);
  const originalText = stripLinks(payload.website_text);
  const title = originalTitle.includes("правда") || originalTitle.includes("тайна")
    ? originalTitle
    : `${originalTitle}: правда, которую семья скрывала годами`;
  const sentences = splitSentences(originalText);
  const intrigue = sentences.some((line) => /только потом|не ожидала|правда|тайн|молч/i.test(line))
    ? ""
    : "Сначала ей показалось, что это обычная семейная ссора. Но уже через несколько минут стало ясно: за молчанием родных скрывалось куда больше.\n\n";
  const optimizedText = `${intrigue}${paragraphize(originalText)}`.trim();
  const words = optimizedText.split(/\s+/).filter(Boolean).length;
  const lengthStatus = words < 350 ? "текст короткий" : words > 1200 ? "слишком длинный" : "нормальный";
  const lengthHint = words < 350
    ? "Текст короткий: стоит добавить 2-3 сцены, живой диалог и более сильный поворот перед финалом."
    : words > 1200
      ? "Текст слишком длинный: сократите повторяющиеся объяснения, оставьте больше действия и коротких абзацев."
      : "Длина нормальная: текст подходит для удержания читателя, особенно если первые абзацы держат интригу.";
  const related = stories
    .filter((story) => story.id !== id && story.status === "published")
    .sort((a, b) => {
      const categoryScore = Number(b.category === category) - Number(a.category === category);
      return categoryScore || (Number(b.views || 0) + Number(b.clicks || 0)) - (Number(a.views || 0) + Number(a.clicks || 0));
    })
    .slice(0, 3)
    .map((story) => `${story.title} — /story/${story.slug}`);

  return {
    title,
    website_text: optimizedText,
    seo_title: `${title} | Жизненные истории`,
    seo_description: buildSeoDescription(optimizedText),
    related_recommendations: related.length ? related : ["Пока мало опубликованных историй. Добавьте 2-3 истории в той же категории для лучшего удержания."],
    word_count: words,
    length_score: `${words} слов — ${lengthStatus}`,
    length_hint: lengthHint,
    notes: "Website Story Optimizer: заголовок, абзацы, SEO и рекомендации похожих историй подготовлены."
  };
}

function facebookConfigStatus(req) {
  const connection = readFacebookConnection(req);
  const pageId = connection.page_id || process.env.FACEBOOK_PAGE_ID || "";
  const pageAccessToken = connection.page_access_token || process.env.FACEBOOK_PAGE_ACCESS_TOKEN || "";
  const hasPageId = Boolean(pageId);
  const hasPageAccessToken = Boolean(pageAccessToken);
  const missing = [
    !process.env.META_APP_ID ? "META_APP_ID" : "",
    !process.env.META_APP_SECRET ? "META_APP_SECRET" : "",
    !hasPageId ? "FACEBOOK_PAGE_ID" : "",
    !hasPageAccessToken ? "FACEBOOK_PAGE_ACCESS_TOKEN" : ""
  ].filter(Boolean);
  return {
    configured: missing.length === 0,
    oauth_connected: Boolean(connection.page_id && connection.page_access_token),
    has_user_token: Boolean(connection.user_token),
    pending_pages_count: Array.isArray(connection.pending_pages) ? connection.pending_pages.length : 0,
    page_id: pageId,
    page_name: connection.page_name || "",
    page_category: connection.page_category || "",
    object_type: connection.page_category ? "facebook_page" : (pageId ? "unknown_facebook_object" : "not_connected"),
    page_source: connection.page_id ? "oauth" : (process.env.FACEBOOK_PAGE_ID ? "env" : ""),
    page_token_source: connection.page_access_token ? "oauth" : (process.env.FACEBOOK_PAGE_ACCESS_TOKEN ? "env" : ""),
    connected_at: connection.connected_at || null,
    history_sync_in_progress: Boolean(connection.posts_sync_cursor),
    history_sync_complete: Boolean(connection.posts_sync_complete),
    history_sync_updated_at: connection.posts_sync_updated_at || null,
    missing,
    has_app_id: Boolean(process.env.META_APP_ID),
    has_app_secret: Boolean(process.env.META_APP_SECRET),
    has_page_id: hasPageId,
    has_page_access_token: hasPageAccessToken
  };
}

function securityAudit() {
  const gitignore = fs.existsSync(path.join(ROOT, ".gitignore"))
    ? fs.readFileSync(path.join(ROOT, ".gitignore"), "utf8")
    : "";
  const envExample = fs.existsSync(path.join(ROOT, ".env.example"))
    ? fs.readFileSync(path.join(ROOT, ".env.example"), "utf8")
    : "";
  const fb = facebookConfigStatus();
  const tg = telegramConfigStatus();
  const checks = {
    env_file_exists: fs.existsSync(ENV_FILE),
    env_is_gitignored: /^\.env$/m.test(gitignore) && /^\.env\.\*$/m.test(gitignore),
    env_example_exists: fs.existsSync(path.join(ROOT, ".env.example")),
    database_url_present: Boolean(process.env.DATABASE_URL),
    database_url_in_example: /DATABASE_URL=/.test(envExample),
    meta_app_id_present: Boolean(process.env.META_APP_ID),
    meta_app_secret_present: Boolean(process.env.META_APP_SECRET),
    facebook_redirect_uri_present: Boolean(process.env.FACEBOOK_REDIRECT_URI),
    facebook_login_config_id_present: Boolean(process.env.FACEBOOK_LOGIN_CONFIG_ID),
    facebook_page_id_present: fb.has_page_id,
    facebook_page_token_present: fb.has_page_access_token,
    facebook_connection_file_gitignored: /data\/facebook_connection\.local\.json/.test(gitignore),
    telegram_bot_token_present: tg.has_bot_token,
    telegram_chat_id_present: tg.has_chat_id,
    telegram_webhook_secret_present: tg.has_webhook_secret,
    openai_api_key_present: Boolean(process.env.OPENAI_API_KEY),
    openai_images_enabled: process.env.ENABLE_OPENAI_IMAGES === "true",
    autopublish_enabled: false,
    facebook_write_permissions_requested: false
  };
  const warnings = [];
  if (!checks.env_is_gitignored) warnings.push(".env is not fully protected by .gitignore.");
  if (!checks.database_url_present) warnings.push("DATABASE_URL is missing. Production needs PostgreSQL.");
  if (!checks.meta_app_id_present || !checks.meta_app_secret_present) warnings.push("Meta OAuth is not fully configured.");
  if (!checks.facebook_page_id_present || !checks.facebook_page_token_present) warnings.push("Facebook Page is not connected yet.");
  if (!checks.telegram_bot_token_present || !checks.telegram_chat_id_present) warnings.push("Telegram Bot is not configured yet.");
  if (process.env.VERCEL && !checks.telegram_webhook_secret_present) warnings.push("TELEGRAM_WEBHOOK_SECRET is missing in production.");
  if (checks.openai_images_enabled) warnings.push("OpenAI Images is enabled, but RC-1 requires it to remain disabled.");
  if (!checks.facebook_connection_file_gitignored) warnings.push("Local Facebook OAuth connection file should stay out of Git.");
  return {
    safe_to_commit: checks.env_is_gitignored && checks.env_example_exists && checks.facebook_connection_file_gitignored,
    checks,
    warnings,
    note: "Secret values are never returned by this audit."
  };
}

const productionPersistenceTables = [
  "stories",
  "facebook_posts",
  "competitors",
  "project_brain",
  "facebook_connection",
  "research_stories",
  "story_dna",
  "generated_stories",
  "image_queue",
  "generated_images",
  "visual_concepts",
  "visual_quality_reviews",
  "scheduled_posts",
  "publishing_packages",
  "prepublish_previews",
  "style_brain_profiles",
  "content_safety_reviews",
  "editorial_reviews",
  "emotion_timeline",
  "website_events",
  "telegram_updates"
];

function migrationFilesStatus() {
  const migrationsDir = path.join(ROOT, "migrations");
  const files = fs.existsSync(migrationsDir)
    ? fs.readdirSync(migrationsDir).filter((file) => file.endsWith(".sql")).sort()
    : [];
  return {
    runner: "npm run db:migrate",
    idempotent: true,
    files_count: files.length,
    files,
    startup_ensure_tables: true,
    startup_auto_migrations: true
  };
}

async function buildStorageStatus() {
  const databaseUrlPresent = Boolean(process.env.DATABASE_URL);
  const base = {
    ok: true,
    database_url_present: databaseUrlPresent,
    storage_mode: storageMode,
    postgres_connected: Boolean(pgPool),
    ssl: process.env.DATABASE_SSL === "false" ? "disabled" : "enabled_by_default",
    last_error: storageLastError || "",
    migrations_status: migrationFilesStatus(),
    expected_tables: productionPersistenceTables,
    tables_present: Object.fromEntries(productionPersistenceTables.map((table) => [table, false])),
    current_counts: Object.fromEntries(productionPersistenceTables.map((table) => [table, null])),
    cache_counts: {
      stories: readStories().length,
      facebook_posts: readFacebookPosts().length,
      competitors: readCompetitors().length,
      research_stories: readResearchStories().length,
      story_dna: readStoryDna().length,
      generated_stories: readGeneratedStories().length,
      image_queue: readImageQueue().length,
      generated_images: readGeneratedImages().length,
      visual_concepts: readVisualConcepts().length,
      visual_quality_reviews: readVisualQualityReviews().length,
      scheduled_posts: readScheduledPosts().length,
      publishing_packages: readPublishingPackages().length,
      prepublish_previews: readPrepublishPreviews().length,
      style_brain_profiles: readStyleBrainProfiles().length,
      content_safety_reviews: readContentSafetyReviews().length,
      editorial_reviews: readEditorialReviews().length,
      emotion_timeline: readEmotionTimelines().length,
      website_events: readWebsiteEvents().length,
      telegram_updates: readTelegramUpdates().length
    },
    safety: {
      secrets_returned: false,
      publishing_enabled: false,
      facebook_posting_enabled: false
    }
  };
  if (!pgPool) {
    return {
      ...base,
      ok: false,
      message: databaseUrlPresent
        ? "DATABASE_URL is present, but PostgreSQL is not connected. Check last_error and Vercel env."
        : "DATABASE_URL is missing. Production is using JSON/serverless state and will not persist workflow data reliably."
    };
  }
  try {
    await pgPool.query("select 1");
    const tableRows = await pgPool.query(
      `select table_name from information_schema.tables where table_schema = 'public' and table_name = any($1::text[])`,
      [productionPersistenceTables]
    );
    const present = new Set(tableRows.rows.map((row) => row.table_name));
    const tablesPresent = Object.fromEntries(productionPersistenceTables.map((table) => [table, present.has(table)]));
    const counts = {};
    for (const table of productionPersistenceTables) {
      if (!present.has(table)) {
        counts[table] = null;
        continue;
      }
      const result = await pgPool.query(`select count(*)::integer as count from ${table}`);
      counts[table] = Number(result.rows[0]?.count || 0);
    }
    const missingTables = productionPersistenceTables.filter((table) => !present.has(table));
    const comparableCounts = Object.entries(base.cache_counts)
      .filter(([table]) => Number.isFinite(counts[table]))
      .map(([table, cacheCount]) => ({
        table,
        postgres_count: counts[table],
        cache_count: cacheCount,
        matches: counts[table] === cacheCount
      }));
    const countMismatches = comparableCounts.filter((item) => !item.matches);
    return {
      ...base,
      ok: missingTables.length === 0,
      postgres_connected: true,
      tables_present: tablesPresent,
      current_counts: counts,
      missing_tables: missingTables,
      consistency: {
        counts_match: countMismatches.length === 0,
        compared_tables: comparableCounts.length,
        mismatches: countMismatches
      },
      message: missingTables.length
        ? `PostgreSQL connected, but missing tables: ${missingTables.join(", ")}. Run npm run db:migrate or redeploy.`
        : "PostgreSQL connected and all expected production persistence tables are present."
    };
  } catch (error) {
    return {
      ...base,
      ok: false,
      postgres_connected: false,
      last_error: error.message,
      message: "PostgreSQL status check failed."
    };
  }
}

function readFacebookConnection(req) {
  const stored = storageCache.facebookConnection || {};
  if (!req) return stored;
  const cookieConnection = decryptFacebookConnection(parseCookies(req)[FACEBOOK_CONNECTION_COOKIE]);
  return Object.keys(cookieConnection).length ? { ...stored, ...cookieConnection } : stored;
}

function saveFacebookConnection(connection, res, req) {
  storageCache.facebookConnection = connection;
  writeJsonBackup(FACEBOOK_CONNECTION_FILE, connection);
  const persisted = persistFacebookConnection(connection);
  if (res) setFacebookConnectionCookie(res, connection, req);
  return persisted;
}

async function persistFacebookConnection(connection) {
  if (!pgPool) return;
  try {
    await pgPool.query(
      `insert into facebook_connection (id, connection, updated_at)
       values ('main', $1, now())
       on conflict (id) do update set
         connection = excluded.connection,
         updated_at = now()`,
      [JSON.stringify(connection || {})]
    );
  } catch (error) {
    console.warn(`PostgreSQL facebook_connection persist failed: ${error.message}`);
  }
}

function facebookCredentials(req) {
  const stored = storageCache.facebookConnection || {};
  const cookie = decryptFacebookConnection(parseCookies(req)[FACEBOOK_CONNECTION_COOKIE]);
  const connection = Object.keys(cookie).length ? { ...stored, ...cookie } : stored;
  const pageTokenSource = cookie.page_access_token
    ? "cookie"
    : (stored.page_access_token
    ? "oauth"
    : (process.env.FACEBOOK_PAGE_ACCESS_TOKEN ? "env" : ""));
  return {
    pageId: connection.page_id || process.env.FACEBOOK_PAGE_ID || "",
    pageAccessToken: connection.page_access_token || process.env.FACEBOOK_PAGE_ACCESS_TOKEN || "",
    pageIdSource: cookie.page_id ? "cookie" : (stored.page_id ? "oauth" : (process.env.FACEBOOK_PAGE_ID ? "env" : "")),
    pageAccessTokenSource: pageTokenSource
  };
}

function facebookOAuthPageCredentials(req) {
  const stored = storageCache.facebookConnection || {};
  const cookie = decryptFacebookConnection(parseCookies(req)[FACEBOOK_CONNECTION_COOKIE]);
  const connection = Object.keys(cookie).length ? { ...stored, ...cookie } : stored;
  const pageAccessTokenSource = cookie.page_access_token
    ? "cookie"
    : (stored.page_access_token ? "oauth" : "");
  return {
    pageId: connection.page_id || "",
    pageAccessToken: connection.page_access_token || "",
    pageIdSource: cookie.page_id ? "cookie" : (stored.page_id ? "oauth" : ""),
    pageAccessTokenSource
  };
}

function safeFacebookAccounts(accounts = []) {
  return accounts.map((page) => ({
    id: page.id || "",
    name: page.name || "",
    category: page.category || "",
    tasks: Array.isArray(page.tasks) ? page.tasks : [],
    has_access_token: Boolean(page.access_token)
  }));
}

function pageTasksForConnection(connection, pageId) {
  const pages = [
    ...(Array.isArray(connection.pending_pages) ? connection.pending_pages : []),
    ...(Array.isArray(connection.accounts_summary) ? connection.accounts_summary : [])
  ];
  return pages.find((page) => page.id === pageId)?.tasks || [];
}

async function refreshOAuthPageConnection(req, res) {
  const connection = readFacebookConnection(req);
  const selectedPageId = connection.page_id || "";
  const userToken = connection.user_token || "";
  const result = {
    connection,
    refreshed: false,
    selected_page_id: selectedPageId,
    page_tasks: pageTasksForConnection(connection, selectedPageId),
    accounts: safeFacebookAccounts(connection.accounts_summary || connection.pending_pages || []),
    meta_status: null,
    meta_error: null
  };
  if (!selectedPageId || !userToken) return result;
  const url = `https://graph.facebook.com/${FACEBOOK_GRAPH_VERSION}/me/accounts?${new URLSearchParams({
    fields: "access_token,name,id,tasks,category",
    access_token: userToken
  }).toString()}`;
  const { response, data } = await graphFetchJson(url, "me-accounts-refresh", 15000);
  result.meta_status = response.status;
  result.meta_error = safeMetaErrorObject(data.error);
  if (!response.ok || data.error) return result;
  const pages = data.data || [];
  result.accounts = safeFacebookAccounts(pages);
  const selected = pages.find((page) => page.id === selectedPageId);
  result.page_tasks = selected?.tasks || result.page_tasks;
  if (!selected?.access_token) return result;
  const safePages = pages.map((page) => ({
    id: page.id,
    name: page.name,
    category: page.category || "",
    access_token: page.access_token,
    tasks: page.tasks || []
  }));
  const nextConnection = {
    ...connection,
    page_id: selected.id,
    page_name: selected.name,
    page_category: selected.category || "",
    page_access_token: selected.access_token,
    pending_pages: safePages,
    accounts_summary: safeFacebookAccounts(pages),
    updated_at: new Date().toISOString()
  };
  saveFacebookConnection(nextConnection, res, req);
  result.connection = nextConnection;
  result.refreshed = true;
  return result;
}

function facebookOAuthPageCredentialsFromConnection(connection) {
  return {
    pageId: connection.page_id || "",
    pageAccessToken: connection.page_access_token || "",
    pageIdSource: connection.page_id ? "oauth" : "",
    pageAccessTokenSource: connection.page_access_token ? "oauth" : ""
  };
}

function summarizeGrantedPermissions(permissionsResponse) {
  return (permissionsResponse?.data || [])
    .filter((item) => item.status === "granted")
    .map((item) => item.permission)
    .sort();
}

function missingFacebookPermissions(granted = []) {
  return facebookReadPermissions.filter((permission) => !granted.includes(permission));
}

async function loadFacebookPermissionDiagnostics(req) {
  const connection = readFacebookConnection(req);
  const userToken = connection.user_token || "";
  const { pageId, pageAccessToken, pageAccessTokenSource } = facebookCredentials(req);
  const diagnostics = {
    requested_scopes: facebookReadPermissions,
    graph_api_version: FACEBOOK_GRAPH_VERSION,
    oauth_flow: process.env.FACEBOOK_LOGIN_CONFIG_ID ? "facebook_login_for_business_config" : "standard_scope",
    uses_facebook_login_for_business: Boolean(process.env.FACEBOOK_LOGIN_CONFIG_ID),
    selected_page_id: pageId,
    token_type: connection.user_token_type || (userToken ? "bearer" : ""),
    page_token_source: pageAccessTokenSource,
    has_user_token: Boolean(userToken),
    has_page_access_token: Boolean(pageAccessToken),
    granted_scopes: connection.granted_permissions || [],
    missing_scopes: missingFacebookPermissions(connection.granted_permissions || []),
    old_posts_endpoint: pageId ? metaEndpoint(`/${pageId}/posts`, { fields: facebookLegacyPostsFields, limit: "25" }) : "",
    posts_endpoint: pageId ? metaEndpoint(`/${pageId}/published_posts`, { fields: facebookFeedFields, limit: "25" }) : "",
    fallback_posts_endpoint: pageId ? metaEndpoint(`/${pageId}/posts`, { fields: facebookFeedFields, limit: "25" }) : "",
    fields: facebookFeedFields,
    accounts: connection.accounts_summary || []
  };
  if (!userToken) return diagnostics;
  const permissions = await graphGet(`https://graph.facebook.com/${FACEBOOK_GRAPH_VERSION}/me/permissions?${new URLSearchParams({
    access_token: userToken
  }).toString()}`, "me-permissions");
  const accounts = await graphGet(`https://graph.facebook.com/${FACEBOOK_GRAPH_VERSION}/me/accounts?${new URLSearchParams({
    fields: "id,name,category,tasks",
    access_token: userToken
  }).toString()}`, "me-accounts-diagnostics");
  diagnostics.granted_scopes = summarizeGrantedPermissions(permissions);
  diagnostics.missing_scopes = missingFacebookPermissions(diagnostics.granted_scopes);
  diagnostics.accounts = (accounts.data || []).map((page) => ({
    id: page.id,
    name: page.name,
    category: page.category || "",
    tasks: page.tasks || []
  }));
  facebookLog("permissions", {
    requested_scopes: diagnostics.requested_scopes.join(","),
    oauth_flow: diagnostics.oauth_flow,
    selected_page_id: diagnostics.selected_page_id,
    token_type: diagnostics.token_type,
    page_token_source: diagnostics.page_token_source,
    user_token: diagnostics.has_user_token,
    page_access_token: diagnostics.has_page_access_token,
    granted_scopes: diagnostics.granted_scopes.join(","),
    missing_scopes: diagnostics.missing_scopes.join(","),
    accounts_count: diagnostics.accounts.length
  });
  return diagnostics;
}

function redirect(res, location) {
  res.writeHead(302, { location });
  res.end();
}

async function graphFetchJson(url, endpoint, timeoutMs = 15000) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { signal: controller.signal });
    const data = await response.json().catch(() => ({}));
    facebookLog(endpoint, {
      status: response.status,
      ok: response.ok,
      meta_error: data.error?.message || "",
      token_present: /access_token=/.test(url)
    });
    return { response, data };
  } catch (error) {
    const message = error.name === "AbortError" ? `Meta API request timeout after ${timeoutMs}ms.` : safeMetaError(error);
    facebookLog(endpoint, { status: "network_error", meta_error: message });
    throw new Error(message);
  } finally {
    clearTimeout(timeout);
  }
}

async function graphGet(url, endpoint = "graphGet") {
  const { response, data } = await graphFetchJson(url, endpoint);
  if (!response.ok || data.error) {
    throw new Error(data.error?.message || "Meta Graph API request failed.");
  }
  return data;
}

function summarizeDebugToken(data) {
  const token = data?.data || {};
  return {
    app_id: token.app_id || "",
    type: token.type || "",
    application: token.application || "",
    data_access_expires_at: token.data_access_expires_at || 0,
    expires_at: token.expires_at || 0,
    is_valid: Boolean(token.is_valid),
    scopes: Array.isArray(token.scopes) ? token.scopes.sort() : [],
    profile_id: token.profile_id || "",
    user_id: token.user_id || "",
    error: safeMetaErrorObject(token.error)
  };
}

async function debugFacebookToken(inputToken, label) {
  if (!inputToken) {
    return {
      present: false,
      label,
      debug: null,
      meta_status: null,
      meta_error: null
    };
  }
  if (!process.env.META_APP_ID || !process.env.META_APP_SECRET) {
    return {
      present: true,
      label,
      debug: null,
      meta_status: null,
      meta_error: "META_APP_ID or META_APP_SECRET is missing."
    };
  }
  const appToken = `${process.env.META_APP_ID}|${process.env.META_APP_SECRET}`;
  const url = `https://graph.facebook.com/${FACEBOOK_GRAPH_VERSION}/debug_token?${new URLSearchParams({
    input_token: inputToken,
    access_token: appToken
  }).toString()}`;
  const { response, data } = await graphFetchJson(url, `debug-token-${label}`, 15000);
  return {
    present: true,
    label,
    debug: summarizeDebugToken(data),
    meta_status: response.status,
    meta_error: safeMetaErrorObject(data.error)
  };
}

async function loadFacebookTokenDebug(req) {
  const connection = readFacebookConnection(req);
  const { pageId, pageAccessToken, pageAccessTokenSource } = facebookOAuthPageCredentials(req);
  const userToken = connection.user_token || "";
  const result = {
    ok: true,
    graph_api_version: FACEBOOK_GRAPH_VERSION,
    selected_page_id: pageId,
    page_token_source: pageAccessTokenSource,
    env_page_token_present: Boolean(process.env.FACEBOOK_PAGE_ACCESS_TOKEN),
    env_page_token_used_for_load_posts: false,
    user_token_present: Boolean(userToken),
    page_token_present: Boolean(pageAccessToken),
    user_token: await debugFacebookToken(userToken, "user"),
    page_token: await debugFacebookToken(pageAccessToken, "page"),
    page_token_me: null,
    page_token_belongs_to_selected_page: false
  };
  if (pageAccessToken) {
    const url = `https://graph.facebook.com/${FACEBOOK_GRAPH_VERSION}/me?${new URLSearchParams({
      fields: "id,name",
      access_token: pageAccessToken
    }).toString()}`;
    const { response, data } = await graphFetchJson(url, "page-token-me", 15000);
    result.page_token_me = {
      meta_status: response.status,
      id: data.id || "",
      name: data.name || "",
      error: safeMetaErrorObject(data.error)
    };
    result.page_token_belongs_to_selected_page = Boolean(pageId && data.id === pageId);
  }
  facebookLog("token-debug", {
    graph_api_version: result.graph_api_version,
    selected_page_id: result.selected_page_id,
    page_token_source: result.page_token_source,
    user_token: result.user_token_present,
    page_token: result.page_token_present,
    page_token_profile_id: result.page_token?.debug?.profile_id || "",
    page_token_me_id: result.page_token_me?.id || "",
    page_token_belongs_to_selected_page: result.page_token_belongs_to_selected_page
  });
  return result;
}

function facebookOAuthRedirectUri(req) {
  return configuredRedirectUri(req);
}

function startFacebookOAuth(req, res) {
  if (!process.env.META_APP_ID || !process.env.META_APP_SECRET) {
    return redirect(res, "/facebook-setup-wizard?error=missing_app_config");
  }
  const state = crypto.randomBytes(24).toString("hex");
  const connection = readFacebookConnection(req);
  saveFacebookConnection({
    ...connection,
    oauth_state: state,
    oauth_started_at: new Date().toISOString()
  }, res, req);
  const params = new URLSearchParams({
    client_id: process.env.META_APP_ID,
    redirect_uri: facebookOAuthRedirectUri(req),
    state,
    response_type: "code",
    auth_type: "rerequest"
  });
  if (process.env.FACEBOOK_LOGIN_CONFIG_ID) {
    params.set("config_id", process.env.FACEBOOK_LOGIN_CONFIG_ID);
  } else {
    params.set("scope", facebookReadPermissions.join(","));
  }
  facebookLog("oauth-start", {
    uses_config_id: Boolean(process.env.FACEBOOK_LOGIN_CONFIG_ID),
    requested_scopes: process.env.FACEBOOK_LOGIN_CONFIG_ID ? "config_id" : facebookReadPermissions.join(",")
  });
  redirect(res, `https://www.facebook.com/${FACEBOOK_GRAPH_VERSION}/dialog/oauth?${params.toString()}`);
}

async function exchangeFacebookCode(req, code) {
  const redirectUri = facebookOAuthRedirectUri(req);
  const shortToken = await graphGet(`https://graph.facebook.com/${FACEBOOK_GRAPH_VERSION}/oauth/access_token?${new URLSearchParams({
    client_id: process.env.META_APP_ID,
    redirect_uri: redirectUri,
    client_secret: process.env.META_APP_SECRET,
    code
  }).toString()}`);
  try {
    return await graphGet(`https://graph.facebook.com/${FACEBOOK_GRAPH_VERSION}/oauth/access_token?${new URLSearchParams({
      grant_type: "fb_exchange_token",
      client_id: process.env.META_APP_ID,
      client_secret: process.env.META_APP_SECRET,
      fb_exchange_token: shortToken.access_token
    }).toString()}`);
  } catch {
    return shortToken;
  }
}

async function handleFacebookOAuthCallback(req, res, url) {
  const error = url.searchParams.get("error") || url.searchParams.get("error_reason");
  if (error) return redirect(res, `/facebook-connect?error=${encodeURIComponent(error)}`);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const connection = readFacebookConnection(req);
  if (!code || !state || state !== connection.oauth_state) {
    return redirect(res, "/facebook-connect?error=invalid_oauth_state");
  }
  try {
    const tokenData = await exchangeFacebookCode(req, code);
    const userToken = tokenData.access_token;
    const permissions = await graphGet(`https://graph.facebook.com/${FACEBOOK_GRAPH_VERSION}/me/permissions?${new URLSearchParams({
      access_token: userToken
    }).toString()}`, "me-permissions");
    const grantedPermissions = summarizeGrantedPermissions(permissions);
    const pages = await graphGet(`https://graph.facebook.com/${FACEBOOK_GRAPH_VERSION}/me/accounts?${new URLSearchParams({
      fields: "id,name,category,access_token,tasks",
      access_token: userToken
    }).toString()}`);
    const pageList = pages.data || [];
    if (!pageList.length) {
    saveFacebookConnection({ ...connection, oauth_state: "", pending_pages: [], updated_at: new Date().toISOString() }, res, req);
      return redirect(res, "/facebook-connect?error=no_pages_found");
    }
    const safePages = pageList.map((page) => ({
      id: page.id,
      name: page.name,
      category: page.category || "",
      access_token: page.access_token,
      tasks: page.tasks || []
    }));
    const selected = safePages[0];
    saveFacebookConnection({
      app_id: process.env.META_APP_ID,
      user_token: userToken,
      user_token_type: tokenData.token_type || "bearer",
      user_token_expires_in: tokenData.expires_in || null,
      page_id: selected.id,
      page_name: selected.name,
      page_category: selected.category,
      page_access_token: selected.access_token,
      pending_pages: safePages,
      granted_permissions: grantedPermissions,
      missing_permissions: missingFacebookPermissions(grantedPermissions),
      accounts_summary: safePages.map((page) => ({
        id: page.id,
        name: page.name,
        category: page.category || "",
        tasks: page.tasks || []
      })),
      oauth_state: "",
      connected_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    }, res, req);
    facebookLog("oauth-callback", {
      selected_page_id: selected.id,
      token_type: tokenData.token_type || "bearer",
      user_token: Boolean(userToken),
      page_access_token: Boolean(selected.access_token),
      granted_scopes: grantedPermissions.join(","),
      missing_scopes: missingFacebookPermissions(grantedPermissions).join(","),
      accounts_count: safePages.length
    });
    return redirect(res, `/facebook-connect?connected=1${safePages.length > 1 ? "&select=1" : ""}`);
  } catch (error) {
    return redirect(res, `/facebook-connect?error=${encodeURIComponent(error.message)}`);
  }
}

function selectFacebookPage(req, res, pageId) {
  const connection = readFacebookConnection(req);
  const page = (connection.pending_pages || []).find((item) => item.id === pageId);
  if (!page) {
    facebookLog("select-page", { selected_page_id: pageId, pending_pages_count: (connection.pending_pages || []).length, page_access_token: false });
    return { ok: false, code: "page_not_found", message: "Page not found in the last OAuth connection. Reconnect Facebook and select the Page again." };
  }
  saveFacebookConnection({
    ...connection,
    page_id: page.id,
    page_name: page.name,
    page_category: page.category || "",
    page_access_token: page.access_token,
    accounts_summary: (connection.pending_pages || []).map((item) => ({
      id: item.id,
      name: item.name,
      category: item.category || "",
      tasks: item.tasks || []
    })),
    updated_at: new Date().toISOString()
  }, res, req);
  facebookLog("select-page", { selected_page_id: page.id, page_access_token: Boolean(page.access_token) });
  return { ok: true, page: { id: page.id, name: page.name }, message: `Selected Facebook Page: ${page.name}.` };
}

function insightValue(insights, names) {
  const items = insights?.data || [];
  for (const name of names) {
    const item = items.find((entry) => entry.name === name);
    const raw = item?.values?.[0]?.value;
    if (typeof raw === "number") return raw;
    if (raw && typeof raw === "object") {
      if (raw["link clicks"] !== undefined) return Number(raw["link clicks"] || 0);
      if (raw.link_clicks !== undefined) return Number(raw.link_clicks || 0);
      if (raw.other !== undefined) return Number(raw.other || 0);
      if (raw.total !== undefined) return Number(raw.total || 0);
      return Object.values(raw).reduce((sum, value) => sum + Number(value || 0), 0);
    }
  }
  return 0;
}

function analyzeFacebookImage(post, message) {
  const text = `${message || ""} ${post.story || ""} ${post.name || ""}`.toLowerCase();
  const tags = [];
  const push = (label, regex) => {
    if (regex.test(text)) tags.push(label);
  };
  push("мужчина", /муж|сын|отец|дед|зять|брат|мужчина/i);
  push("женщина", /жен|мать|дочь|свекров|невест|бабуш|сестра|жена/i);
  push("пожилой человек", /пожил|стар|пенси|бабуш|дед|мать|свекров/i);
  push("семейная сцена", /сем|мать|сын|дочь|свекров|невест|родител|дет/i);
  push("конфликт", /ссор|измен|обид|тайн|наслед|молч|скандал|развод/i);
  push("радость", /радост|улыб|счаст|тепл|простил/i);
  push("кухня", /кухн|стол|чай|ужин/i);
  push("улица", /улиц|двор|дорог|останов/i);
  push("больница", /больниц|врач|палат|коридор/i);
  push("дом", /дом|квартир|комнат|подъезд/i);
  if (post.full_picture || post.image_url) tags.push("есть изображение");
  return {
    has_image: Boolean(post.full_picture || post.image_url),
    tags: [...new Set(tags)],
    people_hint: tags.includes("семейная сцена") ? "1-3 человека, семейная сцена" : tags.includes("пожилой человек") ? "пожилой персонаж" : "люди не определены",
    age_hint: tags.includes("пожилой человек") ? "55-75" : "40-65",
    emotion_hint: tags.includes("конфликт") ? "напряжение, тревога" : tags.includes("радость") ? "радость, семейное тепло" : detectEmotion(message),
    scene_hint: tags.find((tag) => ["кухня", "улица", "больница", "дом"].includes(tag)) || "бытовая сцена",
    realism_hint: post.full_picture || post.image_url ? "нужна ручная проверка реалистичности изображения" : "изображение не найдено"
  };
}

function enrichFacebookPostAnalysis(post) {
  const message = post.message || "";
  return {
    detected_topic: post.detected_topic || detectTopic(message),
    detected_emotion: post.detected_emotion || detectEmotion(message),
    image_analysis: post.image_analysis && Object.keys(post.image_analysis).length
      ? post.image_analysis
      : analyzeFacebookImage(post, message),
    text_length: message.length,
    paragraphs_count: message.split(/\n+/).filter((part) => part.trim()).length || 1
  };
}

function normalizeFacebookPost(post, existing) {
  const attachmentUrl = post.attachments?.data?.find((item) => item?.url)?.url || "";
  const likesAvailable = post.reactions?.summary?.total_count !== undefined || post.likes?.summary?.total_count !== undefined;
  const commentsAvailable = post.comments?.summary?.total_count !== undefined;
  const sharesAvailable = post.shares?.count !== undefined;
  const insightsAvailable = Array.isArray(post.insights?.data) && post.insights.data.length > 0;
  const likes = likesAvailable
    ? Number(post.reactions?.summary?.total_count ?? post.likes?.summary?.total_count ?? 0)
    : Number(existing?.likes_count || existing?.likes || 0);
  const comments = commentsAvailable
    ? Number(post.comments?.summary?.total_count || 0)
    : Number(existing?.comments_count || existing?.comments || 0);
  const shares = sharesAvailable
    ? Number(post.shares?.count || 0)
    : Number(existing?.shares_count || existing?.shares || 0);
  const reach = insightsAvailable
    ? Number(insightValue(post.insights, ["post_impressions_unique", "post_impressions"]) || 0)
    : Number(existing?.reach_count || existing?.reach || 0);
  const linkClicks = insightsAvailable
    ? Number(insightValue(post.insights, ["post_clicks_by_type", "post_clicks"]) || 0)
    : Number(existing?.link_clicks_count || existing?.link_clicks || 0);
  const score = likes + comments * 3 + shares * 5 + linkClicks * 5;
  const now = new Date().toISOString();
  const analysis = enrichFacebookPostAnalysis({ ...existing, ...post, image_url: post.full_picture || attachmentUrl || existing?.image_url || "" });
  return {
    id: existing?.id || crypto.randomUUID(),
    facebook_post_id: post.id,
    message: post.message || "",
    permalink_url: post.permalink_url || "",
    image_url: post.full_picture || attachmentUrl || existing?.image_url || "",
    detected_topic: analysis.detected_topic,
    detected_emotion: analysis.detected_emotion,
    image_analysis: analysis.image_analysis,
    text_length: analysis.text_length,
    paragraphs_count: analysis.paragraphs_count,
    published_at: post.created_time || "",
    likes_count: likes,
    comments_count: comments,
    shares_count: shares,
    reach_count: reach,
    link_clicks_count: linkClicks,
    total_score: score,
    created_at: existing?.created_at || now,
    updated_at: now,
    // Backward-compatible aliases for older admin code during refreshes.
    created_time: post.created_time || "",
    likes,
    comments,
    shares,
    reach,
    link_clicks: linkClicks,
    score
  };
}

async function fetchFacebookPostInsights(postId, token) {
  const metrics = "post_impressions_unique,post_clicks,post_clicks_by_type";
  const url = `https://graph.facebook.com/${FACEBOOK_GRAPH_VERSION}/${postId}/insights?metric=${encodeURIComponent(metrics)}&access_token=${token}`;
  try {
    const { response, data } = await graphFetchJson(url, "post-insights", 12000);
    if (!response.ok || data.error) return { data: [] };
    return data;
  } catch {
    return { data: [] };
  }
}

async function checkFacebookConnection(req) {
  const config = facebookConfigStatus(req);
  if (!config.configured) {
    facebookLog("check", { selected_page_id: config.page_id, page_access_token: config.has_page_access_token, missing: config.missing });
    return {
      ok: false,
      configured: false,
      missing: config.missing,
      code: "facebook_config_missing",
      message: `Facebook Integration не настроена: ${config.missing.join(", ")}. Reconnect Facebook or set Page ID/Page Access Token.`
    };
  }

  const { pageId, pageAccessToken, pageAccessTokenSource } = facebookCredentials(req);
  if (!pageId) return { ok: false, code: "page_id_missing", message: "Facebook Page ID is missing. Select a Page after OAuth." };
  if (!pageAccessToken) return { ok: false, code: "page_access_token_missing", message: "Facebook Page Access Token is missing. Reconnect Facebook and grant Page permissions." };
  const token = encodeURIComponent(pageAccessToken);
  const url = `https://graph.facebook.com/${FACEBOOK_GRAPH_VERSION}/${pageId}?fields=id,name&access_token=${token}`;
  const { response, data } = await graphFetchJson(url, "check");
  facebookLog("check-token-source", { selected_page_id: pageId, page_token_source: pageAccessTokenSource });
  if (!response.ok || data.error) {
    return {
      ok: false,
      configured: true,
      code: "meta_api_error",
      meta_status: response.status,
      message: data.error?.message || "Meta Graph API вернул ошибку подключения."
    };
  }
  return {
    ok: true,
    configured: true,
    page: { id: data.id, name: data.name },
    message: `Подключение работает. Страница: ${data.name || data.id}.`
  };
}

async function fetchFacebookPostsPage(url, token, existingPosts, options = {}) {
  const { response, data } = await graphFetchJson(url, "posts-page", 20000);
  if (!response.ok || data.error) {
    const error = new Error(data.error?.message || "Meta Graph API could not load posts.");
    error.metaStatus = response.status;
    error.metaError = safeMetaErrorObject(data.error);
    throw error;
  }
  const postsWithInsights = options.fetchInsights
    ? await Promise.all((data.data || []).map(async (post) => ({
        ...post,
        insights: await fetchFacebookPostInsights(post.id, token)
      })))
    : (data.data || []);
  return {
    posts: postsWithInsights.map((post) => normalizeFacebookPost(post, existingPosts.find((item) => item.facebook_post_id === post.id))),
    next: data.paging?.next || ""
  };
}

function facebookPostsEndpoint(pageId, edge, fields = facebookFeedFields, limit = "25", after = "") {
  return metaEndpoint(`/${pageId}/${edge}`, {
    ...(fields ? { fields } : {}),
    limit,
    ...(after ? { after } : {})
  });
}

async function requestFacebookPostsEdge(pageId, pageAccessToken, edge, limit = "25", fieldProfile = facebookPostFieldProfiles[0], after = "") {
  const fields = fieldProfile.fields;
  const endpoint = facebookPostsEndpoint(pageId, edge, fields, limit);
  const params = new URLSearchParams({
    ...(fields ? { fields } : {}),
    limit,
    ...(after ? { after } : {}),
    access_token: pageAccessToken
  });
  const url = `https://graph.facebook.com/${FACEBOOK_GRAPH_VERSION}/${pageId}/${edge}?${params.toString()}`;
  const { response, data } = await graphFetchJson(url, `posts-${edge}`, 20000);
  return {
    edge,
    endpoint,
    graph_api_version: FACEBOOK_GRAPH_VERSION,
    field_profile: fieldProfile.name,
    fields,
    resumed_from_cursor: Boolean(after),
    status: response.status,
    ok: response.ok && !data.error,
    error: safeMetaErrorObject(data.error),
    posts_count: Array.isArray(data.data) ? data.data.length : 0,
    data,
    paging_next: data.paging?.next || ""
  };
}

function publicPostsAttempt(attempt, pageId, tokenSource, pageTasks) {
  return {
    endpoint_name: attempt.edge,
    endpoint: attempt.endpoint,
    graph_api_version: attempt.graph_api_version,
    field_profile: attempt.field_profile,
    fields: attempt.fields,
    resumed_from_cursor: attempt.resumed_from_cursor,
    page_id: pageId,
    token_source: tokenSource,
    token_type: "page_access_token",
    page_tasks: pageTasks,
    status: attempt.status,
    ok: attempt.ok,
    error: attempt.error,
    posts_count: attempt.posts_count
  };
}

function facebookPagingCursor(nextUrl = "") {
  if (!nextUrl) return "";
  try {
    return new URL(nextUrl).searchParams.get("after") || "";
  } catch {
    return "";
  }
}

async function loadAndSavePaginatedFacebookPosts({ selectedAttempt, pageAccessToken, attempts, refresh, pageId, pageAccessTokenSource, fields, options = {} }) {
  const startedAt = Date.now();
  const maxPages = Math.max(1, Math.min(Number(options.maxPages || process.env.FACEBOOK_SYNC_MAX_PAGES || 25), 25));
  const maxPosts = Math.max(1, Math.min(Number(options.maxPosts || process.env.FACEBOOK_SYNC_MAX_POSTS || 625), 625));
  const timeoutMs = Math.max(5000, Math.min(Number(options.timeoutMs || process.env.FACEBOOK_SYNC_TIMEOUT_MS || 25000), 28000));
  const token = encodeURIComponent(pageAccessToken);
  const existingPosts = readFacebookPosts();
  const fetchedPosts = [];
  let pages = 1;
  let nextUrl = selectedAttempt.paging_next;

  try {
    const firstPostsWithInsights = await Promise.all((selectedAttempt.data.data || []).map(async (post) => ({
      ...post,
      insights: await fetchFacebookPostInsights(post.id, token)
    })));
    fetchedPosts.push(...firstPostsWithInsights.map((post) =>
      normalizeFacebookPost(post, existingPosts.find((item) => item.facebook_post_id === post.id))
    ));
  } catch (error) {
    return {
      ok: false,
      configured: true,
      posts: [],
      code: "facebook_posts_normalize_failed",
      message: safeMetaError(error),
      diagnostics: { selected_endpoint: selectedAttempt.edge, selected_field_profile: selectedAttempt.field_profile, attempts }
    };
  }

  try {
    while (nextUrl && pages < maxPages && fetchedPosts.length < maxPosts && Date.now() - startedAt < timeoutMs) {
      const page = await fetchFacebookPostsPage(nextUrl, token, [...existingPosts, ...fetchedPosts], { fetchInsights: false });
      const remaining = maxPosts - fetchedPosts.length;
      fetchedPosts.push(...page.posts.slice(0, remaining));
      nextUrl = page.next;
      pages += 1;
    }
  } catch (error) {
    return {
      ok: false,
      configured: true,
      posts: [],
      code: "meta_api_error",
      message: error.message || "Meta Graph API could not load paginated posts.",
      meta_status: error.metaStatus || null,
      diagnostics: {
        graph_api_version: FACEBOOK_GRAPH_VERSION,
        selected_endpoint: selectedAttempt.edge,
        selected_field_profile: selectedAttempt.field_profile,
        endpoint: selectedAttempt.endpoint,
        fields,
        selected_page_id: pageId,
        token_type: "page_access_token",
        page_token_source: pageAccessTokenSource,
        page_tasks: refresh.page_tasks || [],
        uses_env_token: false,
        meta_status: error.metaStatus || null,
        meta_error: error.metaError || null,
        attempts
      }
    };
  }

  const incomingById = new Map();
  let duplicateInApi = 0;
  for (const post of fetchedPosts) {
    if (!post.facebook_post_id) continue;
    if (incomingById.has(post.facebook_post_id)) {
      duplicateInApi += 1;
      continue;
    }
    incomingById.set(post.facebook_post_id, post);
  }

  const mergedById = new Map(existingPosts.map((post) => [post.facebook_post_id, post]));
  let savedNew = 0;
  let updatedExisting = 0;
  for (const [postId, post] of incomingById.entries()) {
    const existing = mergedById.get(postId);
    if (existing) {
      updatedExisting += 1;
      mergedById.set(postId, {
        ...post,
        created_at: existing.created_at || post.created_at
      });
    } else {
      savedNew += 1;
      mergedById.set(postId, post);
    }
  }

  const skippedDuplicates = updatedExisting + duplicateInApi;
  const merged = [...mergedById.values()].sort((a, b) => b.total_score - a.total_score);
  await writeFacebookPosts(merged);
  const autoSync = await autoSyncProjectBrainV2({ sources: ["facebook"], reason: "facebook_posts_loaded" });
  const datedPosts = merged
    .filter((item) => item.published_at)
    .sort((a, b) => new Date(a.published_at) - new Date(b.published_at));
  const postsWithReach = merged.filter((item) => Number(item.reach_count || 0) > 0).length;
  const postsWithLinkClicks = merged.filter((item) => Number(item.link_clicks_count || 0) > 0).length;

  const stoppedByTimeout = Boolean(nextUrl && Date.now() - startedAt >= timeoutMs);
  const stoppedByMaxPosts = Boolean(nextUrl && fetchedPosts.length >= maxPosts);
  const nextCursor = facebookPagingCursor(nextUrl);
  if (options.allPages && options.res && options.req) {
    await saveFacebookConnection({
      ...(refresh.connection || {}),
      posts_sync_cursor: nextCursor,
      posts_sync_edge: selectedAttempt.edge,
      posts_sync_field_profile: selectedAttempt.field_profile,
      posts_sync_complete: !nextUrl,
      posts_sync_updated_at: new Date().toISOString()
    }, null, options.req);
  }
  return {
    ok: true,
    configured: true,
    posts: merged,
    summary: {
      loaded_posts: fetchedPosts.length,
      stored_posts: merged.length,
      saved_new_posts: savedNew,
      skipped_duplicates: skippedDuplicates,
      updated_existing_posts: updatedExisting,
      duplicate_posts_in_api: duplicateInApi,
      pages_loaded: pages,
      max_pages: maxPages,
      max_posts: maxPosts,
      stopped_by_timeout: stoppedByTimeout,
      stopped_by_max_posts: stoppedByMaxPosts,
      first_published_at: datedPosts[0]?.published_at || null,
      last_published_at: datedPosts[datedPosts.length - 1]?.published_at || null,
      data_completeness: {
        text_and_date: merged.length,
        reach_available: postsWithReach,
        link_clicks_available: postsWithLinkClicks,
        reach_unavailable: Math.max(0, merged.length - postsWithReach),
        link_clicks_unavailable: Math.max(0, merged.length - postsWithLinkClicks),
        demo_records: 0
      },
      auto_sync: {
        story_dna_count: autoSync.story_dna_count,
        confidence_score: autoSync.confidence_score,
        last_learning_time: autoSync.last_learning_time
      },
      has_more: Boolean(nextUrl),
      history_complete: !nextUrl,
      history_cursor_saved: Boolean(nextCursor),
      resumed_from_cursor: Boolean(options.resumeCursor),
      selected_endpoint: selectedAttempt.edge,
      selected_field_profile: selectedAttempt.field_profile,
      attempts
    },
    message: `Loaded ${fetchedPosts.length} posts. Saved new ${savedNew} posts. Skipped duplicates ${skippedDuplicates} posts. Updated existing ${updatedExisting} posts.`
  };
}

function graphDataCount(data) {
  if (Array.isArray(data?.data)) return data.data.length;
  if (data && typeof data === "object" && !data.error) return 1;
  return 0;
}

async function graphProbe({ label, path: graphPath, params = {}, token, tokenType, tokenSource, grantedScopes, pageId, pageTasks }) {
  const endpoint = metaEndpoint(graphPath, params);
  const base = {
    label,
    endpoint,
    status: null,
    graph_api_version: FACEBOOK_GRAPH_VERSION,
    token_source: tokenSource,
    token_type: tokenType,
    granted_scopes: grantedScopes || [],
    page_id: pageId || "",
    page_tasks: pageTasks || [],
    meta_error: null,
    data_count: 0
  };
  if (!token) {
    return {
      ...base,
      code: "token_missing",
      meta_error: { message: `${tokenType} is missing for this probe.` }
    };
  }
  const url = `https://graph.facebook.com/${FACEBOOK_GRAPH_VERSION}${graphPath}?${new URLSearchParams({
    ...params,
    access_token: token
  }).toString()}`;
  const { response, data } = await graphFetchJson(url, `graph-test-${label}`, 20000);
  return {
    ...base,
    status: response.status,
    ok: response.ok && !data.error,
    meta_error: safeMetaErrorObject(data.error),
    data_count: graphDataCount(data),
    sample_keys: data && typeof data === "object" ? Object.keys(data).filter((key) => key !== "paging").slice(0, 12) : []
  };
}

async function runFacebookGraphTestFull(req, res) {
  const refresh = await refreshOAuthPageConnection(req, res);
  const connection = refresh.connection;
  const { pageId, pageAccessToken, pageAccessTokenSource } = facebookOAuthPageCredentialsFromConnection(connection);
  const userToken = connection.user_token || "";
  const userTokenDebug = await debugFacebookToken(userToken, "user");
  const pageTokenDebug = await debugFacebookToken(pageAccessToken, "page");
  const userScopes = userTokenDebug.debug?.scopes || connection.granted_permissions || [];
  const pageScopes = pageTokenDebug.debug?.scopes || [];
  const pageTasks = refresh.page_tasks || pageTasksForConnection(connection, pageId);
  const probes = [
    await graphProbe({
      label: "me_page_token",
      path: "/me",
      token: pageAccessToken,
      tokenType: "page_access_token",
      tokenSource: pageAccessTokenSource,
      grantedScopes: pageScopes,
      pageId,
      pageTasks
    }),
    await graphProbe({
      label: "me_accounts_user_token",
      path: "/me/accounts",
      params: { fields: "id,name,tasks,category,access_token" },
      token: userToken,
      tokenType: "user_access_token",
      tokenSource: userToken ? "oauth" : "",
      grantedScopes: userScopes,
      pageId,
      pageTasks
    }),
    await graphProbe({
      label: "page_object",
      path: `/${pageId}`,
      params: { fields: "id,name,category,fan_count" },
      token: pageAccessToken,
      tokenType: "page_access_token",
      tokenSource: pageAccessTokenSource,
      grantedScopes: pageScopes,
      pageId,
      pageTasks
    }),
    await graphProbe({
      label: "page_posts",
      path: `/${pageId}/posts`,
      params: { limit: "1" },
      token: pageAccessToken,
      tokenType: "page_access_token",
      tokenSource: pageAccessTokenSource,
      grantedScopes: pageScopes,
      pageId,
      pageTasks
    }),
    await graphProbe({
      label: "page_published_posts",
      path: `/${pageId}/published_posts`,
      params: { limit: "1" },
      token: pageAccessToken,
      tokenType: "page_access_token",
      tokenSource: pageAccessTokenSource,
      grantedScopes: pageScopes,
      pageId,
      pageTasks
    })
  ];
  const successfulReadEdge = probes.find((probe) =>
    ["page_posts", "page_published_posts"].includes(probe.label) && probe.ok
  );
  return {
    ok: Boolean(successfulReadEdge),
    graph_api_version: FACEBOOK_GRAPH_VERSION,
    page_id: pageId,
    token_source: pageAccessTokenSource,
    token_type: "page_access_token",
    user_token_present: Boolean(userToken),
    page_token_present: Boolean(pageAccessToken),
    page_token_valid: Boolean(pageTokenDebug.debug?.is_valid),
    page_token_belongs_to_selected_page: Boolean(pageId && (pageTokenDebug.debug?.profile_id === pageId || pageTokenDebug.debug?.user_id === pageId)),
    page_tasks: pageTasks,
    me_accounts_refresh: {
      status: refresh.meta_status,
      error: refresh.meta_error,
      refreshed: refresh.refreshed,
      accounts: refresh.accounts || []
    },
    user_token_debug: userTokenDebug,
    page_token_debug: pageTokenDebug,
    successful_endpoint: successfulReadEdge?.endpoint || "",
    probes,
    final_diagnosis: successfulReadEdge ? null : {
      code_ok: true,
      token_valid: Boolean(pageTokenDebug.debug?.is_valid),
      permissions_granted: pageScopes.includes("pages_read_engagement") || userScopes.includes("pages_read_engagement"),
      likely_reason: "Meta accepted OAuth but rejected all Page read edges. This usually means the app needs Advanced Access/App Review for pages_read_engagement/read_insights, Page Public Content Access for public content, Live mode for non-role users, or Business Verification.",
      manual_steps: [
        "Meta Developers -> App Review -> Permissions and Features: search pages_read_engagement and request Advanced Access.",
        "Meta Developers -> App Review -> Permissions and Features: search read_insights and request Advanced Access if analytics are needed.",
        "Meta Developers -> App Review -> Permissions and Features: search Page Public Content Access and request it if reading public Page content is required.",
        "Meta Developers -> App settings -> Basic: confirm the app is Live for users outside app roles.",
        "Meta Developers -> Roles: confirm the Facebook account is Developer/Admin/Tester and also has Page tasks on the selected Page.",
        "Meta Business Settings: complete Business Verification if Meta asks for it during permission review."
      ]
    }
  };
}

async function debugFacebookPostsRequest(req) {
  const debugAll = await debugAllFacebookPostEndpoints(req);
  const firstAttempt = debugAll.attempts?.[0] || null;
  const successfulAttempt = debugAll.attempts?.find((attempt) => attempt.ok) || null;
  return {
    ok: Boolean(successfulAttempt),
    endpoint: successfulAttempt?.endpoint || firstAttempt?.endpoint || "",
    old_endpoint: debugAll.legacy_endpoint || "",
    graph_api_version: FACEBOOK_GRAPH_VERSION,
    fields: facebookFeedFields,
    page_id: debugAll.page_id,
    token_source: debugAll.token_source,
    token_type: "page_access_token",
    uses_env_token: false,
    page_token_valid: debugAll.page_token_valid,
    page_token_belongs_to_selected_page: debugAll.page_token_belongs_to_selected_page,
    meta_status: successfulAttempt?.status || firstAttempt?.status || null,
    meta_error: successfulAttempt ? null : (firstAttempt?.error || null),
    posts_count: successfulAttempt?.posts_count || 0,
    selected_endpoint: successfulAttempt?.endpoint_name || "",
    attempts: debugAll.attempts,
    final_diagnosis: debugAll.final_diagnosis,
    message: successfulAttempt
      ? `Facebook ${successfulAttempt.endpoint_name} request works. Posts returned: ${successfulAttempt.posts_count}.`
      : debugAll.message
  };
}

async function debugAllFacebookPostEndpoints(req, res) {
  const refresh = await refreshOAuthPageConnection(req, res);
  const { pageId, pageAccessToken, pageAccessTokenSource } = facebookOAuthPageCredentialsFromConnection(refresh.connection);
  const userToken = refresh.connection.user_token || "";
  const userTokenDebug = await debugFacebookToken(userToken, "user");
  const pageTokenDebug = await debugFacebookToken(pageAccessToken, "page");
  let pageTokenMe = null;
  let pageTokenBelongsToSelectedPage = false;
  if (pageAccessToken) {
    const meUrl = `https://graph.facebook.com/${FACEBOOK_GRAPH_VERSION}/me?${new URLSearchParams({
      fields: "id,name",
      access_token: pageAccessToken
    }).toString()}`;
    const { response, data } = await graphFetchJson(meUrl, "posts-debug-page-token-me", 15000);
    pageTokenMe = {
      meta_status: response.status,
      id: data.id || "",
      name: data.name || "",
      error: safeMetaErrorObject(data.error)
    };
    pageTokenBelongsToSelectedPage = Boolean(pageId && data.id === pageId);
  }
  const base = {
    ok: false,
    graph_api_version: FACEBOOK_GRAPH_VERSION,
    page_id: pageId,
    token_source: pageAccessTokenSource,
    token_type: "page_access_token",
    uses_env_token: false,
    page_tasks: refresh.page_tasks || [],
    me_accounts: {
      status: refresh.meta_status,
      error: refresh.meta_error,
      accounts: refresh.accounts || []
    },
    page_token_refreshed_from_me_accounts: refresh.refreshed,
    user_token_present: Boolean(userToken),
    page_token_present: Boolean(pageAccessToken),
    page_token_valid: Boolean(pageTokenDebug.debug?.is_valid),
    page_token_belongs_to_selected_page: pageTokenBelongsToSelectedPage,
    page_token_me: pageTokenMe,
    user_token_debug: userTokenDebug,
    page_token_debug: pageTokenDebug,
    legacy_endpoint: pageId ? facebookPostsEndpoint(pageId, "posts", facebookLegacyPostsFields, "25") : "",
    attempts: [],
    selected_endpoint: "",
    posts_count: 0,
    final_diagnosis: null,
    message: ""
  };
  if (!pageId || !pageAccessToken) {
    return {
      ...base,
      code: "facebook_oauth_page_token_missing",
      message: "OAuth Page ID or OAuth Page Access Token is missing. Reconnect Facebook and select the Page again.",
      final_diagnosis: {
        code_ok: true,
        token_valid: base.page_token_valid,
        permissions_granted: false,
        likely_reason: "OAuth Page token is missing in this browser session.",
        manual_steps: ["Reconnect Facebook", "Select the target Page", "Run Debug Load Posts again"]
      }
    };
  }
  for (const edge of facebookPostEndpointOrder) {
    for (const fieldProfile of facebookPostFieldProfiles) {
      const attempt = await requestFacebookPostsEdge(pageId, pageAccessToken, edge, "25", fieldProfile);
      const publicAttempt = publicPostsAttempt(attempt, pageId, pageAccessTokenSource, refresh.page_tasks || []);
      base.attempts.push(publicAttempt);
      if (attempt.ok) {
        return {
          ...base,
          ok: true,
          selected_endpoint: edge,
          selected_field_profile: fieldProfile.name,
          posts_count: attempt.posts_count,
          message: `Facebook ${edge} request works with ${fieldProfile.name} fields. Posts returned: ${attempt.posts_count}.`
        };
      }
    }
  }
  return {
    ...base,
    code: "all_facebook_post_edges_failed",
    message: "All Facebook post read endpoints failed. Code path is using OAuth Page Access Token, but Meta rejected published_posts and posts.",
    final_diagnosis: {
      code_ok: true,
      token_valid: base.page_token_valid,
      token_belongs_to_selected_page: base.page_token_belongs_to_selected_page,
      permissions_granted: base.page_token_debug?.debug?.scopes?.includes("pages_read_engagement") || false,
      likely_reason: "Meta requires App Review, Live mode, Business verification, or Page Public Content Access for this app/page combination.",
      manual_steps: [
        "Meta Developers -> App Review -> Permissions and Features: request Advanced Access for pages_read_engagement and read_insights.",
        "Meta Developers -> App settings -> Basic: verify app is in Live mode when testing outside app roles.",
        "Meta Business verification: complete verification if Meta requires it for Page permissions.",
        "Permissions and Features: request Page Public Content Access if the app must read pages it does not fully manage.",
        "Roles: confirm the Facebook account is Admin/Developer/Tester and has Page tasks CREATE_CONTENT, MANAGE, MODERATE, ANALYZE."
      ]
    }
  };
}

async function loadFacebookPosts(req, options = {}) {
  const refresh = await refreshOAuthPageConnection(req, options.allPages ? null : options.res);
  const { pageId, pageAccessToken, pageAccessTokenSource } = facebookOAuthPageCredentialsFromConnection(refresh.connection);
  const missing = [
    !pageId ? "OAuth Page ID" : "",
    !pageAccessToken ? "OAuth Page Access Token" : ""
  ].filter(Boolean);
  if (missing.length) {
    facebookLog("posts", {
      graph_api_version: FACEBOOK_GRAPH_VERSION,
      selected_page_id: pageId,
      page_token_source: pageAccessTokenSource,
      missing
    });
    return {
      ok: false,
      configured: false,
      missing,
      posts: [],
      code: "facebook_oauth_page_token_missing",
      message: `Cannot load posts: ${missing.join(", ")}. Reconnect Facebook and select the Page again. Load Page Posts uses only OAuth Page Access Token, not env token.`,
      diagnostics: {
        graph_api_version: FACEBOOK_GRAPH_VERSION,
        old_endpoint: pageId ? metaEndpoint(`/${pageId}/posts`, { fields: facebookLegacyPostsFields, limit: "25" }) : "",
        new_endpoint: pageId ? metaEndpoint(`/${pageId}/published_posts`, { fields: facebookFeedFields, limit: "25" }) : "",
        fallback_endpoint: pageId ? metaEndpoint(`/${pageId}/posts`, { fields: facebookFeedFields, limit: "25" }) : "",
        fields: facebookFeedFields,
        selected_page_id: pageId,
        token_type: "page_access_token",
        page_token_source: pageAccessTokenSource || "",
        page_tasks: refresh.page_tasks || [],
        me_accounts: {
          status: refresh.meta_status,
          error: refresh.meta_error,
          accounts: refresh.accounts || []
        },
        uses_env_token: false
      }
    };
  }
  const limit = "25";
  const attempts = [];
  let selectedAttempt = null;
  let resumeCursor = options.allPages ? String(refresh.connection?.posts_sync_cursor || "") : "";
  const storedEdge = String(refresh.connection?.posts_sync_edge || "");
  const storedFieldProfile = String(refresh.connection?.posts_sync_field_profile || "");

  const tryPostEdges = async (cursor, edges, fieldProfiles) => {
    for (const edge of edges) {
      for (const fieldProfile of fieldProfiles) {
        const attempt = await requestFacebookPostsEdge(pageId, pageAccessToken, edge, limit, fieldProfile, cursor);
        const publicAttempt = publicPostsAttempt(attempt, pageId, pageAccessTokenSource, refresh.page_tasks || []);
        attempts.push(publicAttempt);
        facebookLog("posts-fallback-attempt", {
          graph_api_version: FACEBOOK_GRAPH_VERSION,
          endpoint_url: attempt.endpoint,
          field_profile: attempt.field_profile,
          selected_page_id: pageId,
          page_token_source: pageAccessTokenSource,
          page_tasks: (refresh.page_tasks || []).join(","),
          resumed_from_cursor: Boolean(cursor),
          status: attempt.status,
          ok: attempt.ok,
          posts_count: attempt.posts_count,
          meta_error: attempt.error?.message || ""
        });
        if (attempt.ok) return attempt;
      }
    }
    return null;
  };

  const resumeEdges = resumeCursor && facebookPostEndpointOrder.includes(storedEdge)
    ? [storedEdge]
    : facebookPostEndpointOrder;
  const matchingProfiles = resumeCursor
    ? facebookPostFieldProfiles.filter((profile) => profile.name === storedFieldProfile)
    : facebookPostFieldProfiles;
  selectedAttempt = await tryPostEdges(
    resumeCursor,
    resumeEdges,
    matchingProfiles.length ? matchingProfiles : facebookPostFieldProfiles
  );

  if (!selectedAttempt && resumeCursor) {
    facebookLog("posts-history-cursor-reset", {
      graph_api_version: FACEBOOK_GRAPH_VERSION,
      selected_page_id: pageId,
      page_token_source: pageAccessTokenSource,
      reason: "stored_cursor_rejected"
    });
    await saveFacebookConnection({
      ...(refresh.connection || {}),
      posts_sync_cursor: "",
      posts_sync_edge: "",
      posts_sync_field_profile: "",
      posts_sync_complete: false,
      posts_sync_updated_at: new Date().toISOString()
    }, null, req);
    resumeCursor = "";
    selectedAttempt = await tryPostEdges("", facebookPostEndpointOrder, facebookPostFieldProfiles);
  }

  if (!selectedAttempt) {
    const pageTokenDebug = await debugFacebookToken(pageAccessToken, "page");
    return {
      ok: false,
      configured: true,
      posts: [],
      code: "all_facebook_post_edges_failed",
    message: "All Facebook post read endpoints failed. OAuth Page token is valid/granted, but Meta rejected published_posts and posts.",
      meta_status: attempts[0]?.status || null,
      diagnostics: {
        requested_scopes: facebookReadPermissions,
        selected_page_id: pageId,
        token_type: "page_access_token",
        page_token_source: pageAccessTokenSource,
        page_tasks: refresh.page_tasks || [],
        me_accounts: {
          status: refresh.meta_status,
          error: refresh.meta_error,
          accounts: refresh.accounts || []
        },
        uses_env_token: false,
        graph_api_version: FACEBOOK_GRAPH_VERSION,
        fields: facebookFeedFields,
        attempts,
        page_token_debug: pageTokenDebug,
        final_diagnosis: {
          code_ok: true,
          token_valid: Boolean(pageTokenDebug.debug?.is_valid),
          permissions_granted: pageTokenDebug.debug?.scopes?.includes("pages_read_engagement") || false,
          likely_reason: "Meta requires App Review, Live mode, Business verification, or Page Public Content Access for this app/page combination.",
          manual_steps: [
            "Meta Developers -> App Review -> Permissions and Features: request Advanced Access for pages_read_engagement and read_insights.",
            "Meta Developers -> App settings -> Basic: verify app is Live if testing outside app roles.",
            "Meta Business verification: complete verification if Meta requires it for Page permissions.",
            "Permissions and Features: request Page Public Content Access if the app must read pages it does not fully manage.",
            "Roles: confirm the Facebook account is Admin/Developer/Tester and has Page tasks CREATE_CONTENT, MANAGE, MODERATE, ANALYZE."
          ]
        }
      }
    };
  }

  return await loadAndSavePaginatedFacebookPosts({
    selectedAttempt,
    pageAccessToken,
    attempts,
    refresh,
    pageId,
    pageAccessTokenSource,
    fields: selectedAttempt.fields,
    options: { ...options, req, resumeCursor }
  });

}

function send(res, status, body, type = "text/html; charset=utf-8") {
  res.writeHead(status, { "content-type": type });
  res.end(body);
}

function sendJson(res, status, data) {
  send(res, status, JSON.stringify(data), "application/json; charset=utf-8");
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 1_000_000) {
        req.destroy();
        reject(new Error("Payload is too large"));
      }
    });
    req.on("end", () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (error) {
        reject(error);
      }
    });
  });
}

function requestQuery(req) {
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  return Object.fromEntries(url.searchParams.entries());
}

const privateEditorWebPages = new Set([
  "/admin", "/facebook-setup-wizard", "/facebook-connect", "/audience-insights", "/telegram-center",
  "/project-brain", "/style-brain", "/emotion-engine", "/content-safety", "/editorial-board",
  "/ai-autopilot", "/ai-autopilot-v1", "/production-status", "/auth/facebook/start", "/auth/facebook/callback"
]);

function storyEditorWebIsPrivate() {
  return Boolean(process.env.VERCEL || process.env.NODE_ENV === "production" || process.env.STORY_TEXT_PROVIDER === "openai" ||
    process.env.ENABLE_OPENAI_STORIES === "true" || process.env.EDITOR_ADMIN_PASSWORD);
}

function requireStoryEditorWebOwner(req, res) {
  const password = process.env.EDITOR_ADMIN_PASSWORD;
  if (!password || req.headers["sec-fetch-site"] === "cross-site") {
    res.writeHead(403, { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" });
    res.end("Редактор доступен владельцу в Telegram.");
    return false;
  }
  const supplied = String(req.headers.authorization || "");
  const expected = "Basic " + Buffer.from("editor:" + password).toString("base64");
  if (crypto.timingSafeEqual(
    crypto.createHash("sha256").update(supplied).digest(),
    crypto.createHash("sha256").update(expected).digest()
  )) {
    res.setHeader("cache-control", "no-store");
    return true;
  }
  res.writeHead(401, {
    "content-type": "text/plain; charset=utf-8",
    "www-authenticate": 'Basic realm="Story editor", charset="UTF-8"',
    "cache-control": "no-store"
  });
  res.end("Требуется вход в редактор.");
  return false;
}

async function handleApi(req, res, pathname) {
  if (pathname === "/api/telegram/status" && req.method === "GET") {
    const config = telegramConfigStatus();
    let bot = { ok: false, username: "" };
    if (config.has_bot_token) bot = await telegramBotInfo();
    return sendJson(res, 200, {
      ...config,
      ok: config.configured && bot.ok,
      bot_username: bot.username || "",
      bot_ok: bot.ok,
      message: config.configured
        ? (bot.ok ? "Telegram env is configured and bot token is valid." : "Telegram env exists, but bot token check failed.")
        : "Telegram is not configured. BOT_TOKEN and CHAT_ID are required."
    });
  }

  if (pathname === "/api/telegram/webhook" && req.method === "POST") {
    const expectedSecret = process.env.TELEGRAM_WEBHOOK_SECRET || "";
    const receivedSecret = String(req.headers["x-telegram-bot-api-secret-token"] || "");
    const verifiedSecret = Boolean(expectedSecret) &&
      crypto.timingSafeEqual(
        crypto.createHash("sha256").update(expectedSecret).digest(),
        crypto.createHash("sha256").update(receivedSecret).digest()
      );
    if ((expectedSecret || storyEditorWebIsPrivate()) && !verifiedSecret) {
      console.warn("Telegram webhook rejected: secret token mismatch.");
      return sendJson(res, 403, {
        ok: false,
        code: "telegram_webhook_unauthorized",
        message: "Telegram webhook secret token is invalid."
      });
    }
    try {
      if (storyEditorWebIsPrivate() && (!process.env.CHAT_ID || !process.env.BOT_TOKEN)) {
        return sendJson(res, 503, { ok: false, code: "telegram_owner_unconfigured" });
      }
      const update = await parseBody(req);
      const result = await handleTelegramUpdate(update, { trustedSource: verifiedSecret });
      return sendJson(res, 200, result);
    } catch (error) {
      console.warn(`Telegram webhook failed: ${error.message}`);
      return sendJson(res, 200, {
        ok: false,
        code: "telegram_webhook_failed",
        message: "Обработка команды не завершена."
      });
    }
  }

  if (pathname === "/api/telegram/set-webhook" && ["GET", "POST"].includes(req.method)) {
    return sendJson(res, 200, await setTelegramWebhook());
  }

  if (pathname === "/api/telegram/webhook-info" && req.method === "GET") {
    return sendJson(res, 200, await telegramWebhookInfo());
  }

  if (pathname === "/api/telegram/send-package" && req.method === "POST") {
    const expectedSecret = process.env.TELEGRAM_WEBHOOK_SECRET || "";
    const receivedSecret = String(req.headers["x-telegram-bot-api-secret-token"] || "");
    if (!expectedSecret || receivedSecret !== expectedSecret) {
      return sendJson(res, 403, {
        ok: false,
        code: "telegram_delivery_unauthorized",
        message: "Telegram package delivery requires the configured webhook secret."
      });
    }
    const payload = await parseBody(req);
    return sendJson(res, 200, await sendPublishingPackageToTelegram(
      payload.package_id || payload.package || payload.index || "1"
    ));
  }

  if (pathname === "/api/stories" && req.method === "GET") {
    return sendJson(res, 200, readStories().map((story) => storySummary(story, req)));
  }

  if (pathname === "/api/ai/story-writer" && req.method === "POST") {
    return sendJson(res, 200, buildStoryDraft(await parseBody(req), req));
  }

  if (pathname === "/api/ai/human-rewriter" && req.method === "POST") {
    const payload = await parseBody(req);
    return sendJson(res, 200, { rewritten_text: humanRewrite(payload.text) });
  }

  if (pathname === "/api/ai/image-creator" && req.method === "POST") {
    return sendJson(res, 200, buildImagePrompt(await parseBody(req)));
  }

  if (pathname === "/api/ai/facebook-post-optimizer" && req.method === "POST") {
    return sendJson(res, 200, optimizeFacebookPost(await parseBody(req)));
  }

  if (pathname === "/api/ai/comment-link-creator" && req.method === "POST") {
    return sendJson(res, 200, createCommentLink(await parseBody(req)));
  }

  if (pathname === "/api/ai/website-story-optimizer" && req.method === "POST") {
    return sendJson(res, 200, optimizeWebsiteStory(await parseBody(req)));
  }

  if (pathname === "/api/facebook/check" && req.method === "GET") {
    return sendJson(res, 200, await checkFacebookConnection(req));
  }

  if (pathname === "/api/facebook/status" && req.method === "GET") {
    return sendJson(res, 200, {
      ...facebookConfigStatus(req),
      stored_posts: readFacebookPosts().length,
      last_sync_at: readProjectBrain().updated_at || null
    });
  }

  if (pathname === "/api/facebook/permissions" && req.method === "GET") {
    try {
      return sendJson(res, 200, {
        ok: true,
        ...(await loadFacebookPermissionDiagnostics(req))
      });
    } catch (error) {
      return sendJson(res, 200, {
        ok: false,
        code: "permission_diagnostics_failed",
        message: safeMetaError(error)
      });
    }
  }

  if (pathname === "/api/facebook/token-debug" && req.method === "GET") {
    try {
      return sendJson(res, 200, await loadFacebookTokenDebug(req));
    } catch (error) {
      return sendJson(res, 200, {
        ok: false,
        code: "token_debug_failed",
        message: safeMetaError(error)
      });
    }
  }

  if (pathname === "/api/facebook/meta-config" && req.method === "GET") {
    return sendJson(res, 200, metaConfigSummary(req));
  }

  if (pathname === "/api/facebook/test-redirect" && req.method === "GET") {
    const redirectUri = configuredRedirectUri(req);
    const isLocalCallback = /^https?:\/\/(127\.0\.0\.1|localhost):4173\/auth\/facebook\/callback$/.test(redirectUri);
    return sendJson(res, 200, {
      ok: isLocalCallback,
      redirect_uri: redirectUri,
      message: isLocalCallback
        ? "OAuth Redirect URI выглядит правильно для локального проекта."
        : "Проверьте FACEBOOK_REDIRECT_URI. Для локального проекта используйте http://127.0.0.1:4173/auth/facebook/callback"
    });
  }

  if (pathname === "/api/facebook/posts" && req.method === "GET") {
    return sendJson(res, 200, await loadFacebookPosts(req, { res }));
  }

  if (pathname === "/api/facebook/posts-debug" && req.method === "GET") {
    try {
      return sendJson(res, 200, await debugFacebookPostsRequest(req));
    } catch (error) {
      return sendJson(res, 200, {
        ok: false,
        code: "posts_debug_failed",
        message: safeMetaError(error)
      });
    }
  }

  if (pathname === "/api/facebook/posts-debug-all" && req.method === "GET") {
    try {
      return sendJson(res, 200, await debugAllFacebookPostEndpoints(req, res));
    } catch (error) {
      return sendJson(res, 200, {
        ok: false,
        code: "posts_debug_all_failed",
        message: safeMetaError(error)
      });
    }
  }

  if (pathname === "/api/facebook/graph-test-full" && req.method === "GET") {
    try {
      return sendJson(res, 200, await runFacebookGraphTestFull(req, res));
    } catch (error) {
      return sendJson(res, 200, {
        ok: false,
        code: "graph_test_full_failed",
        message: safeMetaError(error)
      });
    }
  }

  if (pathname === "/api/facebook/refresh" && req.method === "GET") {
    return sendJson(res, 200, await loadFacebookPosts(req, { res }));
  }

  if (pathname === "/api/facebook/sync" && req.method === "GET") {
    return sendJson(res, 200, await loadFacebookPosts(req, { allPages: true, res }));
  }

  if (pathname === "/api/facebook/select-page" && req.method === "POST") {
    const payload = await parseBody(req);
    return sendJson(res, 200, selectFacebookPage(req, res, String(payload.page_id || "")));
  }

  if (pathname === "/api/facebook/analyze" && req.method === "GET") {
    const brain = await updateProjectBrain();
    return sendJson(res, 200, {
      ok: true,
      message: "Audience Analyst, Project Brain and AI Autopilot updated from loaded Facebook data.",
      audience: buildAudienceInsights(),
      project_brain: brain
    });
  }

  if (pathname === "/api/audience-insights" && req.method === "GET") {
    return sendJson(res, 200, buildAudienceInsights());
  }

  if (pathname === "/api/real-data-layer" && req.method === "GET") {
    return sendJson(res, 200, buildRealDataLayer());
  }

  if (pathname === "/api/competitors" && req.method === "GET") {
    return sendJson(res, 200, readCompetitors());
  }

  if (pathname === "/api/competitors" && req.method === "POST") {
    const result = await createCompetitor(await parseBody(req));
    if (result.error) return sendJson(res, 422, result);
    await updateProjectBrain();
    return sendJson(res, 200, result);
  }

  if (pathname === "/api/competitor-analysis" && req.method === "GET") {
    return sendJson(res, 200, buildCompetitorAnalysis());
  }

  if (pathname === "/api/project-brain" && req.method === "GET") {
    return sendJson(res, 200, readProjectBrain());
  }

  if (pathname === "/api/style-brain-v1" && req.method === "GET") {
    const profiles = readStyleBrainProfiles();
    return sendJson(res, 200, {
      ok: true,
      module: "Style Brain v1",
      statistics: buildStyleBrainStatistics(profiles),
      recommendations: buildStyleBrainRecommendations(profiles),
      profiles_sample: profiles.slice(0, 20),
      safety: {
        stores_full_copyrighted_text: false,
        stores_style_signals_only: true,
        publishing_enabled: false,
        copies_competitor_text: false
      }
    });
  }

  if (pathname === "/api/style-brain-v1/refresh" && ["GET", "POST"].includes(req.method)) {
    return sendJson(res, 200, await refreshStyleBrainV1());
  }

  if (pathname === "/api/style-brain-v1/recommendations" && req.method === "GET") {
    return sendJson(res, 200, buildStyleBrainRecommendations(readStyleBrainProfiles()));
  }

  if (pathname === "/api/emotion-engine-v1" && req.method === "GET") {
    const timelines = readEmotionTimelines();
    return sendJson(res, 200, {
      ok: true,
      module: "Human Emotion Engine v1",
      statistics: buildEmotionEngineStatistics(timelines),
      recommendations: buildEmotionEngineRecommendations(timelines),
      timelines_sample: timelines.slice(0, 20),
      safety: {
        stores_full_copyrighted_text: false,
        stores_emotional_signals_only: true,
        publishing_enabled: false,
        facebook_posting_enabled: false
      }
    });
  }

  if (pathname === "/api/emotion-engine-v1/refresh" && ["GET", "POST"].includes(req.method)) {
    return sendJson(res, 200, await refreshEmotionEngineV1());
  }

  if (pathname === "/api/emotion-engine-v1/recommendations" && req.method === "GET") {
    return sendJson(res, 200, buildEmotionEngineRecommendations(readEmotionTimelines()));
  }

  if (pathname === "/api/content-safety/v1/check-draft" && req.method === "POST") {
    const payload = await parseBody(req);
    return sendJson(res, 200, await checkContentSafetyDraft(payload.draft || payload.draft_id || payload.index || "1"));
  }

  if (pathname === "/api/content-safety/v1/check-package" && req.method === "POST") {
    const payload = await parseBody(req);
    return sendJson(res, 200, await checkContentSafetyPackage(payload.package || payload.package_id || payload.index || "1"));
  }

  if (pathname === "/api/content-safety/v1/reviews" && req.method === "GET") {
    return sendJson(res, 200, buildContentSafetyDashboardData());
  }

  if (pathname.startsWith("/api/content-safety/v1/review/") && req.method === "GET") {
    const id = decodeURIComponent(pathname.replace("/api/content-safety/v1/review/", ""));
    const review = readContentSafetyReviews().find((item) => item.id === id);
    return sendJson(res, review ? 200 : 404, review ? { ok: true, review } : { ok: false, code: "review_not_found" });
  }

  if (pathname === "/api/editorial-board/review" && req.method === "POST") {
    const payload = await parseBody(req);
    return sendJson(res, 200, await createEditorialReviewForDraft(payload.draft || payload.draft_id || payload.index || "1"));
  }

  if (pathname === "/api/editorial-board/reviews" && req.method === "GET") {
    await refreshEditorialReviewsFromDatabase();
    return sendJson(res, 200, buildEditorialBoardDashboardData());
  }

  if (pathname.startsWith("/api/editorial-board/review/") && req.method === "GET") {
    await refreshEditorialReviewsFromDatabase();
    const id = decodeURIComponent(pathname.replace("/api/editorial-board/review/", ""));
    const review = readEditorialReviews().find((item) => item.id === id);
    return sendJson(res, review ? 200 : 404, review ? { ok: true, review } : { ok: false, code: "editorial_review_not_found" });
  }

  if (pathname === "/api/editorial-rewriter/rewrite" && req.method === "POST") {
    const payload = await parseBody(req);
    return sendJson(res, 200, await rewriteDraftFromEditorialReview(
      payload.draft || payload.draft_id || payload.index || "1",
      payload.editorial_review_id || ""
    ));
  }

  if (pathname === "/api/editorial-rewriter/improve-to-ready" && req.method === "POST") {
    const payload = await parseBody(req);
    return sendJson(res, 200, await improveDraftToReady(payload.draft || payload.draft_id || payload.index || "1"));
  }

  if (pathname === "/api/editorial-rewriter/readiness" && req.method === "POST") {
    const payload = await parseBody(req);
    return sendJson(res, 200, await editorialReadinessStatus(payload.draft || payload.draft_id || payload.index || "1"));
  }

  if (pathname === "/api/editorial-rewriter/rewrites" && req.method === "GET") {
    await refreshGeneratedStoriesFromDatabase();
    await refreshEditorialReviewsFromDatabase();
    return sendJson(res, 200, buildEditorialRewriterDashboardData());
  }

  if (pathname.startsWith("/api/editorial-rewriter/readiness/") && req.method === "GET") {
    const ref = decodeURIComponent(pathname.replace("/api/editorial-rewriter/readiness/", ""));
    return sendJson(res, 200, await editorialReadinessStatus(ref || "1"));
  }

  if (pathname.startsWith("/api/editorial-rewriter/versions/") && req.method === "GET") {
    await refreshGeneratedStoriesFromDatabase();
    const ref = decodeURIComponent(pathname.replace("/api/editorial-rewriter/versions/", ""));
    const versions = await editorialRevisionChainAsync(ref);
    return sendJson(res, versions.length ? 200 : 404, versions.length
      ? { ok: true, versions }
      : { ok: false, code: "versions_not_found" });
  }

  if (pathname === "/api/project-brain-v2" && req.method === "GET") {
    const dnaItems = readStoryDna().length ? readStoryDna() : readResearchStories().map(storyDnaFromResearchStory).filter(Boolean);
    const brain = readProjectBrain();
    const autoSync = brain.internet_research?.project_brain_v2_auto || {
      status: "ready",
      automatic_sync_enabled: true,
      last_learning_time: null,
      history: []
    };
    return sendJson(res, 200, {
      ok: true,
      module: "Project Brain v2 Auto Sync",
      statistics: buildStoryDnaStatistics(dnaItems),
      auto_sync: autoSync,
      recommendations: autoSync.recommendations || buildProjectBrainV2Recommendations(),
      story_dna_sample: dnaItems.slice(0, 20),
      safety: {
        stores_full_copyrighted_text: false,
        stores_patterns_only: true,
        publishing_enabled: false,
        generation_changed: false
      }
    });
  }

  if (pathname === "/api/project-brain-v2/import-facebook" && ["GET", "POST"].includes(req.method)) {
    return sendJson(res, 200, await importFacebookPostsToStoryDna());
  }

  if (pathname === "/api/project-brain-v2/import-generated" && ["GET", "POST"].includes(req.method)) {
    return sendJson(res, 200, await importGeneratedStoriesToStoryDna());
  }

  if (pathname === "/api/project-brain-v2/recommendations" && req.method === "GET") {
    return sendJson(res, 200, buildProjectBrainV2Recommendations());
  }

  if (pathname === "/api/project-brain-v2/refresh" && ["GET", "POST"].includes(req.method)) {
    return sendJson(res, 200, await refreshProjectBrainV2Expansion());
  }

  if (pathname === "/api/storage-status" && req.method === "GET") {
    return sendJson(res, 200, await buildStorageStatus());
  }

  if (pathname === "/api/security-audit" && req.method === "GET") {
    return sendJson(res, 200, securityAudit());
  }

  if (pathname === "/api/autopilot/v1/status" && req.method === "GET") {
    return sendJson(res, 200, buildAutopilotV1Status());
  }

  if (pathname === "/api/autopilot/v1/analyze" && ["GET", "POST"].includes(req.method)) {
    return sendJson(res, 200, buildAIPageAnalysis());
  }

  if (pathname === "/api/autopilot/v1/research" && ["GET", "POST"].includes(req.method)) {
    return sendJson(res, 200, await runInternetStoryResearch(req.method === "POST" ? await parseBody(req) : requestQuery(req)));
  }

  if (pathname === "/api/autopilot/v1/competitors" && ["GET", "POST"].includes(req.method)) {
    return sendJson(res, 200, buildCompetitorAutopilotAnalysis());
  }

  if (pathname === "/api/autopilot/v1/ideas" && ["GET", "POST"].includes(req.method)) {
    return sendJson(res, 200, await generateStoryIdeas(req.method === "POST" ? await parseBody(req) : {}));
  }

  if (pathname === "/api/autopilot/v1/generate-story" && req.method === "POST") {
    return sendJson(res, 200, await generateOriginalStoriesV2(await parseBody(req)));
  }

  if (pathname === "/api/autopilot/v1/image-prompts" && req.method === "POST") {
    const payload = await parseBody(req);
    return sendJson(res, 200, await createImagePromptsForGeneratedDraft(payload.draft_id || payload.draft || payload.index || "1"));
  }

  if (pathname === "/api/autopilot/v1/image-queue" && req.method === "GET") {
    return sendJson(res, 200, {
      ok: true,
      module: "Image Generator Queue",
      queue: readImageQueue(),
      safety: { prompt_only: true, image_generation_enabled: false, publish_allowed: false }
    });
  }

  if (pathname === "/api/autopilot/v1/image-queue" && req.method === "POST") {
    return sendJson(res, 200, await enqueueImagePromptsForIdeas());
  }

  if (pathname === "/api/autopilot/v1/image-status" && req.method === "POST") {
    const payload = await parseBody(req);
    const updated = await updateImageQueueStatusByRef(payload.image_prompt_id || payload.image || payload.index || "1", payload.status || "approved");
    return sendJson(res, 200, {
      ok: Boolean(updated),
      module: "Image Generator v2",
      image_prompt: updated,
      safety: { prompt_only: true, image_generation_enabled: false, publish_allowed: false }
    });
  }

  if (pathname === "/api/images/v3/generate" && req.method === "POST") {
    const payload = await parseBody(req);
    return sendJson(res, 200, await generateImageV3(payload.image_prompt_id || payload.image || payload.index || "1"));
  }

  if (pathname === "/api/images/v3/generated" && req.method === "GET") {
    return sendJson(res, 200, buildImageGeneratorV3DashboardData());
  }

  if (pathname === "/api/images/v3/status" && req.method === "POST") {
    const payload = await parseBody(req);
    const updated = await updateGeneratedImageStatus(payload.generated_image_id || payload.image || payload.index || "1", payload.status || "approved");
    return sendJson(res, 200, {
      ok: Boolean(updated),
      module: "Image Generator v3",
      generated_image: updated,
      safety: { facebook_posting_enabled: false, autopublishing: false, tokens_exposed: false }
    });
  }

  if (pathname === "/api/visual-intelligence/v1/concepts" && req.method === "POST") {
    const payload = await parseBody(req);
    return sendJson(res, 200, await createVisualConceptsForRef(payload.package || payload.package_id || payload.draft || payload.draft_id || payload.index || "1"));
  }

  if (pathname === "/api/visual-intelligence/v1/concepts" && req.method === "GET") {
    return sendJson(res, 200, buildVisualIntelligenceDashboardData());
  }

  if (pathname === "/api/visual-intelligence/v1/select" && req.method === "POST") {
    const payload = await parseBody(req);
    const selected = await selectVisualConcept(payload.visual_concept_id || payload.concept || payload.index || "1");
    return sendJson(res, 200, {
      ok: Boolean(selected),
      module: "Visual Intelligence v1",
      selected_concept: selected,
      safety: { real_image_generation: false, facebook_posting: false, autopublishing: false }
    });
  }

  if (pathname === "/api/visual-quality/v1/check" && req.method === "POST") {
    const payload = await parseBody(req);
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      return sendJson(res, 400, {
        ok: false,
        module: "Visual Quality Checker v1",
        code: "invalid_request_body",
        message: "Request body must be a JSON object.",
        safety: { real_image_generation: false, openai_images_called: false, facebook_posting: false, autopublishing: false }
      });
    }
    const ref = payload.visual_concept_id ?? payload.concept ?? payload.index;
    if (!["string", "number"].includes(typeof ref) || !String(ref).trim()) {
      return sendJson(res, 400, {
        ok: false,
        module: "Visual Quality Checker v1",
        code: "visual_concept_reference_required",
        message: "visual_concept_id, concept or index is required.",
        safety: { real_image_generation: false, openai_images_called: false, facebook_posting: false, autopublishing: false }
      });
    }
    const result = await createVisualQualityReview(String(ref).trim());
    return sendJson(res, result.ok ? 200 : result.code === "visual_concept_not_found" ? 404 : 400, result);
  }

  if (pathname === "/api/visual-quality/v1/reviews" && req.method === "GET") {
    return sendJson(res, 200, buildVisualQualityDashboardData());
  }

  if (pathname.startsWith("/api/visual-quality/v1/review/") && req.method === "GET") {
    const ref = decodeURIComponent(pathname.replace("/api/visual-quality/v1/review/", ""));
    const review = visualQualityReviewByRef(ref || "1");
    return sendJson(res, review ? 200 : 404, review
      ? {
          ok: true,
          module: "Visual Quality Checker v1",
          review,
          visual_concept: readVisualConcepts().find((item) => item.id === review.visual_concept_id) || null,
          safety: { real_image_generation: false, openai_images_called: false, facebook_posting: false, autopublishing: false }
        }
      : { ok: false, code: "visual_quality_review_not_found" });
  }

  if (pathname === "/api/autopilot/v1/plan" && ["GET", "POST"].includes(req.method)) {
    return sendJson(res, 200, await createDailyContentPlan(req.method === "POST" ? await parseBody(req) : {}));
  }

  if (pathname === "/api/autopilot/v1/scheduler-v2" && ["GET", "POST"].includes(req.method)) {
    const payload = req.method === "POST" ? await parseBody(req) : requestQuery(req);
    return sendJson(res, 200, await createSchedulerV2Plan(payload));
  }

  if (pathname === "/api/autopilot/v1/scheduled-posts" && req.method === "GET") {
    return sendJson(res, 200, {
      ok: true,
      module: "AI Scheduler v2",
      tomorrow: scheduleItemsForTomorrow(),
      queue: scheduledQueueItems(100),
      safety: { autopublishing: false, approval_required: true, publish_allowed: false }
    });
  }

  if (pathname === "/api/autopilot/v1/schedule-draft" && req.method === "POST") {
    const payload = await parseBody(req);
    return sendJson(res, 200, await createScheduleForDraft(payload.draft || payload.draft_id || payload.index || "1", payload));
  }

  if (pathname === "/api/autopilot/v1/packages" && req.method === "GET") {
    return sendJson(res, 200, {
      ok: true,
      module: "Approval Pipeline v2",
      packages: latestPublishingPackages(100),
      ready: readyPublishingPackages(),
      safety: { publish_allowed: false, approval_required: true, facebook_publishing: false }
    });
  }

  if (pathname === "/api/readiness-gate/v1/check-package" && req.method === "POST") {
    const payload = await parseBody(req);
    return sendJson(res, 200, await readinessGateCheckPackage(payload.package || payload.package_id || payload.index || "1"));
  }

  if (pathname === "/api/readiness-gate/v1/ready" && req.method === "GET") {
    return sendJson(res, 200, buildReadinessGateDashboardData());
  }

  if (pathname.startsWith("/api/readiness-gate/v1/blockers/") && req.method === "GET") {
    const ref = decodeURIComponent(pathname.replace("/api/readiness-gate/v1/blockers/", ""));
    const result = await readinessGateCheckPackage(ref || "1");
    return sendJson(res, 200, {
      ok: result.ok,
      module: "Final Readiness Gate v1",
      package_id: result.package_id,
      readiness_score: result.readiness_score,
      status: result.status,
      blockers_json: result.blockers_json,
      next_actions_json: result.next_actions_json,
      safety: { publish_allowed: false, facebook_publishing: false, approval_required: true }
    });
  }

  if (pathname === "/api/prepublish/v1/preview-package" && req.method === "POST") {
    const payload = await parseBody(req);
    return sendJson(res, 200, await createPrepublishPreviewForPackage(payload.package || payload.package_id || payload.index || "1"));
  }

  if (pathname === "/api/prepublish/v1/previews" && req.method === "GET") {
    return sendJson(res, 200, buildPrepublishDashboardData());
  }

  if (pathname.startsWith("/api/prepublish/v1/preview/") && req.method === "GET") {
    const ref = decodeURIComponent(pathname.replace("/api/prepublish/v1/preview/", ""));
    const preview = prepublishPreviewByRef(ref || "1");
    return sendJson(res, preview ? 200 : 404, preview
      ? {
          ok: true,
          module: "Pre-Publish Simulator v1",
          preview,
          safety: { publishing_enabled: false, facebook_posting_enabled: false, write_permissions_required: false }
        }
      : { ok: false, code: "preview_not_found" });
  }

  if (pathname === "/api/autopilot/v1/packages" && req.method === "POST") {
    const payload = await parseBody(req);
    const result = await createPublishingPackageFromDraft(payload.draft || payload.draft_id || payload.index || "1");
    if (result.ok && telegramConfigStatus().configured) {
      result.telegram_delivery = await sendPublishingPackageToTelegram(result.package);
    }
    return sendJson(res, 200, result);
  }

  if (pathname === "/api/autopilot/v1/package-status" && req.method === "POST") {
    const payload = await parseBody(req);
    const updated = await updatePublishingPackageStatus(payload.package || payload.index || "1", payload.status || "review");
    return sendJson(res, 200, {
      ok: Boolean(updated),
      module: "Approval Pipeline v2",
      package: updated,
      details: publishingPackageDetails(updated),
      safety: { publish_allowed: false, approval_required: true, facebook_publishing: false }
    });
  }

  if (pathname === "/api/autopilot/v1/schedule" && ["GET", "POST"].includes(req.method)) {
    return sendJson(res, 200, {
      ok: true,
      module: "Scheduler",
      plan: readContentPlan(),
      message: "Schedule is approval-only. Nothing is published automatically.",
      safety: { autopublishing: false, approval_required: true }
    });
  }

  if (pathname === "/api/autopilot/v1/run" && ["GET", "POST"].includes(req.method)) {
    return sendJson(res, 200, await runAutopilotV1Plan());
  }

  if (pathname === "/api/autopilot/refresh-brain" && req.method === "POST") {
    return sendJson(res, 200, await updateProjectBrain());
  }

  if (pathname === "/api/stories" && req.method === "POST") {
    const payload = await parseBody(req);
    const stories = readStories();
    const now = new Date().toISOString();
    const existing = payload.id ? stories.find((story) => story.id === payload.id) : null;
    const id = existing?.id || crypto.randomUUID();
    const slug = uniqueSlug(payload.title, stories, id);
    const code = existing?.short_code || shortCode();
    const story = {
      id,
      title: String(payload.title || "").trim(),
      slug,
      short_code: code,
      category: categories.includes(payload.category) ? payload.category : categories[0],
      image: String(payload.image || "/assets/default-story-cover.png").trim() || "/assets/default-story-cover.png",
      facebook_text: String(payload.facebook_text || "").trim(),
      website_text: String(payload.website_text || "").trim(),
      comment_text: `Продолжение истории читайте здесь: /s/${code}`,
      status: normalizeStoryStatus(payload.status, existing?.status || "draft"),
      views: Number(existing?.views || 0),
      clicks: Number(existing?.clicks || 0),
      created_at: existing?.created_at || now,
      updated_at: now,
      ai_assistant_notes: String(payload.ai_assistant_notes || "").trim()
    };

    if (!story.title || !story.facebook_text || !story.website_text) {
      return sendJson(res, 422, { error: "Заполните заголовок, Facebook-текст и продолжение." });
    }

    const nextStories = existing
      ? stories.map((item) => item.id === id ? story : item)
      : [story, ...stories];
    await writeStories(nextStories);
    await updateProjectBrain();
    return sendJson(res, 200, storySummary(story, req));
  }

  return sendJson(res, 404, { error: "API route not found" });
}

function serveStatic(res, pathname) {
  const clean = path.normalize(decodeURIComponent(pathname)).replace(/^(\.\.[/\\])+/, "");
  const filePath = path.join(PUBLIC_DIR, clean.replace(/^[/\\]/, ""));
  if (!filePath.startsWith(PUBLIC_DIR) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    return false;
  }
  const ext = path.extname(filePath).toLowerCase();
  const types = {
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp"
  };
  send(res, 200, fs.readFileSync(filePath), types[ext] || "application/octet-stream");
  return true;
}

async function router(req, res) {
  try {
    const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
    const pathname = decodeURIComponent(url.pathname);

    if ((process.env.VERCEL || process.env.NODE_ENV === "production") && (!pgPool || storageMode !== "postgres")) {
      return sendJson(res, 503, { ok: false, code: "storage_unavailable" });
    }
    const telegramIngress = req.method === "POST" &&
      (pathname === "/api/telegram/webhook" || pathname === "/api/telegram/send-package");
    const privateRoute = privateEditorWebPages.has(pathname) || pathname.startsWith("/story-preview/") ||
      (pathname.startsWith("/api/") && !telegramIngress);
    if (storyEditorWebIsPrivate() && privateRoute && !requireStoryEditorWebOwner(req, res)) return;
    if (pathname.startsWith("/api/")) return await handleApi(req, res, pathname);
    if (pathname.startsWith("/assets/") || pathname === "/styles.css" || pathname === "/admin.js") {
      if (serveStatic(res, pathname)) return;
    }
    if (pathname === "/auth/facebook/start") return startFacebookOAuth(req, res);
    if (pathname === "/auth/facebook/callback") return handleFacebookOAuthCallback(req, res, url);
    if (pathname === "/") return send(res, 200, renderHome(url.searchParams.get("category") || ""));
    if (pathname === "/admin") return send(res, 200, renderAdmin());
    if (pathname === "/facebook-setup-wizard") return send(res, 200, renderFacebookSetupWizard(req));
    if (pathname === "/facebook-connect") return send(res, 200, renderFacebookConnect(url, req));
    if (pathname === "/audience-insights") return send(res, 200, renderAudienceInsights());
    if (pathname === "/telegram-center") return send(res, 200, renderTelegramCenter());
    if (pathname === "/project-brain") return send(res, 200, renderProjectBrainDashboard());
    if (pathname === "/style-brain") return send(res, 200, renderStyleBrainDashboard());
    if (pathname === "/emotion-engine") return send(res, 200, renderEmotionEngineDashboard());
    if (pathname === "/content-safety") return send(res, 200, renderContentSafetyDashboard());
    if (pathname === "/editorial-board") {
      await refreshGeneratedStoriesFromDatabase();
      await refreshEditorialReviewsFromDatabase();
      return send(res, 200, renderEditorialBoardDashboard());
    }
    if (pathname === "/ai-autopilot") return send(res, 200, renderAutopilotDashboard());
    if (pathname === "/ai-autopilot-v1") return send(res, 200, renderAutopilotV1Dashboard());
    if (pathname === "/production-status") return send(res, 200, renderProductionStatus());

    if (pathname.startsWith("/s/")) {
      const code = pathname.split("/").filter(Boolean)[1];
      const stories = readStories();
      const story = stories.find((item) => item.short_code === code);
      if (!story || (storyEditorWebIsPrivate() && story.status !== "published")) {
        return send(res, 404, layout("История не найдена", `${renderHeader()}<main class="empty-state"><h1>Ссылка не найдена</h1></main>`));
      }
      story.clicks = Number(story.clicks || 0) + 1;
      story.updated_at = new Date().toISOString();
      await writeStories(stories.map((item) => item.id === story.id ? story : item));
      const campaignId = url.searchParams.get("campaign") || story.campaign_id || "";
      const pkg = readPublishingPackages().find((item) =>
        item.id === story.package_id || item.campaign_id === campaignId || item.story_id === story.id
      );
      await recordWebsiteEvent({
        storyId: story.id,
        packageId: pkg?.id || story.package_id || "",
        campaignId,
        eventType: "continuation_click",
        source: url.searchParams.get("source") || "facebook_comment"
      });
      const redirectParams = new URLSearchParams();
      if (campaignId) redirectParams.set("campaign", campaignId);
      redirectParams.set("source", url.searchParams.get("source") || "facebook_comment");
      const destination = story.status === "published"
        ? `/story/${story.slug}`
        : pkg?.id
          ? `/story-preview/${pkg.id}`
          : "";
      if (!destination) {
        return send(res, 200, await renderStory(req, story, { countView: false, preview: true }));
      }
      res.writeHead(302, { location: `${destination}?${redirectParams.toString()}` });
      return res.end();
    }

    if (pathname.startsWith("/story-preview/")) {
      const packageId = pathname.split("/").filter(Boolean)[1];
      const pkg = readPublishingPackages().find((item) => item.id === packageId);
      const story = pkg ? readStories().find((item) => item.id === pkg.story_id || item.source_draft_id === pkg.draft_id) : null;
      if (!story) return send(res, 404, layout("Предпросмотр не найден", `${renderHeader()}<main class="empty-state"><h1>Предпросмотр не найден</h1></main>`));
      return send(res, 200, await renderStory(req, story, { countView: false, preview: true }));
    }

    if (pathname.startsWith("/story/")) {
      const slug = pathname.split("/").filter(Boolean)[1];
      const story = readStories().find((item) => item.slug === slug && item.status === "published");
      if (!story) return send(res, 404, layout("История не найдена", `${renderHeader()}<main class="empty-state"><h1>История не найдена</h1></main>`));
      return send(res, 200, await renderStory(req, story));
    }

    return send(res, 404, layout("Страница не найдена", `${renderHeader()}<main class="empty-state"><h1>Страница не найдена</h1></main>`));
  } catch (error) {
    if (!res.headersSent) sendJson(res, 500, { ok: false, code: "request_failed" });
  }
}

let storageReadyPromise = null;

function ensureStorageReady() {
  if (!storageReadyPromise) {
    storageReadyPromise = initializeStorage();
  }
  return storageReadyPromise;
}

async function vercelHandler(req, res) {
  await ensureStorageReady();
  return router(req, res);
}

if (require.main === module) {
  ensureStorageReady().then(() => {
    http.createServer(router).listen(PORT, "0.0.0.0", () => {
      console.log(`AI Story Traffic Platform MVP: http://localhost:${PORT} (${storageMode})`);
      startTelegramControlCenter();
    });
  });
}

module.exports = vercelHandler;
module.exports.router = router;
module.exports.ensureStorageReady = ensureStorageReady;
