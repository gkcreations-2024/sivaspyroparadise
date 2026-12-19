const mongoose = require("mongoose");

const offerSchema = new mongoose.Schema(
  {
    key: { type: String, default: "storewide", unique: true },
    enabled: { type: Boolean, default: false },
    percent: { type: Number, default: 80, min: 1, max: 95 },
    banner: {
      type: String,
      default:
        "💥 Diwali Mega Bumper Sale: Flat 80% OFF on all crackers! Direct Sivakasi Factory Rates",
    },
  },
  { timestamps: true }
);

offerSchema.set("toJSON", {
  transform: (_, ret) => {
    ret.id = ret._id.toString();
    delete ret._id;
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.model("Offer", offerSchema);
