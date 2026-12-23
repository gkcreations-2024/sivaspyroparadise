const assert = require("assert");
const http = require("http");
const mongoose = require("mongoose");
const { app, connectMongoAtlas } = require("../app");

function request(server, method, path, body, headers = {}) {
  return new Promise((resolve, reject) => {
    const addr = server.address();
    const payload = body !== undefined ? JSON.stringify(body) : null;
    const req = http.request(
      {
        hostname: "127.0.0.1",
        port: addr.port,
        path,
        method,
        headers: {
          ...(payload ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(payload) } : {}),
          ...headers,
        },
      },
      (res) => {
        let data = "";
        res.on("data", (chunk) => (data += chunk));
        res.on("end", () => {
          let json = null;
          try {
            json = JSON.parse(data);
          } catch {
            // non-JSON
          }
          resolve({ status: res.statusCode, headers: res.headers, json, raw: data });
        });
      }
    );
    req.on("error", reject);
    if (payload) req.write(payload);
    req.end();
  });
}

async function run() {
  const dbOk = await connectMongoAtlas();
  assert.strictEqual(dbOk, true, "MongoDB Atlas should connect");

  const server = app.listen(0);
  let passed = 0;
  try {
    // 1. Health endpoint
    const health = await request(server, "GET", "/api/health");
    assert.strictEqual(health.status, 200);
    assert.strictEqual(health.json.ok, true);
    assert.strictEqual(health.json.dbConnected, true);
    passed++;

    // 2. Storefront endpoint + no-store cache headers
    const storefront = await request(server, "GET", "/api/storefront");
    assert.strictEqual(storefront.status, 200);
    assert.ok(
      String(storefront.headers["cache-control"] || "").includes("no-store"),
      "Storefront must return Cache-Control: no-store"
    );
    assert.ok(Array.isArray(storefront.json.products), "products should be an array");
    assert.ok(Array.isArray(storefront.json.types), "types should be an array");
    passed++;

    // 3. Public news ticker endpoint
    const news = await request(server, "GET", "/api/news/public");
    assert.strictEqual(news.status, 200);
    assert.ok(Array.isArray(news.json.items), "news items should be an array");
    passed++;

    // 4. Protected admin endpoint rejects unauthenticated calls
    const adminProds = await request(server, "GET", "/api/products");
    assert.strictEqual(adminProds.status, 401);
    passed++;

    // 5. Order endpoint enforces terms acceptance
    const noTermsOrder = await request(server, "POST", "/api/orders", {
      customerDetails: {
        name: "Test User",
        mobile: "9876543210",
        address: "123 Main Rd",
        pincode: "626123",
      },
      cartDetails: [{ name: "Test", quantity: 1, price: 100 }],
      termsAccepted: false,
    });
    assert.strictEqual(noTermsOrder.status, 400);
    assert.ok(String(noTermsOrder.json.error || "").toLowerCase().includes("terms"));
    passed++;

    // 6. Newsletter endpoint validates email format
    const badNewsletter = await request(server, "POST", "/api/newsletter", {
      email: "not-an-email",
    });
    assert.strictEqual(badNewsletter.status, 400);
    passed++;

    // 7. Malformed JSON returns 400 JSON error
    const badJson = await new Promise((resolve, reject) => {
      const addr = server.address();
      const req = http.request(
        {
          hostname: "127.0.0.1",
          port: addr.port,
          path: "/api/newsletter",
          method: "POST",
          headers: { "Content-Type": "application/json", "Content-Length": 3 },
        },
        (res) => {
          let data = "";
          res.on("data", (c) => (data += c));
          res.on("end", () => resolve({ status: res.statusCode, raw: data }));
        }
      );
      req.on("error", reject);
      req.write("{ba");
      req.end();
    });
    assert.strictEqual(badJson.status, 400);
    passed++;

    console.log(`ALL ${passed} BACKEND SMOKE TESTS PASSED.`);
  } finally {
    server.close();
    await mongoose.disconnect();
  }
}

run().catch((err) => {
  console.error("SMOKE TEST FAILED:", err);
  process.exit(1);
});
