const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

// These tests deliberately use no database or production credentials.
process.env.MONGODB_URI = "";
const { handler } = require("../../netlify/functions/api");

function event(path) {
  return {
    path,
    httpMethod: "GET",
    headers: { host: "example.netlify.app" },
    queryStringParameters: null,
    requestContext: { identity: { sourceIp: "127.0.0.1" } },
  };
}

test("Netlify paths reach the Express API", async () => {
  for (const path of ["/api/health", "/.netlify/functions/api/health"]) {
    const response = await handler(event(path), {});
    assert.equal(response.statusCode, 200);
    assert.equal(JSON.parse(response.body).ok, true);
  }
  const response = await handler(event("/api/news/public"), {});
  assert.equal(response.statusCode, 503);
  assert.match(JSON.parse(response.body).error, /MONGODB_URI/);
});

test("ticker appears after the visible header and refreshes", async () => {
  const nodes = new Map();
  let ready;
  let inserted;
  const header = { parentNode: {}, insertAdjacentElement(position, bar) {
    assert.equal(position, "afterend");
    inserted = bar;
    nodes.set(bar.id, bar);
  } };
  const document = {
    head: { appendChild(node) { nodes.set(node.id, node); } },
    getElementById(id) { return nodes.get(id); },
    querySelector(selector) { return selector === ".spp-main-header" ? header : null; },
    createElement() { return {
      style: { setProperty() {} },
      setAttribute() {},
      remove() { nodes.delete(this.id); },
    }; },
    addEventListener(name, fn) { if (name === "DOMContentLoaded") ready = fn; },
  };
  let items = [{ badge: "NEWS", text: "First update" }];
  const window = { location: { protocol: "https:", origin: "https://example.netlify.app" }, setInterval() {} };
  const fetch = async () => ({ ok: true, json: async () => ({ items }) });
  const source = fs.readFileSync("frontend/sivapyroparadise/assets/js/news-ticker.js", "utf8");
  vm.runInNewContext(source, { window, document, fetch, console, Date });
  ready();
  await new Promise(setImmediate);
  assert.match(inserted.innerHTML, /First update/);
  items = [{ text: "Second update" }];
  await window.refreshSppNewsTicker();
  assert.match(inserted.innerHTML, /Second update/);
  items = [];
  await window.refreshSppNewsTicker();
  assert.equal(nodes.has("sppNewsTickerBar"), false);
});

 test('published redirects do not override the Netlify API function', () => {
  const rules = fs.readFileSync('frontend/sivapyroparadise/_redirects', 'utf8')
    .split(/\r?\n/).filter(line => line.trim() && !line.trim().startsWith('#'));
  assert.equal(rules.some(line => line.trim().startsWith('/api')), false);
});
