const mongoose = require("mongoose");

const adminConfigSchema = new mongoose.Schema(
  {
    key: { type: String, default: "admin_auth", unique: true },
    username: { type: String, required: true, trim: true },
    passwordHash: { type: String, required: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model("AdminConfig", adminConfigSchema);
