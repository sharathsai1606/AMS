const mongoose = require("mongoose");

const Counter = mongoose.model("Counter", new mongoose.Schema({ _id: String, value: Number }));

/** Human-friendly sequential ids such as MR-000042. */
Counter.next = async (prefix) => {
  const doc = await Counter.findOneAndUpdate(
    { _id: prefix },
    { $inc: { value: 1 } },
    { upsert: true, returnDocument: "after" }
  );
  return `${prefix}-${String(doc.value).padStart(6, "0")}`;
};

module.exports = Counter;
