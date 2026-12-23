const crypto = require("crypto");

function isProduction() {
  return process.env.NODE_ENV === "production" || Boolean(process.env.AWS_LAMBDA_FUNCTION_NAME);
}

function getSecret() {
  const secret = process.env.ADMIN_TOKEN_SECRET;
  if (!secret && isProduction()) {
    throw new Error("ADMIN_TOKEN_SECRET must be configured in production.");
  }
  return secret || "sivapyro-atlas-default-secret";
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

function requireAdmin(req, res, next) {
  const authHeader = req.headers.authorization || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  const verified = verifyAdminToken(token);
  if (!verified) {
    return res.status(401).json({ error: "Unauthorized. Please sign in again." });
  }
  req.adminUser = verified.u;
  next();
}

module.exports = {
  isProduction,
  hashPassword,
  verifyPassword,
  signAdminToken,
  verifyAdminToken,
  requireAdmin,
};
