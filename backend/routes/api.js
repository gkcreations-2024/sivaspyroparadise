const crypto = require("crypto");
const express = require("express");
const mongoose = require("mongoose");
const nodemailer = require("nodemailer");

const Category = require("../models/Category");
const CrackerType = require("../models/CrackerType");
const Product = require("../models/Product");
const Order = require("../models/Order");
const Enquiry = require("../models/Enquiry");
const Newsletter = require("../models/Newsletter");
const Offer = require("../models/Offer");
const NewsItem = require("../models/NewsItem");
const AdminConfig = require("../models/AdminConfig");

function sanitizeNewsLink(raw) {
  const val = String(raw || "").trim();
  if (!val) return "";
  if (/^(javascript|data|vbscript):/i.test(val)) return "";
  if (/^(https?:\/\/|\.{0,2}\/|#|[a-z0-9][a-z0-9._-]*(\.html?|\/|\?|#|$))/i.test(val)) {
    return val;
  }
  return "";
}

const {
  hashPassword,
  verifyPassword,
  signAdminToken,
  verifyFirebaseIdToken,
  requireAdmin,
} = require("../utils/auth");
const { resetCatalogToSeed, ensureAdminAndOffer } = require("../seed/seedCatalog");

const router = express.Router();

const loginAttempts = new Map();
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_ATTEMPTS = 10;

function checkLoginRateLimit(req, res, next) {
  const ip =
    String(req.headers["x-forwarded-for"] || req.ip || "unknown")
      .split(",")[0]
      .trim();
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || now > entry.resetAt) {
    loginAttempts.set(ip, { count: 1, resetAt: now + LOGIN_WINDOW_MS });
    return next();
  }
  if (entry.count >= LOGIN_MAX_ATTEMPTS) {
    return res.status(429).json({
      error: "Too many login attempts. Please wait 15 minutes and try again.",
    });
  }
  entry.count += 1;
  next();
}

function requireDb(req, res, next) {
  if (mongoose.connection.readyState !== 1) {
    return res.status(503).json({
      error:
        "MongoDB Atlas is not connected. Check the MONGODB_URI environment variable and database access.",
    });
  }
  next();
}

function generateOrderIds() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  const rand = () => crypto.randomBytes(3).toString("hex").toUpperCase();
  return {
    orderNumber: `ORD-${y}${m}${d}-${rand()}`,
    invoiceNo: `INV-${y}${m}${d}-${rand()}`,
  };
}

function normalizeMobile(raw) {
  const digits = String(raw || "").replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) return digits.slice(1);
  return digits;
}

function normalizePaymentMethod(raw) {
  const val = String(raw || "").trim().toLowerCase();
  if (!val) return "CASH_ON_DELIVERY";
  if (val.includes("cash") || val === "cod" || val === "cash_on_delivery") {
    return "CASH_ON_DELIVERY";
  }
  if (val.includes("upi") || val.includes("gpay") || val.includes("phonepe") || val.includes("paytm")) {
    return "UPI_GPAY";
  }
  if (val.includes("bank") || val.includes("neft") || val.includes("imps")) {
    return "BANK_TRANSFER";
  }
  if (val === "direct_order" || val === "direct") return "DIRECT_ORDER";
  return String(raw).trim().toUpperCase().replace(/[^A-Z0-9_]+/g, "_");
}

async function sendOrderEmailIfConfigured(order) {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM } = process.env;
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS || !order.customer.email) {
    return false;
  }
  try {
    const transporter = nodemailer.createTransport({
      host: SMTP_HOST,
      port: Number(SMTP_PORT) || 587,
      secure: Number(SMTP_PORT) === 465,
      auth: { user: SMTP_USER, pass: SMTP_PASS },
    });
    const rows = order.items
      .map(
        (i, idx) =>
          `${idx + 1}. ${i.name} (${i.packing || "-"}) x ${i.qty} @ ₹${i.price} = ₹${i.total}`
      )
      .join("\n");
    await transporter.sendMail({
      from: SMTP_FROM || SMTP_USER,
      to: order.customer.email,
      subject: `Order Confirmation ${order.invoiceNo} - Siva's Pyro Paradise`,
      text: `Thank you ${order.customer.name}!\n\nOrder #: ${order.orderNumber}\nInvoice #: ${order.invoiceNo}\nTotal Amount: ₹${order.totalAmount}\n\nItems:\n${rows}\n\nSiva's Pyro Paradise, Sivakasi`,
    });
    return true;
  } catch (err) {
    console.warn("SMTP email skipped due to error:", err.message);
    return false;
  }
}

