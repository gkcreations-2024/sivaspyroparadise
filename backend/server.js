const path = require("path");
const { app, connectMongoAtlas } = require("./app");

const PORT = Number(process.env.PORT) || 5501;
const FRONTEND_DIR = path.resolve(__dirname, "../frontend/sivapyroparadise");

// Serve static storefront & admin panel locally
app.use(require("express").static(FRONTEND_DIR));
app.get("/", (req, res) => {
  res.sendFile(path.join(FRONTEND_DIR, "index.html"));
});

// Call app.listen() immediately (required by Hostinger Node.js hosting — no require.main guard or blocking DB wait)
app.listen(PORT, () => {
  console.log(`Siva's Pyro Paradise server running on port ${PORT}`);
});

connectMongoAtlas().catch((err) => {
  console.error("[Atlas] Initial background connection failed:", err.message);
});

module.exports = { app, connectMongoAtlas };
