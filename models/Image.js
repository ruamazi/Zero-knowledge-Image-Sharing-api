const mongoose = require("mongoose");

const imageSchema = new mongoose.Schema({
 codeHash: { type: String, required: true, unique: true }, // sha256 hex of user's code
 url: { type: String, required: true }, // Cloudinary secure URL to encrypted blob
 iv: { type: String, required: true }, // hex-encoded iv used for AES-GCM
 mimeType: { type: String, required: true },
 createdAt: { type: Date, default: Date.now },
});

module.exports = mongoose.model("Image", imageSchema);
