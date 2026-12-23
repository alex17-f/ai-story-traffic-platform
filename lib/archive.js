"use strict";

// No posting or external calls. Only aggregate tags leave the archive.
const tokens = value => String(value || "").normalize("NFKC").toLowerCase().replace(/ё/gu, "е").match(/[\p{L}\p{N}]+/gu) || [];

function passageMatcher(candidate, span = 12) {
  const words = tokens(candidate);
  const starts = new Map();
  for (let i = 0; i + span <= words.length; i++) {
    let offsets = starts.get(words[i]);
    if (!offsets) starts.set(words[i], offsets = []);
    offsets.push(i);
  }
  return source => {
    for (let p = 0; p + span <= source.length; p++) {
      const offsets = starts.get(source[p]);
      if (!offsets) continue;
      for (const i of offsets) {
        let j = 1;
        while (j < span && words[i + j] === source[p + j]) j++;
        if (j === span) return true;
      }
    }
    return false;
  };
}

function carriesCopiedPassage(candidate, references) {
  const match = passageMatcher(candidate);
  for (const ref of references) if (match(tokens(ref))) return true;
  return false;
}

// A conservative narrative screen for frequent family plots. Match roles,
// independent stakes/actions and a closing decision, never one topic alone.
const roles = {
  мать: /^(мам[аыеу]|мамочка|мамой|мать|матер[ию]|матерью)$/,
  дочь: /^(доч[ьи]|дочк[аиуе]|дочер[ию]|дочерью|доченька)$/,
  сын: /^(сын[ауы]?|сынок|сыновья|сыном)$/,
  брат: /^брат(а|у|ом|ья|ишка)?$/,
  сестра: /^сестр(а|ы|е|у|ой|енка)$/,
  отец: /^(отец|отц[ауы]|отцом|пап[аыеу]|папой)$/,
  зять: /^зят(ь|я|ю|ем)$/,
  теща: /^тещ(а|у|е|ы|ей)$/,
  свекровь: /^свекров/,
  невестка: /^(невестк|снох)/,
  бабушка: /^бабушк/,
  внук: /^вну[кч]/
};
const facts = {
  наследство: /^(наследств|завеща|наследник|дарственн|достал[аои]сь)/,
  жилье: /^(квартир|однушк|двушк|жилплощад|жиль[еяю])/,
  долг: /^(долг[аиу]?|кредит|ипотек|задолжа|одолжил)/,
  свадьба: /^(свадьб|свадебн|жених|невест[аыуе]$|венча|расписались)/,
  разрыв: /^(развод|развел|разошл|расстал)/,
  уход: /^(ухажив|сиделк|досматрива|присматрив|прикован|лежач|дежури)/,
  лечение: /^(операци|больниц|стационар|инсульт|реабилитаци)/,
  увольнение: /^(увол|сократили|безработ|расчетные)/,
  переезд: /^(переех|перебра|переез|перевез|поселил|переезд)/,
  продажа: /^(прода[лвтж]|продад|продан)/,
  передача: /^(переписал|подарил|отдал|передал|оформил|оставил[аи]?сь$)/,
  отказ: /^(отказа|откаж|отказыва|отверг)/,
  возврат: /^(верну|возвра|отда[юмт])/,
  примирение: /^(прости[лмт]|прощен|помири|извини)/,
  раздел: /^(разделил|поделил|пополам|поровну|поочеред|поменял|чередова)/,
  отъезд: /^(уеха|уезжа|съеха|съезжа|уед[еу])/,
  возвращение: /^(забра|забер|забир|привез|встретил)/
};
const decisions = new Set(["переезд","продажа","передача","отказ","возврат","примирение","раздел","отъезд","возвращение"]);
const vocabulary = Object.entries({ ...roles, ...facts });
function fingerprint(words, cache = new Map()) {
  const people = new Set(), events = new Set(), ending = new Set();
  const last = Math.floor(words.length * 0.72);
  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    if (word.length < 3) continue;
    let labels = cache.get(word);
    if (!labels) {
      labels = vocabulary.filter(([, pattern]) => pattern.test(word)).map(([label]) => label);
      if (cache.size < 40000) cache.set(word, labels);
    }
    for (const label of labels) {
      if (Object.hasOwn(roles, label)) people.add(label);
      else {
        events.add(label);
        if (i >= last && decisions.has(label)) ending.add(label);
      }
    }
  }
  return { people, events, ending };
}

