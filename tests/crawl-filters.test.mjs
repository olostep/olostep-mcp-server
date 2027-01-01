// create_crawl's URL pattern filters reach the API under its own names, against a local stub of the API.
// Run with: npm run build && npm run test:crawl-filters

import assert from "node:assert/strict";
import { createServer } from "node:http";
import { after, before, test } from "node:test";

let server;
let received;

before(async () => {
  server = createServer((request, response) => {
    let raw = "";
    request.on("data", (chunk) => (raw += chunk));
    request.on("end", () => {
      received = { method: request.method, path: new URL(request.url, "http://localhost").pathname, body: JSON.parse(raw || "{}") };
      response.writeHead(200, { "content-type": "application/json" });
      response.end(JSON.stringify({ id: "crawl_1", status: "in_progress" }));
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  process.env.OLOSTEP_API_URL = `http://127.0.0.1:${server.address().port}/v1`;
});

after(() => {
  server.closeAllConnections();
  server.close();
});

const crawl = async (args) => {
  const { createCrawl } = await import("../build/tools/createCrawl.js");
  received = undefined;
  const result = await createCrawl.handler(
    { url: "https://a.com/docs", output_format: "markdown", wait_for_completion_seconds: 0, ...args },
    "key",
  );
  assert.notEqual(result.isError, true, result.content?.[0]?.text);
  return received;
};

test("create_crawl sends include_url_patterns and exclude_url_patterns as include_urls and exclude_urls", async () => {
  const { method, path, body } = await crawl({
    include_url_patterns: ["/docs/**", "/guides/**"],
    exclude_url_patterns: ["/docs/archive/**"],
  });
  assert.equal(method, "POST");
  assert.equal(path, "/v1/crawls");
  assert.deepEqual(body.include_urls, ["/docs/**", "/guides/**"]);
  assert.deepEqual(body.exclude_urls, ["/docs/archive/**"]);
  assert.equal("include_url_patterns" in body, false);
  assert.equal("exclude_url_patterns" in body, false);
});

test("create_crawl sends no URL filters when none are given", async () => {
  const { body } = await crawl({});
  assert.equal("include_urls" in body, false);
  assert.equal("exclude_urls" in body, false);
  assert.equal(body.start_url, "https://a.com/docs");
});

test("create_crawl does not send an empty pattern list", async () => {
  const { body } = await crawl({ include_url_patterns: [], exclude_url_patterns: [] });
  assert.equal("include_urls" in body, false);
  assert.equal("exclude_urls" in body, false);
});

test("create_crawl's schema accepts pattern arrays and rejects a bare string", async () => {
  const { createCrawl } = await import("../build/tools/createCrawl.js");
  assert.equal(createCrawl.schema.include_url_patterns.safeParse(["/blog/**"]).success, true);
  assert.equal(createCrawl.schema.include_url_patterns.safeParse(undefined).success, true);
  assert.equal(createCrawl.schema.exclude_url_patterns.safeParse("/blog/**").success, false);
});
