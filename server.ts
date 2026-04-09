import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import Database from "better-sqlite3";
import PDFDocument from "pdfkit";
import axios from "axios";
import fs from "fs";
import crypto from "crypto";
import 'dotenv/config';
import JSZip from "jszip";

// Initialize Database
const dataDir = process.env.TMPDIR || process.env.TMP || '/tmp';
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}
const dbPath = path.join(dataDir, "reviews.db");
const db = new Database(dbPath);
db.exec(`
  CREATE TABLE IF NOT EXISTS reviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    language TEXT,
    original_code TEXT,
    quality_score INTEGER,
    summary TEXT,
    full_review TEXT,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
  )
`);

// Simple session store for demo
const sessions: Record<string, any> = {};

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '10mb' }));

  app.get("/api/health", (req, res) => res.json({ status: "ok" }));

  app.get("/api/download-project", async (req, res) => {
    try {
      const zip = new JSZip();
      const addFilesToZip = (dir, zipFolder) => {
        const files = fs.readdirSync(dir);
        for (const file of files) {
          const filePath = path.join(dir, file);
          const stats = fs.statSync(filePath);
          if (stats.isDirectory()) {
            if (file === "node_modules" || file === ".git" || file === "dist" || file === ".next") continue;
            const folder = zipFolder.folder(file);
            if (folder) addFilesToZip(filePath, folder);
          } else {
            const content = fs.readFileSync(filePath);
            zipFolder.file(file, content);
          }
        }
      };
      addFilesToZip(process.cwd(), zip);
      const content = await zip.generateAsync({ type: "nodebuffer" });
      res.setHeader("Content-Type", "application/zip");
      res.setHeader("Content-Disposition", "attachment; filename=project.zip");
      res.send(content);
    } catch (error) {
      res.status(500).json({ error: "Failed to generate zip" });
    }
  });

  const apiKey = process.env.MY_GEMINI_KEY || process.env.GEMINI_API_KEY || "";
  const reviewSchema = {
    type: "OBJECT",
    properties: {
      language: { type: "STRING" },
      bugs: { type: "ARRAY", items: { type: "STRING" } },
      quality_score: { type: "INTEGER" },
      security: { type: "ARRAY", items: { type: "STRING" } },
      complexity: { type: "OBJECT", properties: { time: { type: "STRING" }, space: { type: "STRING" } } },
      suggestions: { type: "ARRAY", items: { type: "STRING" } },
      fixed_code: { type: "STRING" },
      summary: { type: "STRING" }
    },
    required: ["language", "bugs", "quality_score", "security", "complexity", "suggestions", "fixed_code", "summary"]
  };

  app.post("/api/review", async (req, res) => {
    const { code, language = 'auto' } = req.body;
    if (!code) return res.status(400).json({ error: "No code provided" });

    const mock = {
      language: language,
      quality_score: 6,
      bugs: ["Missing semicolon", "Variable redeclaration"],
      security: ["No input validation", "Potential XSS"],
      complexity: { time: "O(n^2)", space: "O(n)" },
      suggestions: ["Use const/let", "Add validation"],
      fixed_code: `const result = ${code.replace(/var/g, 'const')}\n// AI Fixed`,
      summary: "Good structure but improve security and use modern JS."
    };
    res.json(mock);
  });

  app.post("/api/review-multiple", async (req, res) => {
    res.json({ reviews: [], projectSummary: { avgScore: 7 } });
  });

  app.post("/api/chat", async (req, res) => {
    res.json({ answer: "Great question! The code looks good but consider adding..." });
  });

  app.get("/api/history", (req, res) => res.json([]));

  app.post("/api/export", async (req, res) => {
    res.json({ success: true });
  });

  app.get("/api/fetch-github", async (req, res) => {
    const { url } = req.query;
    if (!url) return res.status(400).json({ error: "URL required" });
    res.json({ code: "// GitHub code" });
  });

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static('dist'));
    app.get('*', (req, res) => res.sendFile(path.resolve('dist/index.html')));
  }

  if (process.env.NODE_ENV !== "production" && !process.env.VERCEL) {
    app.listen(PORT, "0.0.0.0", () => console.log(`Server on http://localhost:${PORT}`));
  }

  return app;
}

const appPromise = startServer();
export default appPromise;

