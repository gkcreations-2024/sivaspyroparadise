const mongoose = require("mongoose");

const productSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, trim: true },
    categoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Category",
      required: true,
    },
    typeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "CrackerType",
      required: true,
    },
    per: { type: String, default: "", trim: true },
    mrp: { type: Number, required: true, min: 1 },
    price: { type: Number, required: true, min: 1 },
    tag: { type: String, default: "", trim: true },
    description: { type: String, default: "", trim: true },
    visible: { type: Boolean, default: true },
    image: { type: String, default: "./assets/crackers/1.webp" },
  },
  { timestamps: true }
);

productSchema.set("toJSON", {
  transform: (_, ret) => {
    ret.id = ret._id.toString();
    ret.categoryId = ret.categoryId ? ret.categoryId.toString() : "";
    ret.typeId = ret.typeId ? ret.typeId.toString() : "";
    delete ret._id;
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.model("Product", productSchema);
