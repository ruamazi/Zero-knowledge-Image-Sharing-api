require("dotenv").config();
const express = require("express");
const multer = require("multer");
const cors = require("cors");
const mongoose = require("mongoose");
const cloudinary = require("cloudinary").v2;
const streamifier = require("streamifier");
const Image = require("./models/Image");

const app = express();
const upload = multer();
app.use(express.json());
app.use(
 cors({
  origin: "http://localhost:5173", // your frontend URL
  methods: ["GET", "POST", "PUT", "DELETE"],
  credentials: false, // true if using cookies or auth headers
 })
);

cloudinary.config({
 cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
 api_key: process.env.CLOUDINARY_API_KEY,
 api_secret: process.env.CLOUDINARY_API_SECRET,
});
// Connect to MongoDB
async function connectDB() {
 try {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log("Connected to MongoDB");
 } catch (error) {
  console.error("MongoDB connection error:", error);
 }
}

// Upload encrypted blob (client provides: file, codeHash, iv, mimeType)
app.post("/api/upload", upload.single("file"), async (req, res) => {
 try {
  const { codeHash, iv, mimeType } = req.body;
  if (!codeHash || !iv || !mimeType || !req.file) {
   return res.status(400).json({ error: "Missing fields" });
  }

  // Upload encrypted binary to Cloudinary as raw resource
  const uploadStream = cloudinary.uploader.upload_stream(
   { resource_type: "raw" },
   async (error, result) => {
    if (error) return res.status(500).json({ error: error.message });

    // Save metadata to MongoDB
    try {
     await Image.create({ codeHash, url: result.secure_url, iv, mimeType });
     return res.json({ message: "Stored", codeHash });
    } catch (dbErr) {
     return res.status(500).json({ error: dbErr.message });
    }
   }
  );

  streamifier.createReadStream(req.file.buffer).pipe(uploadStream);
 } catch (err) {
  res.status(500).json({ error: err.message });
 }
});

// Lookup by codeHash (returns url, iv, mimeType) - does NOT accept plaintext code
app.get("/api/lookup/:codeHash", async (req, res) => {
 try {
  const doc = await Image.findOne({ codeHash: req.params.codeHash });
  if (!doc) return res.status(404).json({ error: "Not found" });
  res.json({ url: doc.url, iv: doc.iv, mimeType: doc.mimeType });
 } catch (err) {
  res.status(500).json({ error: err.message });
 }
});

// Generate a short-lived Cloudinary signed URL for private access
app.get("/api/signed/:codeHash", async (req, res) => {
 try {
  const doc = await Image.findOne({ codeHash: req.params.codeHash });
  if (!doc) return res.status(404).json({ error: "Not found" });

  if (!doc.publicId)
   return res.status(500).json({ error: "No publicId saved for this image" });

  // Generate a URL valid for 60 seconds
  const expiresAt = Math.floor(Date.now() / 1000) + 60;
  const signedUrl = cloudinary.utils.private_download_url(doc.publicId, {
   resource_type: "raw",
   expires_at: expiresAt,
  });

  return res.json({ signedUrl, expiresAt });
 } catch (err) {
  return res.status(500).json({ error: err.message });
 }
});

app.get("/", (req, res) => {
 res.json({ message: "Welcome to the server" });
});

// Start the server
const PORT = process.env.PORT || 4000;
app.listen(PORT, () => {
 connectDB();
 console.log(`Server listening on ${PORT}`);
});
