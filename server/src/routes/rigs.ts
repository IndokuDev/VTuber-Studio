import { Router } from "express";
import {
  readFileSync,
  writeFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  unlinkSync,
} from "fs";
import { join } from "path";
import { v4 as uuid } from "uuid";
import type { RigConfig } from "@vtuber/shared-types";
import multer from "multer";

const router = Router();
const DATA_DIR = join(__dirname, "../../data/rigs");
const TEXTURE_DIR = join(__dirname, "../../data/textures");

if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true });
if (!existsSync(TEXTURE_DIR)) mkdirSync(TEXTURE_DIR, { recursive: true });

// Multer for texture upload — max 50MB
const upload = multer({
  dest: TEXTURE_DIR,
  limits: { fileSize: 50 * 1024 * 1024 },
});

// GET all rigs
router.get("/", (_, res) => {
  const files = readdirSync(DATA_DIR).filter((f) => f.endsWith(".json"));
  const rigs = files.map((f) =>
    JSON.parse(readFileSync(join(DATA_DIR, f), "utf-8")),
  );
  res.json(rigs);
});

// GET one rig
router.get("/:id", (req, res) => {
  const filePath = join(DATA_DIR, `${req.params.id}.json`);
  if (!existsSync(filePath))
    return res.status(404).json({ error: "Not found" });
  res.json(JSON.parse(readFileSync(filePath, "utf-8")));
});

// POST new rig
router.post("/", (req, res) => {
  const rig: RigConfig = {
    ...req.body,
    id: uuid(),
    textureAtlasUrl: "",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  writeFileSync(join(DATA_DIR, `${rig.id}.json`), JSON.stringify(rig, null, 2));
  res.status(201).json(rig);
});

// PUT update rig — strip base64 from textureAtlasUrl before saving
router.put("/:id", (req, res) => {
  const filePath = join(DATA_DIR, `${req.params.id}.json`);
  if (!existsSync(filePath))
    return res.status(404).json({ error: "Not found" });
  const existing = JSON.parse(readFileSync(filePath, "utf-8"));

  // If textureAtlasUrl is base64, reject — should use upload endpoint instead
  const atlasUrl = req.body.textureAtlasUrl ?? existing.textureAtlasUrl;
  const isBase64 = typeof atlasUrl === "string" && atlasUrl.startsWith("data:");

  const updated: RigConfig = {
    ...existing,
    ...req.body,
    // Keep server path, don't overwrite with base64
    textureAtlasUrl: isBase64 ? existing.textureAtlasUrl : atlasUrl,
    id: req.params.id,
    updatedAt: new Date().toISOString(),
  };
  writeFileSync(filePath, JSON.stringify(updated, null, 2));
  res.json(updated);
});

// DELETE rig
router.delete("/:id", (req, res) => {
  const filePath = join(DATA_DIR, `${req.params.id}.json`);
  if (!existsSync(filePath))
    return res.status(404).json({ error: "Not found" });
  unlinkSync(filePath);
  res.json({ success: true });
});

// POST upload texture atlas
router.post("/:id/texture", upload.single("texture"), (req, res) => {
  if (!req.file) return res.status(400).json({ error: "No file" });

  const rigPath = join(DATA_DIR, `${req.params.id}.json`);
  if (!existsSync(rigPath))
    return res.status(404).json({ error: "Rig not found" });

  // Rename to proper extension
  const ext = req.file.originalname.split(".").pop() ?? "png";
  const filename = `${req.params.id}.${ext}`;
  const destPath = join(TEXTURE_DIR, filename);

  // Remove old texture if exists
  if (existsSync(destPath)) unlinkSync(destPath);
  const fs = require("fs");
  fs.renameSync(req.file.path, destPath);

  const textureUrl = `/textures/${filename}`;

  // Update rig JSON
  const rig = JSON.parse(readFileSync(rigPath, "utf-8"));
  rig.textureAtlasUrl = textureUrl;
  rig.updatedAt = new Date().toISOString();
  writeFileSync(rigPath, JSON.stringify(rig, null, 2));

  res.json({ textureUrl, rig });
});

// Serve texture files
router.get("/texture/:filename", (req, res) => {
  const filePath = join(TEXTURE_DIR, req.params.filename);
  if (!existsSync(filePath))
    return res.status(404).json({ error: "Not found" });
  res.sendFile(filePath);
});

export { router as rigRouter };
