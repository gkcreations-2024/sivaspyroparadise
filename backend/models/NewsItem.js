const mongoose = require("mongoose");

const newsItemSchema = new mongoose.Schema(
  {
    title: { type: String, trim: true, default: "" },
    badge: { type: String, trim: true, default: "NEWS" },
    text: { type: String, required: true, trim: true },
    link: { type: String, trim: true, default: "" },
    active: { type: Boolean, default: true },
    sortOrder: { type: Number, default: 0 },
  },
  { timestamps: true }
);

newsItemSchema.set("toJSON", {
  transform: (_, ret) => {
    ret.id = ret._id.toString();
    delete ret._id;
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.model("NewsItem", newsItemSchema);
