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
