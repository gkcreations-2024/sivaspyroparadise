const mongoose = require("mongoose");

const enquirySchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ["CART_ORDER", "BULK_ENQUIRY", "CONTACT"],
      default: "CART_ORDER",
    },
    name: { type: String, default: "Anonymous", trim: true },
    phone: { type: String, required: true, trim: true },
    note: { type: String, default: "", trim: true },
  },
  { timestamps: true }
);

enquirySchema.set("toJSON", {
  transform: (_, ret) => {
    ret.id = ret._id.toString();
    delete ret._id;
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.model("Enquiry", enquirySchema);
