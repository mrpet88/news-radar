import type { Lane, NewsSection, MarktplaatsSearch } from "./types.js";

// ── EDIT THIS to change what the radar tracks. No code changes needed. ──
//
// Two lanes, kept deliberately narrow. Volume is the thing that kills a daily
// digest: five items you actually read beats forty you archive. Widen only after
// a week of runs shows a lane is genuinely too quiet.

export const lanes: Lane[] = [
  {
    id: "qa",
    label: "QA / Testing",
    color: "#16a34a",
    maxPerDigest: 6,
    keywordTiers: [
      {
        // Leadership and practice — the level you actually work at.
        tier: "core", weight: 10, groups: [
          ["test", "strategy"], ["testing", "strategy"],
          ["quality", "engineering"], ["quality", "culture"],
          ["qa", "lead"], ["qa", "manager"], ["test", "manager"],
          ["head", "of", "quality"], ["quality", "coach"],
          ["shift", "left"], ["shift-left"],
          ["test", "architecture"], ["testability"],
          ["flaky", "test"], ["flaky", "tests"],
          ["test", "automation", "strategy"],
          ["exploratory", "testing"], ["risk", "based", "testing"],
          ["contract", "testing"], ["mutation", "testing"],
          ["quality", "metrics"], ["defect", "escape"],
          ["testing", "in", "production"],
          ["test", "leadership"], ["quality", "leadership"],
          ["quality", "testing"], ["quality", "test"], ["quality", "tester"],
          ["quality", "assurance"],
        ],
      },
      {
        // Tooling and adjacent practice — useful, ranked below the leadership set.
        tier: "adjacent", weight: 4, groups: [
          ["playwright"], ["cypress"], ["selenium"],
          // The githubQueries below return these; without the groups every
          // result of the lane's own query was scored as unmatched and dropped.
          ["test", "automation"], ["software", "testing"], ["qa"],
          ["e2e"], ["tdd"], ["bdd"], ["unit", "test"], ["testers"],
          ["test", "coverage"], ["end", "to", "end", "testing"],
          ["ci", "pipeline"], ["continuous", "delivery"],
          ["observability", "testing"], ["chaos", "engineering"],
          ["performance", "testing"], ["load", "testing"],
          ["accessibility", "testing"],
        ],
      },
    ],
    // Word-boundary matched. Tuned against the usual "quality" false positives:
    // pharma/food/manufacturing QA has nothing to do with software testing.
    excludeKeywords: [
      "pharmaceutical", "gmp", "iso 9001", "food safety", "haccp",
      "clinical", "medical device", "manufacturing quality", "welding",
      "air quality", "water quality", "sleep quality", "audio quality",
      // Physical-world "testing" that shares the vocabulary and nothing else — a
      // tweet about an autonomous-vehicle test track scored as QA leadership.
      "test track", "crash test", "drug test", "blood test", "covid test",
      "soil test", "emissions test", "highway", "raceway",
      // Career posts. r/QualityAssurance is mostly these, and once bare "qa"
      // matched they were the first thing through.
      "job offer", "job hunt", "job search", "opportunity", "part time", "resume", "cv",
      "internship", "hiring", "salary",
      // Phrases, not bare "job"/"career"/"interview": a flaky-test post's "nightly
      // job" or a tester's "over my career" is not a career post.
      "open to work", "qa job", "tester job", "testing job", "my job", "new job", "first job",
      "job market", "career path", "career advice", "career change", "career switch",
      "career transition", "interview process", "interview prep", "interview question",
      "upskill", "upskilling",
      // Seen getting through in December: job seekers and layoffs.
      "for hire", "referral", "opportunities", "made redundant", "unemployed", "laid off",
      "layoff", "yoe", "interviewing", "restarting my career", "proof my career",
    ],
    // Exa rewards a description of the ideal *page*, not keywords — and it has no
    // date filter, so "recently published blog post" is the only recency lever we
    // get at query time. Recency is enforced properly downstream in scoreItem.
    exaQueries: [
      "recently published blog post about software test strategy or quality engineering leadership",
      "recent engineering blog post about shift-left testing practices in a real team",
      "recent blog post about flaky tests and test suite reliability at scale",
      "recent article about risk-based testing or test leadership in a software engineering organization",
      "recent blog post by a test lead or quality engineering manager about how their team's testing practice changed",
    ],
    githubQueries: ["test automation framework", "contract testing"],
    subreddits: ["QualityAssurance", "softwaretesting"],
    twitterQueries: ["quality engineering", "test strategy"],
    // martinfowler.com/feed.atom refuses connections from here (curl gets 000), so
    // it is deliberately absent rather than silently failing every run.
    // Trusted: these are testing writers, so every post is QA whether or not it
    // names a keyword. Keyword-only scoring dropped ~85% of them.
    feeds: [
      { name: "Google Testing Blog", url: "https://testing.googleblog.com/feeds/posts/default", trusted: true },
      { name: "Alan Page", url: "https://angryweasel.com/blog/feed/", trusted: true },
      { name: "Dan Ashby", url: "https://danashby.co.uk/feed/", trusted: true },
      { name: "James Bach", url: "https://www.satisfice.com/feed", trusted: true },
      // Added 2026-12-18; each posted in 2026.
      { name: "Michael Bolton", url: "https://developsense.com/feed", trusted: true },
      { name: "Maaret Pyhäjärvi", url: "https://visible-quality.blogspot.com/feeds/posts/default", trusted: true },
      { name: "The Test Eye", url: "http://thetesteye.com/blog/feed/", trusted: true },
      { name: "Lisa Crispin", url: "https://lisacrispin.com/feed/", trusted: true },
      { name: "Alan Richardson", url: "https://www.eviltester.com/index.xml", trusted: true },
      // Tried and left out (2026-12-18): Angie Jones (now mostly AI), Gojko Adzic
      // (no QA matches), and the Cypress, mabl and Applitools blogs. Vendor posts are
      // product news and AI listicles, and at QA's rss weight a "Cypress Ambassador
      // Spotlight" outranked real articles.
    ],
    // Base score for a trusted-feed post that matched no keyword: the adjacent
    // tier's weight, so a matched post still ranks above it.
    trustedFeedWeight: 4,
    // Overlap the weights cannot settle. "AI-powered testing tools for QA engineers"
    // matches the AI lane's core terms (mcp, llm) but only QA's adjacent ones, so it
    // was scored as AI. Testing tools and posts in testing subreddits are QA however
    // much they mention AI; matched against title, summary and source ("r/…").
    claims: [
      ["r/softwaretesting"], ["r/qualityassurance"],
      ["testing tool"], ["testing framework"], ["test automation"], ["qa engineer"],
    ],
    // ...except testing *of* AI agents, which is AI news and stays in that lane.
    claimsUnless: [
      ["agent", "eval"], ["agent", "evaluation"], ["agent", "reliability"],
      ["evaluating", "agent"], ["testing ai agent"], ["agent testing"],
    ],
    // Claims that also admit a post with no QA keyword. r/softwaretesting's
    // keyword-free posts are testing content ("my tests stayed green because one of
    // them protected the bug"); r/QualityAssurance's are mostly job hunting and
    // pharma QA, so a post from there gets in only if it talks about tests or bugs
    // (career posts that do are caught by the exclusions above).
    trustedClaims: [
      ["r/softwaretesting"],
      ["r/qualityassurance", "test"], ["r/qualityassurance", "tested"],
      ["r/qualityassurance", "testing"], ["r/qualityassurance", "bug"],
    ],
    // Articles first. With the global weights a fresh testing-subreddit question
    // (10.8) outranked a recent post by a trusted testing writer (6.9) and most Exa
    // articles, so Reddit filled the 6 QA slots. At these weights a recent article
    // outranks any Reddit post or repo; Reddit and GitHub keep the global weights.
    channelWeight: { rss: 2.0, exa: 1.8 },
  },
  {
    id: "ai",
    label: "AI / Agents",
    color: "#7c3aed",
    maxPerDigest: 8,
    keywordTiers: [
      {
        tier: "core", weight: 10, groups: [
          ["ai", "agent"], ["agentic"], ["agent", "framework"],
          ["mcp"], ["model", "context", "protocol"],
          ["claude"], ["anthropic"],
          // A phrase, not two words: ["tool", "use"] matched any post saying "use"
          // and "tool" anywhere — "worth it to migrate to this tool? … use it daily".
          ["tool use"], ["function", "calling"],
          ["llm", "eval"], ["agent", "eval"], ["evals"],
          ["prompt", "caching"], ["context", "window"],
          ["coding", "agent"], ["autonomous", "agent"],
          ["rag"], ["retrieval", "augmented"],
          ["fine", "tuning"], ["inference", "cost"],
        ],
      },
      {
        tier: "adjacent", weight: 4, groups: [
          ["openai"], ["gemini"], ["llama"], ["mistral"],
          ["vector", "database"], ["embedding"],
          ["open", "source", "model"], ["local", "llm"],
          ["ai", "governance"], ["ai", "safety"],
          ["developer", "tools", "ai"], ["copilot"],
        ],
      },
    ],
    excludeKeywords: [
      "crypto", "token price", "airdrop", "nft",
      "stock tips", "buy now", "discount code", "coupon",
      "girlfriend", "waifu", "onlyfans",
    ],
    exaQueries: [
      "news article announcing a new AI agent framework or agent tooling release",
      "recent blog post about building with the Model Context Protocol in production",
      "recent engineering blog post about evaluating LLM agent reliability",
    ],
    githubQueries: ["ai agent framework", "mcp server", "llm evaluation"],
    subreddits: ["LocalLLaMA", "MachineLearning"],
    twitterQueries: ["ai agents", "mcp protocol"],
    feeds: [
      { name: "Simon Willison", url: "https://simonwillison.net/atom/everything/" },
      { name: "Hacker News", url: "https://news.ycombinator.com/rss" },
      { name: "GitHub Blog", url: "https://github.blog/feed/" },
    ],
  },
];