const intersection = (a, b) => [...a].filter(value => b.has(value));
function related(a, b) {
  const people = intersection(a.people,b.people);
  const events = intersection(a.events,b.events);
  const final = intersection(a.ending,b.ending);
  const union = a.events.size + b.events.size - events.length;
  return people.length >= 2 && events.length >= 4 && events.length >= 0.7 * union && final.length > 0
    ? { people, events, final } : null;
}

function screenArchive(body, sources) {
  const match = passageMatcher(body);
  const cache = new Map();
  const candidate = fingerprint(tokens(body), cache);
  const stats = { checked: 0, empty: 0, facebook: 0, copied_passage: false, similar_plot: false };
  for (const source of sources) {
    const terms = tokens(source.text);
    if (!terms.length) { stats.empty++; continue; }
    stats.checked++;
    if (source.type === "facebook") stats.facebook++;
    if (!stats.copied_passage && match(terms)) {
      stats.copied_passage = true;
      stats.copy_source = source.type;
    }
    if (!stats.similar_plot && candidate.people.size >= 2 && candidate.events.size >= 4 && candidate.ending.size) {
      const similarity = related(candidate, fingerprint(terms, cache));
      if (similarity) {
        stats.similar_plot = true;
        stats.plot_tags = similarity;
        stats.plot_source = source.type;
      }
    }
  }
  return stats;
}
const pairs = [
  ["мать", "дочь"], ["теща", "зять"], ["брат", "сестра"],
  ["свекровь", "невестка"], ["отец", "дочь"], ["бабушка", "внук"], ["мать", "сын"]
];
function familyBrief(posts, drafts, turn = 0) {
  const cache = new Map();
  const rows = pairs.map(([a,b]) => ({ pair: [a,b], scores: [], recent: 0 }));
  const matches = (entry, people) => entry.pair.every(role => people.has(role));
  for (const post of posts) {
    const people = fingerprint(tokens(post.message), cache).people;
    for (const row of rows) if (matches(row,people)) {
      const response = Number(post.comments_count || 0) + Number(post.shares_count || 0);
      row.scores.push(Number.isFinite(response) ? response : 0);
    }
  }
  const avoid = [];
  for (const draft of drafts.slice(0, 6)) {
    const tags = fingerprint(tokens(draft.full_story), cache);
    for (const row of rows) if (matches(row,tags.people)) row.recent++;
    if (tags.events.size) avoid.push([...tags.events].slice(0, 6));
  }
  function rank(row) {
    const sorted = row.scores.sort((a,b) => a-b);
    return sorted.length >= 3 ? sorted[Math.floor(sorted.length / 2)] : 0;
  }
  rows.sort((a,b) => a.recent - b.recent || rank(b) - rank(a));
  const choices = rows.filter(r => r.recent === rows[0].recent).slice(0, 3);
  const choice = choices[Math.abs(turn) % choices.length];
  return { relationship: choice.pair, avoid_repeating_event_combinations: avoid };
}

// Keep the exact prefix. Never splice in a synthetic hook or a placeholder link.
function facebookExcerpt(text) {
  const clean = String(text || "").trim();
  const candidates = [];
  for (const match of clean.matchAll(/\r?\n[ \t]*\r?\n/gu)) {
    const start = match.index;
    const ratio = start / clean.length;
    if (ratio < 0.40 || ratio > 0.60) continue;
    const end = clean.slice(Math.max(0, start-180), start).trimEnd();
    if (!/[.!?…»”]$/u.test(end)) continue;
    const tension = /\?[»”]?$/u.test(end) ? 0.055 : /[!…][»”]?$/u.test(end) ? 0.015 : 0;
    candidates.push({ start, distance: Math.abs(0.5 - ratio) - tension });
  }
  const best = candidates.sort((a,b) => a.distance - b.distance)[0];
  return best ? clean.slice(0,best.start).trimEnd() : "";
}

module.exports = { carriesCopiedPassage, screenArchive, familyBrief, facebookExcerpt };
