// server.js  (ESM because package.json has "type": "module")
import express from "express";
import cors from "cors";
import fetch from "node-fetch";
import dotenv from "dotenv";

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

// ------------------------------
// HEALTH CHECK
// ------------------------------
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", msg: "Server running" });
});

// ------------------------------
// DICTIONARY API (Free Online)
// Source: dictionaryapi.dev
// ------------------------------
app.post("/api/define", async (req, res) => {
  try {
    const { word } = req.body;
    if (!word) return res.json({ meanings: [] });

    const url = `https://api.dictionaryapi.dev/api/v2/entries/en/${word}`;
    const resp = await fetch(url);
    if (!resp.ok) return res.json({ meanings: [] });

    const data = await resp.json();
    const entry = data[0];

    const meanings = [];

    if (entry && entry.meanings) {
      entry.meanings.forEach((m) => {
        m.definitions.forEach((d) => {
          meanings.push({
            partOfSpeech: m.partOfSpeech || "",
            definition: d.definition || "",
            synonyms: d.synonyms || [],
          });
        });
      });
    }

    res.json({ meanings });
  } catch (err) {
    console.error("Error /api/define:", err);
    res.json({ meanings: [] });
  }
});

// ------------------------------
// ONLINE HINDI TRANSLATION (Fallback)
// Source: MyMemory API (free)
// ------------------------------
app.post("/api/translate", async (req, res) => {
  try {
    const { text, target } = req.body;

    if (!text) return res.json({ translatedText: "" });

    const url =
      "https://api.mymemory.translated.net/get?q=" +
      encodeURIComponent(text) +
      "&langpair=en|" +
      target;

    const resp = await fetch(url);
    const data = await resp.json();

    const translated =
      data?.responseData?.translatedText || "—";

    res.json({ translatedText: translated });
  } catch (err) {
    console.error("Error /api/translate:", err);
    res.json({ translatedText: "—" });
  }
});

// --------------------------------------------------
// OFFLINE DICTIONARY LOOKUP (Python Flask API)
// Meaning + Synonyms + POS + Hindi (if available)
// --------------------------------------------------
app.post("/api/offline-dictionary", async (req, res) => {
  try {
    const { words } = req.body;

    if (!words || words.length === 0) {
      return res.json({});
    }

    const resp = await fetch("http://127.0.0.1:5001/api/synonyms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ words }),
    });

    const data = await resp.json();
    res.json(data);

  } catch (err) {
    console.error("Error /api/offline-dictionary:", err);
    res.json({});
  }
});

// ------------------------------
// STATIC (optional)
// ------------------------------
app.use("/static", express.static("public"));

// ------------------------------
// START SERVER
// ------------------------------
const PORT = 4000;
app.listen(PORT, () => {
  console.log(`API proxy running on http://localhost:${PORT}`);
  console.log(`Static files: http://localhost:${PORT}/static/`);
});
