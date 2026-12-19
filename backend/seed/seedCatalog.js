const fs = require("fs");
const path = require("path");
const vm = require("vm");

const Category = require("../models/Category");
const CrackerType = require("../models/CrackerType");
const Product = require("../models/Product");
const Offer = require("../models/Offer");
const AdminConfig = require("../models/AdminConfig");
const { hashPassword } = require("../utils/auth");

function loadFrontendSeedData() {
  const seedFile = path.resolve(
    __dirname,
    "../../frontend/sivapyroparadise/assets/js/admin-catalog-seed.js"
  );
  const code = fs.readFileSync(seedFile, "utf8");
  const sandbox = { window: {} };
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox);
  return {
    categories: sandbox.window.SPP_SEED_CATEGORIES || [],
    types: sandbox.window.SPP_SEED_TYPES || [],
    products: sandbox.window.SPP_SEED_PRODUCTS || [],
  };
}

async function ensureAdminAndOffer() {
  const existingAdmin = await AdminConfig.findOne({ key: "admin_auth" });
  if (!existingAdmin) {
    await AdminConfig.create({
      key: "admin_auth",
      username: process.env.ADMIN_USER || "admin",
      passwordHash: hashPassword(process.env.ADMIN_PASS || "sivapyro2026"),
    });
  }

  const existingOffer = await Offer.findOne({ key: "storewide" });
  if (!existingOffer) {
    await Offer.create({
      key: "storewide",
      enabled: false,
      percent: 80,
      banner:
        "💥 Diwali Mega Bumper Sale: Flat 80% OFF on all crackers! Direct Sivakasi Factory Rates",
    });
  }
}

async function seedCatalogIfEmpty() {
  await ensureAdminAndOffer();

  const [catCount, prodCount] = await Promise.all([
    Category.countDocuments(),
    Product.countDocuments(),
  ]);
  if (catCount > 0 || prodCount > 0) {
    return { seeded: false, categories: catCount, products: prodCount };
  }

  return insertSeedCatalog();
}

async function insertSeedCatalog() {
  const { categories, types, products } = loadFrontendSeedData();

  const catIdMap = new Map();
  for (const c of categories) {
    const created = await Category.create({
      seedKey: c.id,
      name: c.name,
      slug: c.slug,
      description: c.description || "",
    });
    catIdMap.set(c.id, created._id);
  }

  const typeIdMap = new Map();
  for (const t of types) {
    const mappedCatId = catIdMap.get(t.categoryId);
    if (!mappedCatId) continue;
    const created = await CrackerType.create({
      seedKey: t.id,
      categoryId: mappedCatId,
      name: t.name,
      slug: t.slug,
      description: t.description || "",
    });
    typeIdMap.set(t.id, created._id);
  }

  const prodDocs = products
    .map((p) => {
      const categoryId = catIdMap.get(p.categoryId);
      const typeId = typeIdMap.get(p.typeId);
      if (!categoryId || !typeId) return null;
      return {
        code: p.code,
        name: p.name,
        categoryId,
        typeId,
        per: p.per || "",
        mrp: Number(p.mrp) || 1,
        price: Number(p.price) || 1,
        tag: p.tag || "",
        description: p.description || "",
        visible: p.visible !== false,
        image: p.image || "./assets/crackers/1.webp",
      };
    })
    .filter(Boolean);

  if (prodDocs.length) {
    await Product.insertMany(prodDocs, { ordered: false });
  }

  return {
    seeded: true,
    categories: catIdMap.size,
    types: typeIdMap.size,
    products: prodDocs.length,
  };
}

async function resetCatalogToSeed() {
  await Promise.all([
    Category.deleteMany({}),
    CrackerType.deleteMany({}),
    Product.deleteMany({}),
    Offer.deleteMany({}),
  ]);
  await ensureAdminAndOffer();
  return insertSeedCatalog();
}

module.exports = {
  loadFrontendSeedData,
  ensureAdminAndOffer,
  seedCatalogIfEmpty,
  resetCatalogToSeed,
};
