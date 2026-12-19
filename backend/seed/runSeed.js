const dns = require("dns");
const path = require("path");
const mongoose = require("mongoose");
require("dotenv").config({ path: path.resolve(__dirname, "../.env") });

const { seedCatalogIfEmpty } = require("./seedCatalog");

async function main() {
  const uri = String(process.env.MONGODB_URI || "").trim();
  if (!uri) {
    console.error("MONGODB_URI is empty in backend/.env");
    process.exit(1);
  }
  if (uri.startsWith("mongodb+srv://")) {
    dns.setServers(["8.8.8.8", "1.1.1.1"]);
  }
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
  const res = await seedCatalogIfEmpty();
  console.log("Seed result:", res);
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
