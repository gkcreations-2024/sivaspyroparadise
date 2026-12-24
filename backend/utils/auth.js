const crypto = require("crypto");

const FIREBASE_CERTS_URL =
  "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com";

let cachedCerts = null;
let cachedCertsExpiresAt = 0;

function getSecret() {
  const secret = process.env.ADMIN_TOKEN_SECRET;
  if (!secret && process.env.NODE_ENV === "production") {
    console.warn("[Auth] ADMIN_TOKEN_SECRET is not set in production! Set a strong random secret.");
  }
  return secret || "sivapyro-atlas-default-secret";
}

function getFirebaseProjectId() {
  return String(process.env.FIREBASE_PROJECT_ID || "sivaspyro").trim();
}

function getAllowedAdminEmails() {
  return String(process.env.ADMIN_EMAILS || "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(String(password), salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

function verifyPassword(password, storedHash) {
  const [salt, key] = String(storedHash || "").split(":");
  if (!salt || !key) return false;
  const keyBuf = Buffer.from(key, "hex");
  const derivedBuf = crypto.scryptSync(String(password), salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

function signAdminToken(username) {
  const payload = {
    u: username,
    exp: Date.now() + 12 * 60 * 60 * 1000,
  };
  const b64 = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto.createHmac("sha256", getSecret()).update(b64).digest("base64url");
  return `${b64}.${sig}`;
}

function verifyAdminToken(token) {
  try {
    const [b64, sig] = String(token || "").split(".");
    if (!b64 || !sig) return null;
    const expected = crypto.createHmac("sha256", getSecret()).update(b64).digest("base64url");
    if (sig.length !== expected.length) return null;
    if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
    const payload = JSON.parse(Buffer.from(b64, "base64url").toString("utf8"));
    if (!payload.exp || Date.now() > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

async function getFirebasePublicCerts() {
  if (cachedCerts && Date.now() < cachedCertsExpiresAt) {
    return cachedCerts;
  }
  const res = await fetch(FIREBASE_CERTS_URL);
  if (!res.ok) {
    throw new Error(`Failed to fetch Firebase public keys (HTTP ${res.status})`);
  }
  const certs = await res.json();
  const cc = String(res.headers.get("cache-control") || "");
  const match = cc.match(/max-age=(\d+)/i);
  const maxAgeMs = match ? Number(match[1]) * 1000 : 3600 * 1000;
  cachedCerts = certs;
  cachedCertsExpiresAt = Date.now() + maxAgeMs;
  return certs;
}

async function verifyFirebaseIdToken(idToken) {
  const parts = String(idToken || "").split(".");
  if (parts.length !== 3) return null;

  const [headerB64, payloadB64, sigB64] = parts;
  let header;
  let payload;
  try {
    header = JSON.parse(Buffer.from(headerB64, "base64url").toString("utf8"));
    payload = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
  } catch {
    return null;
  }

  if (header.alg !== "RS256" || !header.kid) return null;

  const projectId = getFirebaseProjectId();
  const nowSec = Math.floor(Date.now() / 1000);
  if (!payload.sub || typeof payload.sub !== "string") return null;
  if (payload.aud !== projectId) return null;
  if (payload.iss !== `https://securetoken.google.com/${projectId}`) return null;
  if (!payload.exp || payload.exp <= nowSec) return null;
  if (!payload.iat || payload.iat > nowSec + 300) return null;

  const certs = await getFirebasePublicCerts();
  const pem = certs[header.kid];
  if (!pem) return null;

  const verifier = crypto.createVerify("RSA-SHA256");
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const sigBuf = Buffer.from(sigB64, "base64url");
  if (!verifier.verify(pem, sigBuf)) return null;

  const allowedEmails = getAllowedAdminEmails();
  const email = String(payload.email || "").trim().toLowerCase();
  if (!allowedEmails.length) {
    throw new Error("ADMIN_EMAILS is not configured on the server.");
  }
  if (!email || !allowedEmails.includes(email)) {
    const err = new Error(`Access denied for "${email || payload.sub}". Not in ADMIN_EMAILS.`);
    err.statusCode = 403;
    throw err;
  }

  return payload;
}

async function requireAdmin(req, res, next) {
  const authHeader = req.headers.authorization || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!token) {
    return res.status(401).json({ error: "Unauthorized. Please sign in again." });
  }

  const localVerified = verifyAdminToken(token);
  if (localVerified) {
    req.adminUser = localVerified.u;
    return next();
  }

  try {
    const fbVerified = await verifyFirebaseIdToken(token);
    if (fbVerified) {
      req.adminUser = fbVerified.email || fbVerified.sub;
      return next();
    }
  } catch (err) {
    return res.status(err.statusCode || 401).json({ error: err.message });
  }

  return res.status(401).json({ error: "Unauthorized. Please sign in again." });
}

module.exports = {
  hashPassword,
  verifyPassword,
  signAdminToken,
  verifyAdminToken,
  verifyFirebaseIdToken,
  requireAdmin,
};