/* ================= HEALTH ================= */
router.get("/health", (req, res) => {
  res.json({
    ok: true,
    dbConnected: mongoose.connection.readyState === 1,
    readyState: mongoose.connection.readyState,
  });
});

/* ================= PUBLIC STOREFRONT ROUTES ================= */
router.get("/storefront", requireDb, async (req, res) => {
  try {
    res.set("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
    res.set("Pragma", "no-cache");
    res.set("Expires", "0");
    const [categories, types, products, offer, news] = await Promise.all([
      Category.find({}).sort({ createdAt: 1 }),
      CrackerType.find({}).sort({ createdAt: 1 }),
      Product.find({ visible: { $ne: false } }).sort({ createdAt: 1 }),
      Offer.findOne({ key: "storewide" }),
      NewsItem.find({ active: { $ne: false } }).sort({ sortOrder: 1, createdAt: -1 }),
    ]);
    res.json({
      categories,
      types,
      products,
      offer: offer || { enabled: false, percent: 80, banner: "" },
      news,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get("/news/public", requireDb, async (req, res) => {
  res.set("Cache-Control", "no-store");
  try {
    const items = await NewsItem.find({ active: { $ne: false } }).sort({
      sortOrder: 1,
      createdAt: -1,
    });
    res.json({ items });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post("/orders", requireDb, async (req, res) => {
  try {
    const body = req.body || {};
    const customerDetails = body.customerDetails || {};
    const cartDetails = body.cartDetails || [];

    const name = String(customerDetails.name || "").trim();
    const mobile = normalizeMobile(customerDetails.mobile);
    const email = String(customerDetails.email || "").trim();
    const address = String(customerDetails.address || "").trim();
    const city = String(customerDetails.city || "").trim();
    const pincode = String(customerDetails.pincode || "").trim();
    const referred = String(customerDetails.referred || "Direct").trim() || "Direct";
    const paymentMethod = normalizePaymentMethod(
      body.paymentMethod || customerDetails.paymentMethod
    );
    const termsAccepted = body.termsAccepted === true;
    const rawAcceptedAt = body.termsAcceptedAt ? new Date(body.termsAcceptedAt) : new Date();
    const termsAcceptedAt = Number.isNaN(rawAcceptedAt.getTime()) ? new Date() : rawAcceptedAt;

    if (!termsAccepted) {
      return res.status(400).json({
        error: "Please read and agree to the Order Terms & Conditions before placing your order.",
      });
    }

    if (!name || name.length < 2) {
      return res.status(400).json({ error: "Please enter customer name (at least 2 characters)." });
    }
    if (!/^\d{10}$/.test(mobile)) {
      return res.status(400).json({ error: "Please enter a valid 10-digit mobile number." });
    }
    if (!address) {
      return res.status(400).json({ error: "Shipping address is required." });
    }
    if (pincode && !/^\d{6}$/.test(pincode)) {
      return res.status(400).json({ error: "Please enter a valid 6-digit PIN code." });
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: "Please enter a valid email address." });
    }
    if (!Array.isArray(cartDetails) || cartDetails.length === 0) {
      return res.status(400).json({ error: "Your cart is empty. Please add crackers before ordering." });
    }

    const dbProducts = await Product.find({});
    const normalizeName = (s) => String(s || "").trim().replace(/\s+/g, " ").toLowerCase();
    const byName = new Map(dbProducts.map((p) => [normalizeName(p.name), p]));
    const byCode = new Map(dbProducts.map((p) => [String(p.code || "").trim().toLowerCase(), p]));

    const normalizedItems = [];
    let computedTotal = 0;

    for (const rawItem of cartDetails) {
      if (!rawItem || typeof rawItem !== "object") continue;
      const nameStr = String(rawItem.name || "").trim().replace(/\s+/g, " ");
      if (!nameStr) {
        return res.status(400).json({ error: "Every cart item must include a product name." });
      }
      const qty = parseInt(rawItem.quantity || rawItem.qty, 10);
      if (!Number.isFinite(qty) || qty < 1) {
        return res.status(400).json({ error: `Invalid quantity for "${nameStr}".` });
      }

      const codeStr = String(rawItem.code || "").trim();
      const matched =
        (codeStr && byCode.get(codeStr.toLowerCase())) ||
        byName.get(normalizeName(nameStr));

      const parsedUnitPrice = parseFloat(String(rawItem.price || "0").replace(/[^\d.]/g, "")) || 0;
      const unitPrice = matched ? Number(matched.price) : parsedUnitPrice;
      if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
        return res.status(400).json({ error: `Invalid price for "${nameStr}".` });
      }

      const lineTotal = Math.round(unitPrice * qty * 100) / 100;
      computedTotal = Math.round((computedTotal + lineTotal) * 100) / 100;

      normalizedItems.push({
        productId: matched ? (matched._id ? matched._id.toString() : matched.id || "") : "",
        code: matched ? matched.code : codeStr,
        name: matched ? matched.name : nameStr,
        packing: matched ? matched.per : String(rawItem.packing || "").trim(),
        qty,
        mrp: matched ? Number(matched.mrp) : unitPrice,
        price: unitPrice,
        total: lineTotal,
        image: matched ? matched.image : "./assets/crackers/1.webp",
      });
    }

    if (normalizedItems.length === 0 || computedTotal <= 0) {
      return res.status(400).json({ error: "Cart must contain at least one valid product." });
    }

    let order = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      const ids = generateOrderIds();
      try {
        order = await Order.create({
          orderNumber: ids.orderNumber,
          invoiceNo: ids.invoiceNo,
          customer: {
            name,
            mobile,
            email,
            address,
            city,
            pincode,
            referred,
          },
          items: normalizedItems,
          totalAmount: computedTotal,
          paymentMethod,
          paymentStatus: "Pending",
          status: "Pending",
          termsAccepted: true,
          termsAcceptedAt,
        });
        break;
      } catch (createErr) {
        if (createErr && createErr.code === 11000 && attempt < 2) {
          continue;
        }
        throw createErr;
      }
    }

    console.log(
      `[Order Created] #${order.orderNumber} | ${order.customer.name} (${order.customer.mobile}) | ${order.items.length} items | ₹${order.totalAmount} | ${order.paymentMethod}`
    );

    try {
      await Enquiry.create({
        type: "CART_ORDER",
        name: order.customer.name || "Anonymous",
        phone: order.customer.mobile,
        note: `Order #${order.orderNumber} (${order.items.length} items, ₹${order.totalAmount}, ${order.paymentMethod})`,
      });
    } catch (enqErr) {
      console.warn("[Order Enquiry Warning]", enqErr.message);
    }

    const emailSent = await sendOrderEmailIfConfigured(order);
    res.status(201).json({
      success: true,
      message: "Order placed successfully.",
      billNo: order.invoiceNo,
      orderNumber: order.orderNumber,
      status: order.status,
      paymentMethod: order.paymentMethod,
      paymentStatus: order.paymentStatus,
      totalAmount: order.totalAmount,
      emailSent,
      order,
    });
  } catch (err) {
    console.error("[Order Creation Error]", err);
    if (err.name === "ValidationError" || err.name === "CastError") {
      return res.status(400).json({ error: err.message });
    }
    res.status(500).json({ error: err.message || "Failed to place order." });
  }
});

router.get("/orders/track/:orderNumber", requireDb, async (req, res) => {
  try {
    const orderNumber = String(req.params.orderNumber || "").trim().toUpperCase();
    const mobile = normalizeMobile(req.query.mobile);
    if (!orderNumber) {
      return res.status(400).json({ error: "Order number is required." });
    }
    if (!/^\d{10}$/.test(mobile)) {
      return res.status(400).json({ error: "Valid 10-digit mobile number is required to view order details." });
    }

    const order = await Order.findOne({ orderNumber });
    if (!order) {
      return res.status(404).json({ error: "Order not found. Please check your Order ID." });
    }
    if (normalizeMobile(order.customer?.mobile) !== mobile) {
      return res.status(403).json({ error: "Mobile number does not match this Order ID." });
    }

    res.json({
      orderNumber: order.orderNumber,
      invoiceNo: order.invoiceNo,
      status: order.status,
      paymentMethod: order.paymentMethod,
      paymentStatus: order.paymentStatus,
      totalAmount: order.totalAmount,
      note: order.note || "",
      createdAt: order.createdAt,
      updatedAt: order.updatedAt,
      customer: {
        name: order.customer.name,
        mobile: order.customer.mobile,
        email: order.customer.email,
        address: order.customer.address,
        city: order.customer.city,
        pincode: order.customer.pincode,
        referred: order.customer.referred,
      },
      items: order.items,
    });
  } catch (err) {
    console.error("[Order Track Error]", err);
    res.status(500).json({ error: err.message });
  }
});

router.post("/enquiries", requireDb, async (req, res) => {
  try {
    const type = String(req.body?.type || "CONTACT").trim().slice(0, 40);
    const name = String(req.body?.name || "Anonymous").trim().slice(0, 120) || "Anonymous";
    const phone = normalizeMobile(req.body?.phone);
    const note = String(req.body?.note || "").trim().slice(0, 1000);
    if (!/^\d{10}$/.test(phone)) {
      return res.status(400).json({ error: "Please enter a valid 10-digit phone number." });
    }
    const created = await Enquiry.create({ type, name, phone, note });
    res.status(201).json({ success: true, enquiry: created });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post("/newsletter", requireDb, async (req, res) => {
  try {
    const email = String(req.body?.email || "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: "Valid email is required." });
    }
    const existing = await Newsletter.findOne({ email });
    if (existing) {
      return res.status(409).json({ error: "Email is already subscribed." });
    }
    const created = await Newsletter.create({
      email,
      source: String(req.body?.source || "Website").trim().slice(0, 60),
    });
    res.status(201).json({ success: true, subscriber: created });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/* ================= ADMIN AUTH ================= */
router.post("/admin/login", checkLoginRateLimit, requireDb, async (req, res) => {
  try {
    await ensureAdminAndOffer();
    const { username, password } = req.body || {};
    const cfg = await AdminConfig.findOne({ key: "admin_auth" });
    if (!cfg || username !== cfg.username || !verifyPassword(password, cfg.passwordHash)) {
      return res.status(401).json({ error: "Invalid username or password." });
    }
    const token = signAdminToken(cfg.username);
    res.json({ success: true, token, username: cfg.username });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post("/admin/firebase-login", checkLoginRateLimit, requireDb, async (req, res) => {
  try {
    const idToken = String(req.body?.idToken || "").trim();
    if (!idToken) {
      return res.status(400).json({ error: "Firebase ID token is required." });
    }
    const decoded = await verifyFirebaseIdToken(idToken);
    if (!decoded) {
      return res.status(401).json({ error: "Invalid or expired Firebase ID token." });
    }
    res.json({
      success: true,
      token: idToken,
      username: decoded.email || decoded.sub,
      authProvider: "firebase",
    });
  } catch (err) {
    res.status(err.statusCode || 401).json({ error: err.message || "Firebase authentication failed." });
  }
});

router.put("/admin/credentials", requireDb, requireAdmin, async (req, res) => {
  try {
    const { username, currentPassword, newPassword } = req.body || {};
    const cfg = await AdminConfig.findOne({ key: "admin_auth" });
    if (!cfg || !verifyPassword(currentPassword, cfg.passwordHash)) {
      return res.status(400).json({ error: "Current password is incorrect." });
    }
    if (!newPassword || String(newPassword).length < 6) {
      return res.status(400).json({ error: "New password must be at least 6 characters." });
    }
    const nextUser = String(username || cfg.username).trim();
    if (!nextUser || nextUser.length < 3) {
      return res.status(400).json({ error: "Username must be at least 3 characters." });
    }
    cfg.username = nextUser;
    cfg.passwordHash = hashPassword(newPassword);
    await cfg.save();
    const token = signAdminToken(cfg.username);
    res.json({ success: true, username: cfg.username, token });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/* ================= ADMIN ORDERS ================= */
router.get("/orders", requireDb, requireAdmin, async (req, res) => {
  try {
    const orders = await Order.find({}).sort({ createdAt: -1 });
    res.json(orders);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post("/orders/manual", requireDb, requireAdmin, async (req, res) => {
  try {
    const { customer = {}, items = [], status = "Confirmed" } = req.body || {};
    if (!customer.name || !customer.mobile || !customer.address || !items.length) {
      return res.status(400).json({ error: "Customer details and items are required." });
    }
    let totalAmount = 0;
    const normalized = items.map((it) => {
      const qty = Math.max(1, Number(it.qty) || 1);
      const price = Number(it.price) || 0;
      const total = qty * price;
      totalAmount += total;
      return {
        productId: it.productId || "",
        code: it.code || "",
        name: it.name,
        packing: it.packing || "",
        qty,
        mrp: Number(it.mrp) || price,
        price,
        total,
        image: it.image || "./assets/crackers/1.webp",
      };
    });

    const ids = generateOrderIds();
    const created = await Order.create({
      orderNumber: ids.orderNumber,
      invoiceNo: ids.invoiceNo,
      customer,
      items: normalized,
      totalAmount,
      paymentMethod: "DIRECT_ORDER",
      paymentStatus: "Pending",
      status,
      note: "Manual admin order",
    });
    res.status(201).json(created);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.patch("/orders/:orderNumber", requireDb, requireAdmin, async (req, res) => {
  try {
    const { status, paymentStatus, note } = req.body || {};
    const ALLOWED_STATUS = ["Pending", "Confirmed", "Processing", "Delivered", "Cancelled"];
    const ALLOWED_PAY_STATUS = ["Pending", "Paid", "Failed"];

    if (status && !ALLOWED_STATUS.includes(status)) {
      return res.status(400).json({ error: `Invalid order status "${status}".` });
    }
    if (paymentStatus && !ALLOWED_PAY_STATUS.includes(paymentStatus)) {
      return res.status(400).json({ error: `Invalid payment status "${paymentStatus}".` });
    }

    const updated = await Order.findOneAndUpdate(
      { orderNumber: req.params.orderNumber },
      {
        ...(status ? { status } : {}),
        ...(paymentStatus ? { paymentStatus } : {}),
        ...(note !== undefined ? { note: String(note) } : {}),
      },
      { new: true, runValidators: true }
    );
    if (!updated) return res.status(404).json({ error: "Order not found." });
    console.log(
      `[Order Updated] #${updated.orderNumber} -> status=${updated.status}, payment=${updated.paymentStatus}`
    );
    res.json(updated);
  } catch (err) {
    console.error("[Order Update Error]", err);
    res.status(400).json({ error: err.message });
  }
});

router.delete("/orders/:orderNumber", requireDb, requireAdmin, async (req, res) => {
  try {
    const deleted = await Order.findOneAndDelete({ orderNumber: req.params.orderNumber });
    if (!deleted) return res.status(404).json({ error: "Order not found." });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete("/orders", requireDb, requireAdmin, async (req, res) => {
  try {
    await Order.deleteMany({});
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/* ================= ADMIN CATEGORIES ================= */
router.get("/categories", requireDb, requireAdmin, async (req, res) => {
  try {
    const list = await Category.find({}).sort({ createdAt: 1 });
    res.json(list);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post("/categories", requireDb, requireAdmin, async (req, res) => {
  try {
    const { name, slug, description = "" } = req.body || {};
    const created = await Category.create({ name, slug, description });
    res.status(201).json(created);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.put("/categories/:id", requireDb, requireAdmin, async (req, res) => {
  try {
    const { name, slug, description = "" } = req.body || {};
    const updated = await Category.findByIdAndUpdate(
      req.params.id,
      { name, slug, description },
      { new: true, runValidators: true }
    );
    if (!updated) return res.status(404).json({ error: "Category not found." });
    res.json(updated);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.delete("/categories/:id", requireDb, requireAdmin, async (req, res) => {
  try {
    const deleted = await Category.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ error: "Category not found." });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/* ================= ADMIN CRACKER TYPES ================= */
router.get("/types", requireDb, requireAdmin, async (req, res) => {
  try {
    const list = await CrackerType.find({}).sort({ createdAt: 1 });
    res.json(list);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post("/types", requireDb, requireAdmin, async (req, res) => {
  try {
    const { categoryId, name, slug, description = "" } = req.body || {};
    const created = await CrackerType.create({ categoryId, name, slug, description });
    res.status(201).json(created);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.put("/types/:id", requireDb, requireAdmin, async (req, res) => {
  try {
    const { categoryId, name, slug, description = "" } = req.body || {};
    const updated = await CrackerType.findByIdAndUpdate(
      req.params.id,
      { categoryId, name, slug, description },
      { new: true, runValidators: true }
    );
    if (!updated) return res.status(404).json({ error: "Cracker type not found." });
    res.json(updated);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.delete("/types/:id", requireDb, requireAdmin, async (req, res) => {
  try {
    const deleted = await CrackerType.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ error: "Cracker type not found." });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/* ================= ADMIN PRODUCTS ================= */
router.get("/products", requireDb, requireAdmin, async (req, res) => {
  try {
    const list = await Product.find({}).sort({ createdAt: -1 });
    res.json(list);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post("/products", requireDb, requireAdmin, async (req, res) => {
  try {
    const { code } = req.body || {};
    const dup = await Product.findOne({
      code: { $regex: new RegExp(`^${String(code || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i") },
    });
    if (dup) {
      return res.status(409).json({ error: `Cracker code "${code}" already exists.` });
    }
    const created = await Product.create(req.body);
    res.status(201).json(created);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.put("/products/:id", requireDb, requireAdmin, async (req, res) => {
  try {
    const { code } = req.body || {};
    if (code) {
      const dup = await Product.findOne({
        _id: { $ne: req.params.id },
        code: { $regex: new RegExp(`^${String(code).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i") },
      });
      if (dup) {
        return res.status(409).json({ error: `Cracker code "${code}" already exists.` });
      }
    }
    const updated = await Product.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true,
    });
    if (!updated) return res.status(404).json({ error: "Product not found." });
    res.json(updated);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.delete("/products/:id", requireDb, requireAdmin, async (req, res) => {
  try {
    const deleted = await Product.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ error: "Product not found." });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete("/products", requireDb, requireAdmin, async (req, res) => {
  try {
    await Product.deleteMany({});
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/* ================= ADMIN ENQUIRIES & NEWSLETTER ================= */
router.get("/enquiries", requireDb, requireAdmin, async (req, res) => {
  try {
    res.json(await Enquiry.find({}).sort({ createdAt: -1 }));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete("/enquiries/:id", requireDb, requireAdmin, async (req, res) => {
  try {
    await Enquiry.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete("/enquiries", requireDb, requireAdmin, async (req, res) => {
  try {
    await Enquiry.deleteMany({});
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get("/newsletter", requireDb, requireAdmin, async (req, res) => {
  try {
    res.json(await Newsletter.find({}).sort({ createdAt: -1 }));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete("/newsletter/:id", requireDb, requireAdmin, async (req, res) => {
  try {
    await Newsletter.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete("/newsletter", requireDb, requireAdmin, async (req, res) => {
  try {
    await Newsletter.deleteMany({});
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/* ================= ADMIN OFFERS ================= */
router.get("/offers", requireDb, requireAdmin, async (req, res) => {
  try {
    const offer = await Offer.findOne({ key: "storewide" });
    res.json(offer || { enabled: false, percent: 80, banner: "" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put("/offers", requireDb, requireAdmin, async (req, res) => {
  try {
    const enabled = Boolean(req.body?.enabled);
    const percent = Math.min(95, Math.max(1, Number(req.body?.percent) || 80));
    const banner = String(req.body?.banner || "").trim();

    const offer = await Offer.findOneAndUpdate(
      { key: "storewide" },
      { enabled, percent, banner },
      { upsert: true, new: true }
    );

    if (enabled) {
      const products = await Product.find({}, { _id: 1, mrp: 1 });
      const ops = products
        .filter((p) => Number(p.mrp) > 0)
        .map((p) => ({
          updateOne: {
            filter: { _id: p._id },
            update: {
              $set: {
                price: Math.max(1, Math.round((Number(p.mrp) * (100 - percent)) / 100)),
              },
            },
          },
        }));
      if (ops.length) await Product.bulkWrite(ops);
    }

    const updatedProducts = await Product.find({}).sort({ createdAt: 1 });
    res.json({ offer, products: updatedProducts });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/* ================= ADMIN NEWS TICKER ================= */
router.get("/news", requireDb, requireAdmin, async (req, res) => {
  try {
    const list = await NewsItem.find({}).sort({ sortOrder: 1, createdAt: -1 });
    res.json(list);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post("/news", requireDb, requireAdmin, async (req, res) => {
  try {
    const text = String(req.body?.text || "").trim();
    if (!text) {
      return res.status(400).json({ error: "Running news text is required." });
    }
    const created = await NewsItem.create({
      title: String(req.body?.title || "").trim(),
      badge: String(req.body?.badge || "NEWS").trim() || "NEWS",
      text,
      link: sanitizeNewsLink(req.body?.link),
      active: req.body?.active !== false,
      sortOrder: Number(req.body?.sortOrder) || 0,
    });
    res.status(201).json(created);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.put("/news/:id", requireDb, requireAdmin, async (req, res) => {
  try {
    const text = String(req.body?.text || "").trim();
    if (!text) {
      return res.status(400).json({ error: "Running news text is required." });
    }
    const updated = await NewsItem.findByIdAndUpdate(
      req.params.id,
      {
        title: String(req.body?.title || "").trim(),
        badge: String(req.body?.badge || "NEWS").trim() || "NEWS",
        text,
        link: sanitizeNewsLink(req.body?.link),
        active: req.body?.active !== false,
        sortOrder: Number(req.body?.sortOrder) || 0,
      },
      { new: true, runValidators: true }
    );
    if (!updated) return res.status(404).json({ error: "News card not found." });
    res.json(updated);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.delete("/news/:id", requireDb, requireAdmin, async (req, res) => {
  try {
    const deleted = await NewsItem.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ error: "News card not found." });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete("/news", requireDb, requireAdmin, async (req, res) => {
  try {
    await NewsItem.deleteMany({});
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/* ================= ADMIN RESET & BACKUP ================= */
router.post("/admin/reset-seed", requireDb, requireAdmin, async (req, res) => {
  try {
    const stats = await resetCatalogToSeed();
    res.json({ success: true, stats });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get("/admin/backup", requireDb, requireAdmin, async (req, res) => {
  try {
    const [orders, categories, types, products, enquiries, newsletter, offer, news] =
      await Promise.all([
        Order.find({}).sort({ createdAt: -1 }),
        Category.find({}).sort({ createdAt: 1 }),
        CrackerType.find({}).sort({ createdAt: 1 }),
        Product.find({}).sort({ createdAt: 1 }),
        Enquiry.find({}).sort({ createdAt: -1 }),
        Newsletter.find({}).sort({ createdAt: -1 }),
        Offer.findOne({ key: "storewide" }),
        NewsItem.find({}).sort({ sortOrder: 1, createdAt: -1 }),
      ]);
    res.json({
      exportedAt: new Date().toISOString(),
      orders,
      categories,
      types,
      products,
      enquiries,
      newsletter,
      offer,
      news,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
