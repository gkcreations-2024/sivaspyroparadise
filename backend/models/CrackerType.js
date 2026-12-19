const mongoose = require("mongoose");

const crackerTypeSchema = new mongoose.Schema(
  {
    seedKey: { type: String, index: true },
    categoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Category",
      required: true,
    },
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, trim: true, lowercase: true },
    description: { type: String, default: "", trim: true },
  },
  { timestamps: true }
);

crackerTypeSchema.set("toJSON", {
  transform: (_, ret) => {
    ret.id = ret._id.toString();
    ret.categoryId = ret.categoryId ? ret.categoryId.toString() : "";
    delete ret._id;
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.model("CrackerType", crackerTypeSchema);
