const mongoose = require("mongoose");

const orderItemSchema = new mongoose.Schema(
  {
    productId: { type: String, default: "" },
    code: { type: String, default: "" },
    name: { type: String, required: true },
    packing: { type: String, default: "" },
    qty: { type: Number, required: true, min: 1 },
    mrp: { type: Number, default: 0 },
    price: { type: Number, required: true, min: 0 },
    total: { type: Number, required: true, min: 0 },
    image: { type: String, default: "./assets/crackers/1.webp" },
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema(
  {
    orderNumber: { type: String, required: true, unique: true },
    invoiceNo: { type: String, required: true, unique: true },
    customer: {
      name: { type: String, required: true, trim: true },
      mobile: { type: String, required: true, trim: true },
      email: { type: String, default: "", trim: true },
      address: { type: String, required: true, trim: true },
      city: { type: String, default: "", trim: true },
      pincode: { type: String, default: "", trim: true },
      referred: { type: String, default: "Direct", trim: true },
    },
    items: { type: [orderItemSchema], required: true },
    totalAmount: { type: Number, required: true, min: 0 },
    paymentMethod: { type: String, trim: true, default: "DIRECT_ORDER" },
    paymentStatus: {
      type: String,
      enum: ["Pending", "Paid", "Failed"],
      default: "Pending",
    },
    status: {
      type: String,
      enum: ["Pending", "Confirmed", "Processing", "Delivered", "Cancelled"],
      default: "Pending",
    },
    termsAccepted: { type: Boolean, required: true, default: false },
    termsAcceptedAt: { type: Date, default: null },
    note: { type: String, default: "" },
  },
  { timestamps: true }
);

orderSchema.set("toJSON", {
  transform: (_, ret) => {
    ret.id = ret.orderNumber;
    ret.dbId = ret._id.toString();
    delete ret._id;
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.model("Order", orderSchema);
