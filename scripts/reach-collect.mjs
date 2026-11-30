#!/usr/bin/env node
// agent-reach collector — runs on both sides, each collecting its own channels.
//
//   REACH_SIDE=cloud  (Actions) collector.cloudChannels → data/reach-cloud.json
//   REACH_SIDE=mac    (default) everything else         → data/reach-mac.json
//
// Every enabled channel is a cloud channel today, so only Actions collects. The
// local side remains for twitter, which needs a logged-in Chrome session with the
// OpenCLI extension that a runner cannot have, and is disabled.
//
// Plain ESM, so it runs without a build step of its own. It imports the compiled
// config from dist/ so there is exactly one source of truth for what gets tracked.

import { execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const execFileAsync = promisify(execFile);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SIDE = process.env.REACH_SIDE === "cloud" ? "cloud" : "mac";
const OUT = path.join(ROOT, "data", `reach-${SIDE}.json`);

// Optional .env, so a credential-backed channel can be configured locally. No channel currently
// needs one — twitter goes through OpenCLI's browser session — but the loader stays
// so a future one does not repeat the bug where running this script directly
// silently skipped a channel that the scheduled run collected.
// Existing environment wins: an explicitly exported value is the deliberate one.
try {
  const env = await fs.readFile(path.join(ROOT, ".env"), "utf8");
  for (const line of env.split("\n")) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)$/.exec(line);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim().replace(/^["']|["']$/g, "");
  }
} catch { /* no .env — twitter will report a precondition skip */ }

let lanes, collector, newspaper, marktplaats;
try {
  ({ lanes, collector, newspaper, marktplaats } = await import(path.join(ROOT, "dist", "config.js")));
} catch {
  console.error("dist/config.js missing — run `npm run build` first.");
  process.exit(1);
}
const { getText, stripHtml, UA } = await import(path.join(ROOT, "dist", "util", "http.js"));
const { hashId, canonicalUrl } = await import(path.join(ROOT, "dist", "util", "id.js"));

const NOW = new Date().toISOString();
// REACH_CHANNELS=exa,github restricts the run — handy when testing one channel.
const ONLY = (process.env.REACH_CHANNELS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
const wanted = (c) => ONLY.length === 0 || ONLY.includes(c);

// A summary is only worth carrying if it says more than the title already does.
// Hacker News, for one, sets every description to the word "Comments".
function usefulSummary(summary, title) {
  const s = (summary ?? "").trim();
  if (s.length < 30) return undefined;
  const norm = (x) => x.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  if (norm(s) === norm(title ?? "")) return undefined;
  return s;
}

const mkItem = (o) => ({
  id: hashId([o.channel, canonicalUrl(o.url) || o.title]),
  collectedAt: NOW,
  ...o,
  summary: usefulSummary(o.summary, o.title),
});

// execFile already kills on timeout; we surface a short reason rather than a stack.
async function sh(cmd, args, timeoutMs) {
  const { stdout } = await execFileAsync(cmd, args, {
    timeout: timeoutMs,
    maxBuffer: 16 * 1024 * 1024,
    killSignal: "SIGKILL",
  });
  return stdout;
}

const oneLine = (e) => {
  const m = (e?.message ?? String(e)).split("\n")[0].slice(0, 200);
  return e?.killed || /ETIMEDOUT/.test(m) ? `timed out after the channel budget (${m})` : m;
};

// ── exa: semantic web search via mcporter ──────────────────────────────────────
// Output is JSON wrapping a text blob of "Title:/URL:/Published:/Author:/Highlights:"
// records. Splitting on the Title: line is more robust than trusting a separator.
function parseExaText(text) {
  const out = [];
  const blocks = text.split(/\n(?=Title:\s)/g);
  for (const b of blocks) {
    const title = /^Title:\s*(.+)$/m.exec(b)?.[1]?.trim();
    const url = /^URL:\s*(\S+)$/m.exec(b)?.[1]?.trim();
    if (!title || !url) continue;
    const pub = /^Published:\s*(.+)$/m.exec(b)?.[1]?.trim();
    const hl = b.split(/^Highlights:\s*$/m)[1] ?? "";
    out.push({
      title,
      url,
      publishedAt: pub && pub !== "N/A" ? pub : undefined,
      summary: stripHtml(hl).replace(/\.\.\./g, " ").slice(0, 400),
    });
  }
  return out;
}

async function collectExa(lane) {
  const items = [];
  for (const q of lane.exaQueries) {
    const raw = await sh("mcporter", [
      "call", "exa.web_search_exa",
      `query=${q}`,
      `numResults=${collector.exaResultsPerQuery}`,
      "--output", "json",
      "--timeout", String(collector.timeoutMs.exa),
    ], collector.timeoutMs.exa + 10_000);

    const text = (JSON.parse(raw).content ?? [])
      .filter((c) => c.type === "text").map((c) => c.text).join("\n");

    for (const r of parseExaText(text)) {
      items.push(mkItem({ channel: "exa", source: new URL(r.url).hostname.replace(/^www\./, ""), ...r }));
    }
  }
  return items;
}

// ── github: gh search repos ───────────────────────────────────────────────────
async function collectGithub(lane) {
  const items = [];
  for (const q of lane.githubQueries ?? []) {
    const raw = await sh("gh", [
      "search", "repos", q,
      "--sort", "updated",
      "--stars", `>=${collector.githubMinStars}`,
      "--limit", String(collector.githubResultsPerQuery),
      "--json", "fullName,description,url,stargazersCount,updatedAt",
    ], collector.timeoutMs.github);

    for (const r of JSON.parse(raw)) {
      if (!r.url || !r.fullName) continue;
      items.push(mkItem({
        channel: "github",
        title: `${r.fullName} — ${r.description ?? "no description"}`.slice(0, 200),
        url: r.url,
        source: r.fullName.split("/")[0],
        summary: r.description ?? undefined,
        stars: r.stargazersCount,
        publishedAt: r.updatedAt,
      }));
    }
  }
  return items;
}

// ── reddit: via the Arctic Shift archive, no browser needed ───────────────────
// Reddit closed anonymous access on 2026-11-18: every `/r/<sub>/new/.rss` (even
// the front page's) answers 404 "Not Found" from rss.reddit.com, `.json` answers
// 403 and old.reddit redirects to a login page. Its official API needs a
// registered, approved app. Arctic Shift mirrors posts within minutes, free and
// without a key, so it stands in for the feed.
//
// One request per subreddit, bounded by `after`: an unbounded search times out
// server-side ("Timeout. Maybe slow down a bit", HTTP 422), so that answer gets one
// retry. Only the fields used are requested, which keeps post authors out of the
// payload and so out of this public repo.
const REDDIT_API = "https://arctic-shift.photon-reddit.com/api/posts/search";
const REDDIT_WINDOW_H = 72;

async function redditPosts(sub) {
  const qs = new URLSearchParams({
    subreddit: sub,
    after: new Date(Date.now() - REDDIT_WINDOW_H * 3_600_000).toISOString(),
    limit: String(collector.redditPostsPerSub),
    sort: "desc",
    fields: "id,title,selftext,created_utc,subreddit",
  });
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(`${REDDIT_API}?${qs}`, {
      headers: { "user-agent": UA, accept: "application/json" },
      signal: AbortSignal.timeout(collector.timeoutMs.reddit),
    });
    const body = await res.json().catch(() => ({}));
    if (res.ok && Array.isArray(body.data)) return body.data;
    if (res.status !== 422 || attempt > 0) throw new Error(`r/${sub}: HTTP ${res.status}${body.error ? ` (${body.error})` : ""}`);
    await new Promise((r) => setTimeout(r, 3000));
  }
}

async function collectReddit(lane) {
  const items = [];
  let failure;
  for (const sub of lane.subreddits ?? []) {
    let posts;
    try { posts = await redditPosts(sub); } catch (e) { failure ??= e; continue; }
    for (const p of posts) {
      if (!p.title || !p.id) continue;
      items.push(mkItem({
        channel: "reddit",
        title: stripHtml(p.title),
        url: `https://www.reddit.com/r/${p.subreddit ?? sub}/comments/${p.id}/`,
        source: `r/${p.subreddit ?? sub}`,
        // Self-text is entity-encoded markdown; link posts and removed ones carry none.
        summary: stripHtml(p.selftext).replace(/^\[(removed|deleted)\]$/, "").slice(0, 400) || undefined,
        publishedAt: p.created_utc ? new Date(p.created_utc * 1000).toISOString() : undefined,
      }));
    }
  }
  // One dead subreddit must not hide the other; only an empty lane is a failure.
  if (items.length === 0 && failure) throw failure;
  return items;
}

// ── twitter: OpenCLI, via the logged-in Chrome session ───────────────────────
// Not twitter-cli: 0.8.5 cannot build the x-client-transaction-id header X now
// requires, so every call — even `whoami` — fails with HTTP 400 regardless of how
// valid the cookies are. OpenCLI drives the real browser and sidesteps that
// entirely, which also means this channel needs no stored credentials.
async function collectTwitter(lane) {
  const items = [];
  for (const q of lane.twitterQueries ?? []) {
    // X operators pass through the query unchanged, so a handle list becomes a
    // from: clause. This is the difference between reading named accounts and
    // reading the firehose.
    const handles = lane.twitterHandles ?? [];
    const query = handles.length
      ? `(${handles.map((h) => `from:${h.replace(/^@/, "")}`).join(" OR ")}) ${q}`
      : q;

    const raw = await sh("opencli", [
      "twitter", "search", query,
      "--product", "live",            // the Latest tab, not algorithmic Top
      // Require an outbound link. This is the single strongest signal available:
      // news links to a source, while bait, replies and hot takes do not. Keyword
      // matching cannot tell those apart on 200 characters of text.
      "--has", "links",
      "--exclude", "replies",
      "--exclude", "retweets",
      "--limit", String(collector.twitterPerQuery),
      // Re-rank by weighted engagement and keep the best few. X has no quality
      // floor of its own, and this replaces twitter-cli's --min-likes.
      "--top-by-engagement", String(collector.twitterTopByEngagement),
      "--window", "background",
      "-f", "json",
    ], collector.timeoutMs.twitter);

    let tweets;
    try { tweets = JSON.parse(raw); } catch { continue; }
    for (const t of Array.isArray(tweets) ? tweets : tweets.tweets ?? []) {
      const url = t.url ?? (t.id ? `https://x.com/i/status/${t.id}` : null);
      const text = stripHtml(t.text ?? "");
      if (!url || !text) continue;
      // X's created_at ("Thu Aug 06 18:30:43 +0000 2026") is not a standard format;
      // keep it only when it actually parses.
      const ts = t.created_at ? Date.parse(t.created_at) : NaN;
      items.push(mkItem({
        channel: "twitter",
        title: text.slice(0, 200),
        url,
        source: "x.com",
        summary: text.slice(0, 400),
        points: t.likes,
        publishedAt: Number.isNaN(ts) ? undefined : new Date(ts).toISOString(),
      }));
    }
  }
  return items;
}

// ── rss: direct fetch, no browser needed ──────────────────────────────────────
// Minimal RSS/Atom extraction. Feeds here are well-formed publisher feeds, so a
// tag-scoped regex pass is enough and keeps the zero-dependency rule intact.
function parseFeed(xml, feedName, limit) {
  const entries = [...xml.matchAll(/<(item|entry)\b[\s\S]*?<\/\1>/g)].map((m) => m[0]).slice(0, limit);
  const pick = (block, tag) => {
    const m = new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, "i").exec(block);
    return m ? stripHtml(m[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")) : undefined;
  };
  const out = [];
  for (const b of entries) {
    const title = pick(b, "title");
    // RSS puts the link in the element body; Atom puts it in an href attribute.
    const link = pick(b, "link") ||
      /<link\b[^>]*\bhref=["']([^"']+)["']/i.exec(b)?.[1];
    if (!title || !link) continue;
    out.push({
      title,
      url: link.trim(),
      source: feedName,
      summary: (pick(b, "description") ?? pick(b, "summary") ?? pick(b, "content"))?.slice(0, 400),
      publishedAt: pick(b, "pubDate") ?? pick(b, "published") ?? pick(b, "updated"),
    });
  }
  return out;
}

async function collectRss(lane) {
  const items = [];
  const failed = [];
  for (const feed of lane.feeds ?? []) {
    try {
      const xml = await getText(feed.url, { timeoutMs: collector.timeoutMs.rss });
      for (const r of parseFeed(xml, feed.name, collector.feedItemsPerFeed)) {
        const publishedAt = r.publishedAt && !Number.isNaN(Date.parse(r.publishedAt))
          ? new Date(r.publishedAt).toISOString() : undefined;
        items.push(mkItem({ channel: "rss", ...r, publishedAt }));
      }
    } catch (e) {
      // One dead feed must not take the whole channel down with it.
      failed.push(`${feed.name}: ${oneLine(e)}`);
    }
  }
  if (failed.length) console.warn(`  [rss] ${failed.length} feed(s) failed → ${failed.join(" | ")}`);
  return items;
}

// ── news: the newspaper's general headlines ──────────────────────────────────
// Same feed parser as rss, but not lane-scored: every headline is kept, tagged
// with its section, and picked downstream by recency (see src/paper.ts).
async function collectNews() {
  const items = [];
  const failed = [];
  for (const section of newspaper.sections) {
    for (const feed of section.feeds) {
      try {
        const xml = await getText(feed.url, { timeoutMs: collector.timeoutMs.news });
        for (const r of parseFeed(xml, feed.name, newspaper.itemsPerFeed)) {
          const publishedAt = r.publishedAt && !Number.isNaN(Date.parse(r.publishedAt))
            ? new Date(r.publishedAt).toISOString() : undefined;
          items.push(mkItem({ channel: "news", section: section.id, ...r, publishedAt }));
        }
      } catch (e) {
        failed.push(`${feed.name}: ${oneLine(e)}`);
      }
    }
  }
  if (failed.length) console.warn(`  [news] ${failed.length} feed(s) failed → ${failed.join(" | ")}`);
  // Every feed failing is a channel failure, not an empty morning.
  if (items.length === 0 && failed.length) throw new Error(failed[0]);
  return items;
}

// ── marktplaats: newest listings per category via the site's search API ───────
// Deliberately stored: title, price, city, thumbnail and link. Not stored: the
// seller's name or the description — this payload is committed to a public repo,
// and private sellers' names and free text have no business there.
const MP_API = "https://www.marktplaats.nl/lrp/api/search";

async function collectMarktplaats() {
  const items = [];
  const failed = [];
  const skipTitle = new RegExp(`\\b(${marktplaats.skipTitles.join("|")})\\b`, "i");
  for (const search of marktplaats.searches) {
    const perCat = [];
    for (const cat of search.categoryIds) {
      const got = [];
      perCat.push(got);
      const qs = new URLSearchParams({
        l1CategoryId: String(cat),
        limit: String(marktplaats.fetchPerCategory),
        offset: "0",
        sortBy: "SORT_INDEX",          // the site's "newest first"
        sortOrder: "DECREASING",
      });
      qs.append("attributeRanges[]", `PriceCents:${(search.minEur ?? 0) * 100}:${search.maxEur * 100}`);
      try {
        const res = JSON.parse(await getText(`${MP_API}?${qs}`, { timeoutMs: collector.timeoutMs.marktplaats }));
        for (const l of res.listings ?? []) {
          const cents = l.priceInfo?.priceCents ?? 0;
          // The price filter is applied server-side, but "bieden" listings with no
          // asking price come through as 0 and say nothing about value.
          if (!cents || !l.vipUrl || !l.title) continue;
          if (skipTitle.test(l.title)) continue;
          const slug = l.vipUrl.split("/")[3] ?? "";
          if (search.onlyPaths && !search.onlyPaths.some((p) => slug.startsWith(p))) continue;
          if (search.skipPaths?.some((p) => slug.includes(p))) continue;
          const img = l.pictures?.[0]?.mediumUrl ?? l.pictures?.[0]?.smallUrl ?? l.imageUrls?.[0];
          got.push(mkItem({
            channel: "marktplaats",
            section: search.id,
            title: l.title,
            url: `https://www.marktplaats.nl${l.vipUrl}`,
            source: "Marktplaats",
            priceEur: cents / 100,
            bid: l.priceInfo?.priceType === "MIN_BID",
            place: l.location?.cityName || undefined,
            image: img ? (img.startsWith("//") ? `https:${img}` : img) : undefined,
          }));
        }
      } catch (e) {
        failed.push(`${search.label} (${cat}): ${oneLine(e)}`);
      }
    }
    // Interleave a multi-category search (electronics spans four) so each source
    // category gets its turn, then keep the newest few.
    const merged = [];
    for (let i = 0; perCat.some((g) => i < g.length); i++) for (const g of perCat) if (g[i]) merged.push(g[i]);
    items.push(...merged.slice(0, marktplaats.keepPerCategory));
  }
  if (failed.length) console.warn(`  [marktplaats] ${failed.length} request(s) failed → ${failed.join(" | ")}`);
  if (items.length === 0 && failed.length) throw new Error(failed[0]);
  return items;
}

// ── driver ────────────────────────────────────────────────────────────────────
const CHANNELS = [
  ["exa", collectExa],
  ["github", collectGithub],
  ["rss", collectRss],
  ["reddit", collectReddit],
  ["twitter", collectTwitter],
  // Laneless: collected once per run, not once per QA/AI lane.
  ["news", collectNews, { laneless: true }],
  ["marktplaats", collectMarktplaats, { laneless: true }],
];

async function main() {
  await fs.mkdir(path.dirname(OUT), { recursive: true });
  const items = [];
  const reports = [];

  // The other side's channels are not this run's business — not even as "skipped",
  // or the merged report would list them twice.
  const mine = (c) => collector.cloudChannels.includes(c) === (SIDE === "cloud");
  for (const [channel, fn, opts] of CHANNELS.filter(([c]) => mine(c))) {
    // REACH_CHANNELS is the ad-hoc override for testing; collector.enabled is the
    // standing configuration. An explicit override wins so a disabled channel can
    // still be exercised by hand.
    if (ONLY.length ? !wanted(channel) : !collector.enabled.includes(channel)) {
      reports.push({
        channel, ok: false, count: 0, ms: 0,
        skipped: ONLY.length ? "not in REACH_CHANNELS" : "disabled in collector.enabled",
      });
      continue;
    }
    const t0 = Date.now();
    let got = [];
    let error;
    let precondition;
    for (const lane of opts?.laneless ? [null] : lanes) {
      try {
        const laneItems = await fn(lane);
        got.push(...(lane ? laneItems.map((i) => ({ ...i, laneHint: lane.id })) : laneItems));
      } catch (e) {
        // Record the first failure but keep trying the other lane: a query that
        // trips one channel should not silently drop the other lane's coverage.
        error ??= oneLine(e);
        precondition ||= Boolean(e?.precondition);
      }
    }
    const ms = Date.now() - t0;
    const ok = got.length > 0 || !error;
    reports.push({
      channel, ok, count: got.length, ms,
      ...(error && !ok ? (precondition ? { skipped: error } : { error }) : {}),
    });
    items.push(...got);
    const status = ok ? `${got.length} items` : precondition ? `skipped — ${error}` : `FAILED — ${error}`;
    console.log(`  [${channel}] ${status} (${(ms / 1000).toFixed(1)}s)`);
  }

  let agentReachVersion;
  try { agentReachVersion = (await sh("agent-reach", ["--version"], 10_000)).trim(); } catch { /* optional */ }

  const okCount = reports.filter((r) => r.ok).length;
  const skipCount = reports.filter((r) => r.skipped).length;
  const failCount = reports.filter((r) => !r.ok && !r.skipped).length;
  console.log(`\n── reach-collect ──`);
  console.log(`channels:     ${okCount} ok · ${skipCount} skipped · ${failCount} failed`);
  console.log(`items:        ${items.length}`);

  // A run where every channel came back empty produced nothing agent-reach-backed.
  // Leave the previous file untouched so its collectedAt keeps aging: overwriting
  // it here would refresh the freshness stamp with no content behind it, and the
  // digest gate would then green-light an email built from nothing.
  if (items.length === 0) {
    console.error(`no items collected from any channel — leaving previous ${path.basename(OUT)} untouched`);
    process.exit(2);
  }

  const payload = {
    version: 1,
    collectedAt: NOW,
    agentReachVersion,
    channels: reports,
    items,
  };
  await fs.writeFile(OUT, JSON.stringify(payload, null, 2));
  console.log(`→ ${path.relative(ROOT, OUT)}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