// ── Noise filter ────────────────────────────────────────────────────────────
// Exa is a semantic search engine, not a news wire: ask it about MCP and it will
// happily return the SDK reference, which is an excellent page and not news. The
// first run was 4/6 documentation, so reference material is filtered structurally
// rather than by hoping the query wording keeps it out.
export const noise = {
  // Applied to EVERY lane. Exclusions used to be per-lane only, which let crypto
  // spam through the QA lane because only the AI lane listed it — a tweet about
  // "REAL NUMBERS" and XRP matched a QA keyword and sailed straight into the digest.
  globalExclude: [
    "crypto", "bitcoin", "ethereum", "xrp", "solana", "altcoin", "airdrop", "nft",
    "token price", "presale", "pump", "moon", "hodl",
    // "coin" as a bare word catches the long tail of made-up tokens that dress
    // themselves as AI infrastructure — "Lobster Coin: AI-agent infrastructure…".
    "coin", "memecoin", "tokenomics",
    "giveaway", "retweet to win", "dm me", "link in bio", "discount code", "coupon",
    "onlyfans", "casino", "betting", "forex",
  ],
  // Promotional and engagement-bait shapes, matched against the title. X's
  // engagement ranking actively rewards these, so the twitter channel needs a
  // filter that likes and retweets cannot provide.
  hypePatterns: [
    /🚨|🔥{2,}|🚀{2,}|💰|📉|📈/u,
    /\bBREAKING\b/,
    // Opening on an emoji is the marketing/thread house style. High precision:
    // a legitimate post almost never leads with one, a promo post usually does.
    /^\s*[\p{Extended_Pictographic}]/u,
    /\b(thread|mega[- ]?thread)\s*[:🧵]/i,
    /\bhere('| i)s (how|why|what)\b.{0,40}\b(nobody|no one|everyone)\b/i,
    /\b(steal|stole) (my|this)\b/i,
    /\bif i were (starting|preparing)\b/i,
    /\b\d+\s+(tips|tricks|hacks|secrets|lessons)\b/i,
  ],
  // Matched against the URL (case-insensitive substring).
  docUrlPatterns: [
    "/docs/", "/doc/", "/reference/", "/api-reference", "/getting-started",
    "/introduction", "/quickstart", "/tutorial", "/guide/", "/manual/",
    "/sdk/", "/cli/", "/changelog", "/javadoc", "/apidocs",
    "learn.microsoft.com", "developer.mozilla.org", "docs.python.org",
    "readthedocs.io", "npmjs.com/package", "pypi.org/project",
    "stackoverflow.com", "wikipedia.org",
  ],
  // Matched against the title. Reference pages are relentlessly consistent about
  // announcing themselves in the title suffix.
  docTitlePatterns: [
    " sdk", "api reference", "documentation", "| docs", "- docs",
    "getting started", "quickstart", "cheat sheet",
  ],
  // Recency shaping. Exa reports "Published: N/A" for most reference pages, so an
  // absent date is itself a weak signal that the page is evergreen rather than new.
  recency: {
    freshDays: 3, freshBonus: 5,
    recentDays: 10, recentBonus: 2,
    staleDays: 45, stalePenalty: -4,
    undatedPenalty: -3,
  },
};

// ── Delivery rules ──
export const delivery = {
  // The email is written only when the reach payload is younger than this. Older
  // than that means the Actions collection has failed, so there is nothing
  // agent-reach-backed to send — the dashboard still updates and shows the age.
  maxReachAgeHours: Number(process.env.NEWS_RADAR_MAX_AGE_HOURS ?? 24),
  // If no digest has gone out for this many days, send a one-line heartbeat so a
  // broken pipeline is distinguishable from a genuinely quiet stretch.
  heartbeatAfterDays: 3,
  // Scheduled runs send at most one digest per calendar day in `timezone`. The
  // workflow's gate job already lets only one tick a day through at 12:00; this is
  // the second line of defence. Manual runs are exempt.
  oneAutoDigestPerDay: true,
  // ...where a "day" runs from this hour to this hour in `timezone`, not midnight to
  // midnight, so a run GitHub starts after midnight still delivers the day it
  // missed. Must match the 10:00 in the workflow's gate job.
  dayStartHour: 10,
  // Hard ceiling on email rows across all lanes, after per-lane caps apply.
  maxRows: 12,
  // Items older than this never enter the digest, even if newly seen.
  maxItemAgeDays: 7,
  timezone: "Europe/Amsterdam",
};

// ── Channel weighting ───────────────────────────────────────────────────────
// Not every channel is equally newsworthy. A blog post published today is a story;
// a repo pushed today is usually just someone committing. Without this, `gh search
// --sort updated` floods the digest with brand-new personal projects, because every
// one of them looks maximally fresh.
export const channelWeight: Record<string, number> = {
  rss: 1.15,      // editorial, dated, deliberately published
  exa: 1.0,
  reddit: 0.9,
  // Lowest of the read channels. Even after the spam filters, X's median result is
  // commentary rather than news, so a tweet has to match unusually well to lead.
  twitter: 0.6,
  github: 0.6,    // interesting, but a push is not an announcement
  v2ex: 0.8,
};

// ── Collector limits (per run, per lane) ──
export const collector = {
  // Channels the scheduled run collects.
  //
  // twitter is OFF deliberately, not because it is broken — it works fine via
  // OpenCLI. Open search on X simply does not carry this kind of news: across
  // repeated runs it yielded ~1 usable item per 24 collected, and three rounds of
  // filtering each caught that round's junk while the next brought different junk
  // (crypto, then contests, then listicles). It costs ~60s a run for that.
  //
  // To turn it on usefully, put handles in a lane's `twitterHandles` and add
  // "twitter" here — searching named accounts is a different proposition from
  // searching the firehose.
  enabled: ["exa", "github", "rss", "reddit", "news", "marktplaats"] as string[],

  // Where each enabled channel runs. Everything enabled needs nothing but the
  // network (exa is Exa's hosted MCP endpoint, no key; reddit is the Arctic Shift archive),
  // so Actions collects it all and no local machine is involved. A channel left out
  // of this list would have to be collected locally with REACH_SIDE=mac into
  // data/reach-mac.json — only twitter, which needs a logged-in Chrome, and it is off.
  cloudChannels: ["exa", "github", "rss", "reddit", "news", "marktplaats"] as string[],
  // A local collection, if one is ever pushed, is merged in while younger than this.
  macMaxAgeHours: 36,

  exaResultsPerQuery: 6,
  githubResultsPerQuery: 5,
  // Quality floor for repo search. Without it, `--sort updated` returns whatever
  // was pushed in the last minute — overwhelmingly student exercises and portfolio
  // repos. A star floor is the cheapest available proxy for "anyone else cares".
  githubMinStars: 120,
  redditPostsPerSub: 8,
  // Read this many from the Latest tab, then keep the best few by engagement.
  twitterPerQuery: 25,
  twitterTopByEngagement: 6,
  feedItemsPerFeed: 12,
  // Each channel gets its own wall-clock budget. Reddit/Twitter routinely hang
  // when their backend is not connected, and a hung channel must not stall the run.
  timeoutMs: { exa: 60_000, github: 30_000, reddit: 25_000, twitter: 25_000, rss: 20_000, v2ex: 15_000, news: 20_000, marktplaats: 20_000 },
};

// ── Newspaper ─────────────────────────────────────────────────────────────────
// The second half of the morning email: general headlines and Marktplaats finds.
// Top headlines, not interest-filtered — the editors' order, newest first, never
// repeating what an earlier email already carried.
export const newspaper = {
  perSection: 5,            // headlines per section in the email
  dashboardPerSection: 12,  // the dashboard tab shows a longer list
  itemsPerFeed: 15,         // read this many from each feed
  // A headline older than this is not this morning's news, sent or not.
  maxAgeHours: 36,
  sections: [
    {
      id: "nl", label: "Netherlands", color: "#ea580c", feeds: [
        { name: "NOS", url: "https://feeds.nos.nl/nosnieuwsalgemeen", lang: "nl" },
        { name: "NU.nl", url: "https://www.nu.nl/rss/Algemeen", lang: "nl" },
      ],
    },
    {
      id: "world", label: "World", color: "#0891b2", feeds: [
        { name: "BBC", url: "https://feeds.bbci.co.uk/news/world/rss.xml" },
        { name: "The Guardian", url: "https://www.theguardian.com/world/rss" },
      ],
    },
    {
      id: "tech", label: "Tech & science", color: "#7c3aed", feeds: [
        { name: "Ars Technica", url: "https://feeds.arstechnica.com/arstechnica/index" },
        { name: "NOS Tech", url: "https://feeds.nos.nl/nosnieuwstech", lang: "nl" },
        { name: "NU.nl Wetenschap", url: "https://www.nu.nl/rss/Wetenschap", lang: "nl" },
      ],
    },
    {
      id: "economy", label: "Economy & money", color: "#ca8a04", feeds: [
        { name: "NOS Economie", url: "https://feeds.nos.nl/nosnieuwseconomie", lang: "nl" },
        { name: "BBC Business", url: "https://feeds.bbci.co.uk/news/business/rss.xml" },
        { name: "NU.nl Economie", url: "https://www.nu.nl/rss/Economie", lang: "nl" },
      ],
    },
  ] as NewsSection[],
};

// Dutch headlines (feeds marked lang: "nl") are translated to English with DeepL,
// shown with the Dutch original underneath. The key is the DEEPL_API_KEY repo
// secret; without it, or once the credit is spent, titles simply stay Dutch.
//
// The Developer plan is a ONE-TIME credit of 1M characters, not a monthly
// allowance. So only headlines that go into the email are sent to DeepL, each
// exactly once (cached in data/translations.json) — ~13 a day, ~330k characters a
// year, about three years of credit. The dashboard reuses cached translations
// but never triggers new ones.
export const translate = {
  target: "EN-GB",
  cacheDays: 60,
};

// Browse, not alerts: the newest listings per category under a price, nationwide.
// Marktplaats' own search API (the one its site uses) — no key, no browser.
export const marktplaats = {
  perCategory: 5,           // newest unseen listings per category in the email
  dashboardPerCategory: 15,
  // Marktplaats returns at most 100 per request; subcategory filtering can discard
  // most of them (bikes: ~80% are parts), so read a full page.
  fetchPerCategory: 100,
  // Kept per category in the committed payload. Far more than a day can send; the
  // rest would only grow the repo.
  keepPerCategory: 30,
  // Title words that mark a listing as someone buying, not selling.
  skipTitles: ["gevraagd", "gezocht", "ik zoek", "inkoop", "opkoper", "wij kopen", "ik koop", "te koop gevraagd"],
  // Nearly every listing carries a paid "Dagtopper" boost, private sellers included,
  // so that is not a filter. A boosted listing that resurfaces is the same URL, and
  // seen-history already stops it being sent twice.
  searches: [
    {
      // Vans (bestelauto's) are their own subcategory and would be ~15% of these.
      id: "cars", label: "Cars", color: "#2563eb", categoryIds: [91],
      minEur: 1, maxEur: 5_000, skipPaths: ["bestelauto"],
    },
    {
      id: "moto", label: "Motorcycles", color: "#dc2626", categoryIds: [678],
      minEur: 3_000, maxEur: 8_000, onlyPaths: ["motoren-"],
    },
    {
      // Computers, Audio/TV/Photo, Telecom, Consoles. Games, software, cases, cables
      // and other accessories dominate the cheap end and are left out.
      id: "electronics", label: "Electronics", color: "#0d9488", categoryIds: [322, 31, 820, 356],
      minEur: 1, maxEur: 150,
      skipPaths: [
        "games-", "software", "hoesjes", "kabels", "accessoires", "toebehoren", "onderdelen",
        "opladers", "benodigdheden", "geheugenkaarten", "statieven", "beugels", "discs",
      ],
    },
    {
      // Actual bicycles only: no parts, accessories, mopeds, or children's bikes.
      id: "bikes", label: "Bikes", color: "#16a34a", categoryIds: [445],
      minEur: 1, maxEur: 250, onlyPaths: ["fietsen-"],
      skipPaths: ["kinderfiets", "fietsen-meisjes", "fietsen-jongens"],
    },
    {
      // Carpet tiles from flooring outlets are a fifth of this category; they go.
      id: "home", label: "Home & furniture", color: "#9333ea", categoryIds: [504],
      minEur: 1, maxEur: 100, skipPaths: ["stoffering"],
    },
  ] as MarktplaatsSearch[],
};
