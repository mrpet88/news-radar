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
