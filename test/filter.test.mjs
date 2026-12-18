// Lane assignment against the live config. Runs on the compiled output: `npm test`
// builds first. Node's own test runner, so the project stays dependency-free.
import { test } from "node:test";
import assert from "node:assert/strict";
import { lanes } from "../dist/config.js";
import { scoreItem } from "../dist/filter.js";

const item = (o) => ({
  id: o.url,
  collectedAt: new Date().toISOString(),
  publishedAt: new Date().toISOString(),
  ...o,
});

test("an AI-powered testing-tool repo is QA, not AI", () => {
  const got = scoreItem(item({
    channel: "github",
    laneHint: "ai",
    source: "tugkanboz",
    url: "https://github.com/tugkanboz/awesome-ai-testing",
    title: "tugkanboz/awesome-ai-testing — A curated list of AI-powered testing tools, frameworks, and resources for QA engineers. From test generation to self-healing automation, MCP-based testing, LLM evaluatio",
    summary: "A curated list of AI-powered testing tools, frameworks, and resources for QA engineers. From test generation to self-healing automation, MCP-based testing, LLM evaluation, and more.",
  }), lanes);
  assert.equal(got?.lane, "qa");
});

test("a r/softwaretesting post about ReportPortal is QA, not AI", () => {
  const got = scoreItem(item({
    channel: "reddit",
    laneHint: "qa",
    source: "r/softwaretesting",
    url: "https://www.reddit.com/r/softwaretesting/comments/1xxxtde/reportportal/",
    title: "ReportPortal",
    summary: "Does anyone have experience or use it daily if it's worth it to migrate to this tool? Is it easy to make own integrations or if its not listed as out of the box plugin it aint worth hussle? Currently I have just basic reporting page which lists tests (unit, integration, e2e) from different enviroments but it only have run status and in detail each scenario result + logs if it failed or is inco",
  }), lanes);
  assert.equal(got?.lane, "qa");
});

test("a post purely about AI agents stays AI", () => {
  const got = scoreItem(item({
    channel: "rss",
    laneHint: "ai",
    source: "Simon Willison",
    url: "https://example.com/agent-framework",
    title: "A new open-source AI agent framework with MCP support",
    summary: "The framework lets coding agents call tools over the Model Context Protocol and hand work between sub-agents.",
  }), lanes);
  assert.equal(got?.lane, "ai");
});

test("testing AI agents stays AI, even from a testing subreddit", () => {
  const got = scoreItem(item({
    channel: "reddit",
    laneHint: "qa",
    source: "r/softwaretesting",
    url: "https://www.reddit.com/r/softwaretesting/comments/x/agent_evals/",
    title: "How are you running agent evals for AI agent reliability?",
    summary: "We have an agentic workflow in production and want regression checks on the agent's tool calls.",
  }), lanes);
  assert.equal(got?.lane, "ai");
});

// Career posts dominate r/QualityAssurance; they are not QA news, and a claimed
// post the QA lane excludes must not fall through to the AI lane instead.
for (const [title, summary] of [
  ["QA tester job", ""],
  ["**Title: [Open to Work] Automation Test Engineer | Java | Selenium | API Testing | 2+ Years", ""],
  ["Anyone at Amazon? What’s the interview process like for a Quality Assurance Tech (QAT) or QAE?", "One of my friend preparing for an Amazon Quality Assurance Engineer interview."],
  ["Need some advice about career path", "I work with Playwright Automation. How can I transition to testing LLMs or Gen AI agents in general?"],
  ["Advice to upskill", ""],
]) {
  test(`a career post is dropped: ${title.slice(0, 40)}`, () => {
    const got = scoreItem(item({
      channel: "reddit", laneHint: "qa", source: "r/QualityAssurance",
      url: `https://www.reddit.com/r/QualityAssurance/comments/${encodeURIComponent(title)}/`,
      title, summary,
    }), lanes);
    assert.equal(got, null);
  });
}

test("a testing post that mentions a CI job is still QA", () => {
  const got = scoreItem(item({
    channel: "exa", source: "dev.to",
    url: "https://dev.to/x/flaky-tests",
    title: "I Asked an LLM to Find Our Flaky Tests. The Final Version Runs on 80 Lines of Rules",
    summary: "For a nightly job that is two runs; for a job that runs every 15 minutes the window is wider.",
  }), lanes);
  assert.equal(got?.lane, "qa");
});

// December: a keyword-free r/QualityAssurance post was admitted on its subreddit
// alone, so job hunting filled the QA lane. Only r/softwaretesting is trusted that far.
const rq = (title, summary = "") => item({
  channel: "reddit", laneHint: "qa", source: "r/QualityAssurance",
  url: `https://www.reddit.com/r/QualityAssurance/comments/${encodeURIComponent(title)}/`,
  title, summary,
});

test("keyword-free r/QualityAssurance posts are dropped", () => {
  for (const t of ["Looking for referrals.", "Seeking Guidance on Restarting My Career",
    "I built a free, searchable Korean Pharmacopoeia (English version)"])
    assert.equal(scoreItem(rq(t), lanes), null, t);
});

test("job-seeking posts with QA words are dropped", () => {
  for (const t of [
    "[FOR HIRE] Software QA Tester | 3 Years of Experience | Manual & AI-Assisted Automation",
    "SDET 3 with 8 YOE, interviewing after a long gap. What are QA technical rounds like now with AI?",
    "Looking for Job Opportunities – QA Engineer / Senior QA Engineer | Mumbai",
    "Unemployed QA here, bored of sitting at my desk. Got any testing work you never got around to?",
    "Made redundant today 🙃",
  ]) assert.equal(scoreItem(rq(t), lanes), null, t);
});

test("a r/QualityAssurance post that matches a QA keyword stays QA", () => {
  const got = scoreItem(rq("What's the one browser-specific bug that made it to production for you this year?",
    "Our Playwright suite passed on Chromium but Safari broke checkout."), lanes);
  assert.equal(got?.lane, "qa");
});

test("a keyword-free r/softwaretesting post still lands in QA", () => {
  const got = scoreItem(item({
    channel: "reddit", laneHint: "qa", source: "r/softwaretesting",
    url: "https://www.reddit.com/r/softwaretesting/comments/x/protected_bug/",
    title: "My tests stayed green because one of them protected the bug",
  }), lanes);
  assert.equal(got?.lane, "qa");
});

test("a recent article by a testing writer outranks a fresh testing-subreddit post", () => {
  const daysAgo = (n) => new Date(Date.now() - n * 86_400_000).toISOString();
  const blog = scoreItem(item({
    channel: "rss", laneHint: "qa", source: "Dan Ashby",
    url: "https://danashby.co.uk/quality-is-a-system", publishedAt: daysAgo(7),
    title: "Quality Isn't an Activity… It's a System!",
  }), lanes);
  const forum = scoreItem(item({
    channel: "reddit", laneHint: "qa", source: "r/softwaretesting",
    url: "https://www.reddit.com/r/softwaretesting/comments/x/loadrunner/",
    title: "Have you tried using LoadRunner TruClient for browser-level load testing?",
  }), lanes);
  assert.equal(blog?.lane, "qa");
  assert.equal(forum?.lane, "qa");
  assert.ok(blog.score > forum.score, `${blog.score} vs ${forum.score}`);
});
