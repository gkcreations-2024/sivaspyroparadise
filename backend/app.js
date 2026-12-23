const dns = require("dns");
const path = require("path");
const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
require("dotenv").config({ path: path.resolve(__dirname, ".env") });

const apiRoutes = require("./routes/api");
const { seedCatalogIfEmpty } = require("./seed/seedCatalog");

const app = express();

const allowedOrigins = String(process.env.CORS_ORIGIN || "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: allowedOrigins.length
      ? (origin, cb) => {
          if (!origin || allowedOrigins.includes(origin)) return cb(null, true);
          return cb(new Error("CORS origin not allowed"));
        }
      : true,
  })
);
app.use(express.json({ limit: "10mb" }));

let connectPromise = null;
let seedCompleted = false;

async function connectMongoAtlas() {
  if (mongoose.connection.readyState === 1 && seedCompleted) {
    return true;
  }
  if (connectPromise) {
    return connectPromise;
  }

  const uri = String(process.env.MONGODB_URI || "").trim();
  if (!uri) {
    console.warn(
      "[Atlas] MONGODB_URI is empty — set MONGODB_URI in environment variables or backend/.env."
    );
    return false;
  }

  connectPromise = (async () => {
    try {
      if (mongoose.connection.readyState !== 1) {
        try {
          if (!process.env.VERCEL && uri.startsWith("mongodb+srv://")) {
            dns.setServers(["8.8.8.8", "1.1.1.1"]);
          }
        } catch {
          // Ignore DNS override failures in restricted environments
        }
        await mongoose.connect(uri, { serverSelectionTimeoutMS: 8000 });
        console.log("[Atlas] Connected to MongoDB Atlas successfully.");
      }

      if (!seedCompleted) {
        const seedRes = await seedCatalogIfEmpty();
        seedCompleted = true;
        if (seedRes.seeded) {
          console.log(
            `[Atlas] Auto-seeded catalog: ${seedRes.categories} categories, ${seedRes.types} cracker types, ${seedRes.products} products.`
          );
        } else {
          console.log(
            `[Atlas] Existing catalog found (${seedRes.categories} categories, ${seedRes.products} products).`
          );
        }
      }
      return true;
    } catch (err) {
      console.error("[Atlas] MongoDB connection failed:", err.message);
      return false;
    } finally {
      connectPromise = null;
    }
  })();

  return connectPromise;
}

// Ensure MongoDB Atlas connects lazily in serverless environments (e.g. Vercel)
app.use("/api", async (req, res, next) => {
  try {
    if (mongoose.connection.readyState !== 1 || !seedCompleted) {
      await connectMongoAtlas();
    }
  } catch {
    // Downstream requireDb handles unavailable DB cleanly with HTTP 503
  }
  next();
});

app.use("/api", apiRoutes);

// Global JSON error handler (handles malformed JSON, CORS errors, and uncaught route errors)
app.use((err, req, res, next) => {
  if (!err) return next();
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Invalid JSON request body." });
  }
  if (err.message === "CORS origin not allowed") {
    return res.status(403).json({ error: "Origin not allowed by CORS policy." });
  }
  console.error("[Express Error]", err);
  res.status(err.status || 500).json({ error: err.message || "Internal server error." });
});

module.exports = { app, connectMongoAtlas };
