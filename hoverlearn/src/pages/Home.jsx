// src/pages/Home.jsx
// Uploaded reference file: sandbox:/mnt/data/dict.docx :contentReference[oaicite:0]{index=0}

import React, { useEffect, useRef, useState } from "react";
import VideoPlayer from "../components/VideoPlayer";
import SubtitleUpload from "../components/SubtitleUpload";

/* ----------------------------
   SRT parser (unchanged)
   ---------------------------- */
function parseSRT(srtText) {
  const normalized = srtText.replace(/\r/g, "").replace(/^\uFEFF/, "").trim();
  if (!normalized) return [];
  const blocks = normalized.split("\n\n");
  const cues = blocks
    .map((block) => {
      const lines = block.split("\n").filter(Boolean);
      if (lines.length < 2) return null;
      let timeLineIndex = 0;
      if (/^\d+$/.test(lines[0].trim())) timeLineIndex = 1;
      const timeLine = lines[timeLineIndex].trim();
      const textLines = lines.slice(timeLineIndex + 1);
      const text = textLines.join(" ").trim();
      const [start, end] = timeLine.split("-->");
      if (!end) return null;
      const toSeconds = (t) => {
        const cleaned = t.trim().replace(",", ".");
        const p = cleaned.split(":").map(Number);
        if (p.length === 3) return p[0] * 3600 + p[1] * 60 + p[2];
        if (p.length === 2) return p[0] * 60 + p[1];
        return parseFloat(cleaned) || 0;
      };
      return { start: toSeconds(start), end: toSeconds(end), text };
    })
    .filter(Boolean);
  return cues;
}

/* ----------------------------
   Local fallback dictionary
   ---------------------------- */
const LOCAL_DICT = {
  hello: { meaning: "A greeting.", synonyms: ["hi"], hindi: "नमस्ते" },
  learning: { meaning: "The process of gaining knowledge.", synonyms: ["studying"], hindi: "सीखना" },
  tomorrow: { meaning: "The day after today.", synonyms: ["next day"], hindi: "कल" },
};

/* ----------------------------
   localStorage helper
   ---------------------------- */
function loadSavedWords() {
  try {
    return JSON.parse(localStorage.getItem("hoverLearnWords") || "[]");
  } catch {
    return [];
  }
}

/* ----------------------------
   Small spinner
   ---------------------------- */
function Spinner({ size = 14, color = "#E50914" }) {
  const s = {
    width: size,
    height: size,
    borderRadius: "50%",
    border: `${Math.max(2, Math.round(size / 8))}px solid rgba(255,255,255,0.12)`,
    borderTop: `${Math.max(2, Math.round(size / 8))}px solid ${color}`,
    animation: "spin 0.9s linear infinite",
  };
  return <div style={s} />;
}

/* ----------------------------
   Home component
   ---------------------------- */
export default function Home() {
  // data
  const [videoSrc, setVideoSrc] = useState(null);
  const [subtitleText, setSubtitleText] = useState("");
  const [cues, setCues] = useState([]);
  const [currentText, setCurrentText] = useState("");
  const [savedWords, setSavedWords] = useState(() => loadSavedWords());

  // UI
  const [modalOpen, setModalOpen] = useState(false);
  const [tooltip, setTooltip] = useState({
    visible: false,
    x: 0,
    y: 0,
    word: "",
    meaning: "",
    synonyms: [],
    hindi: "",
    loading: false,
  });
  const [justSaved, setJustSaved] = useState(false);

  // overlay icon coords
  const [iconCoords, setIconCoords] = useState({ left: null, top: null });

  // refs
  const lookupCache = useRef({});
  const hoverTimeout = useRef(null);
  const fetchTimer = useRef(null);
  const videoWrapperRef = useRef(null);
  const tooltipRef = useRef(null);
  const resizeObserverRef = useRef(null);

  /* ----------------------------
     Page-level styles tweak once
     ---------------------------- */
  useEffect(() => {
    document.documentElement.style.background = "#000";
    document.body.style.background = "#000";
    document.body.style.margin = "0";
    document.body.style.padding = "0";
    document.body.style.overflowX = "hidden";
  }, []);

  /* ----------------------------
     Video upload handlers
     ---------------------------- */
  function handleVideoUpload(file) {
    if (!file) return;
    setVideoSrc(URL.createObjectURL(file));
    // ensure styles + icon update after DOM updates
    setTimeout(() => {
      ensureVideoStyle();
      updateIconPosition();
    }, 300);
  }

  async function handleSubtitleUpload(file) {
    if (!file) return;
    const raw = await file.text();
    const parsed = parseSRT(raw);
    setCues(parsed);
    setSubtitleText(`Subtitle loaded: ${parsed.length} cues`);
  }

  function handleTimeUpdate(e) {
    const time = e.target.currentTime;
    const active = cues.find((c) => time >= c.start && time <= c.end);
    setCurrentText(active ? active.text : "");
  }

  /* ----------------------------
     Make sure the <video id="main-video"> element is responsive and centered.
     We prefer modifying the element style directly so we don't require changes
     in your VideoPlayer component. This is safe and idempotent.
     ---------------------------- */
  function ensureVideoStyle() {
    const vid = document.getElementById("main-video");
    if (!vid) return;
    // responsive, centered, keeps aspect ratio and constrained by viewport
    vid.style.display = "block";
    vid.style.width = "100%";
    vid.style.maxWidth = "980px";
    vid.style.height = "auto";
    vid.style.margin = "0 auto";
    vid.style.objectFit = "contain";
    // also ensure its container does not allow overflow pushing page wide
    const wrapper = vid.closest("#video-inner-wrapper");
    if (wrapper) {
      wrapper.style.maxWidth = "980px";
      wrapper.style.margin = "0 auto";
      wrapper.style.overflow = "visible";
    }
  }

  /* ----------------------------
     Save a word
     ---------------------------- */
  function handleSaveWord() {
    if (tooltip.loading) return;
    const video = document.getElementById("main-video");
    const savedWord = {
      word: tooltip.word || "—",
      meaning: tooltip.meaning || "—",
      synonyms: tooltip.synonyms || [],
      hindi: tooltip.hindi || "—",
      timestamp: Math.round((video?.currentTime || 0) * 100) / 100,
    };
    const existing = loadSavedWords();
    existing.push(savedWord);
    localStorage.setItem("hoverLearnWords", JSON.stringify(existing));
    setSavedWords(existing);
    setJustSaved(true);
    setTimeout(() => setJustSaved(false), 1100);
  }

  /* ----------------------------
     Debounced API fetch for definitions & translate
     (REPLACED: uses offline DB proxy first, then falls back to online translate)
     ---------------------------- */
  function debouncedFetchDefinition(word, token, x, y) {
    if (fetchTimer.current) {
      clearTimeout(fetchTimer.current);
      fetchTimer.current = null;
    }

    setTooltip((t) => ({ ...t, visible: true, x, y, word: token, meaning: "", synonyms: [], hindi: "", loading: true }));

    fetchTimer.current = setTimeout(async () => {
      try {
        if (lookupCache.current[word]) {
          const cached = lookupCache.current[word];
          setTooltip((t) => ({ ...t, visible: true, x, y, word: token, ...cached, loading: false }));
          fetchTimer.current = null;
          return;
        }

        // ---------- NEW: call offline dictionary via your Node proxy ----------
        let meaningText = "—";
        let synonyms = [];
        let hindi = "—";

        try {
          const offlineResp = await fetch("http://localhost:4000/api/offline-dictionary", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ words: [word] }),
          });

          if (offlineResp.ok) {
            const dbJson = await offlineResp.json();
            const entry = dbJson[word];
            if (entry) {
              // entry fields: pos, meaning, synonyms, hindi (hindi may be empty)
              meaningText = entry.meaning || "—";
              synonyms = entry.synonyms || [];
              hindi = entry.hindi || "—";
            }
          }
        } catch (e) {
          // offline DB call failed — leave meaningText as "—" and fallback to LOCAL_DICT later
          console.warn("offline-dictionary error", e);
        }

        // If hindi missing, use your online translate fallback for the short phrase
        if (!hindi || hindi.trim() === "" || hindi === "—") {
          try {
            const trResp = await fetch("http://localhost:4000/api/translate", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ text: (meaningText.split("—")[0] || meaningText).trim(), target: "hi" }),
            });
            if (trResp.ok) {
              const trJson = await trResp.json();
              if (trJson && trJson.translatedText) {
                hindi = trJson.translatedText;
              }
            }
          } catch (e) {
            hindi = "—";
          }
        }

        // If offline DB provided nothing, fallback to existing online define OR local dictionary
        if ((meaningText === "—" || !meaningText) || (synonyms.length === 0)) {
          try {
            // try the old online define as a fallback only when DB had nothing
            const defResp = await fetch("http://localhost:4000/api/define", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ word }),
            });

            if (defResp.ok) {
              const defJson = await defResp.json();
              if (defJson.meanings && defJson.meanings.length > 0) {
                meaningText = defJson.meanings
                  .slice(0, 2)
                  .map((m) => (m.partOfSpeech ? `(${m.partOfSpeech}) ` : "") + (m.definition || ""))
                  .join(" — ");
                const rawSyn = [];
                defJson.meanings.forEach((m) => {
                  if (m.synonyms && m.synonyms.length) rawSyn.push(...m.synonyms);
                });
                synonyms = Array.from(new Set(rawSyn)).slice(0, 8);
              }
            }
          } catch (e) {
            // ignore
          }
        }

        // Final fallback: local small dictionary
        if ((!meaningText || meaningText === "—") && LOCAL_DICT[word]) {
          const localFound = LOCAL_DICT[word];
          meaningText = localFound.meaning;
          synonyms = localFound.synonyms || [];
          hindi = localFound.hindi || hindi;
        }

        const info = { meaning: meaningText || "—", synonyms: synonyms || [], hindi: hindi || "—" };
        lookupCache.current[word] = info;
        setTooltip((t) => ({ ...t, visible: true, x, y, word: token, ...info, loading: false }));
      } catch (err) {
        const localFound = LOCAL_DICT[word];
        const fallback = localFound ? { meaning: localFound.meaning, synonyms: localFound.synonyms, hindi: localFound.hindi } : { meaning: "—", synonyms: [], hindi: "—" };
        lookupCache.current[word] = fallback;
        setTooltip((t) => ({ ...t, visible: true, x, y, word: token, ...fallback, loading: false }));
      } finally {
        fetchTimer.current = null;
      }
    }, 140);
  }

  /* ----------------------------
     Hover logic for subtitle tokens
     ---------------------------- */
  function onWordEnter(e, rawWord) {
    if (hoverTimeout.current) {
      clearTimeout(hoverTimeout.current);
      hoverTimeout.current = null;
    }

    const token = rawWord.replace(/^[^a-zA-Z0-9']+|[^a-zA-Z0-9']+$/g, "");
    const word = token.toLowerCase();
    if (!word) return;

    const video = document.getElementById("main-video");
    if (video && !video.paused) {
      video.pause();
      video.dataset.pausedByHover = "1";
    } else if (video) {
      video.dataset.pausedByHover = "0";
    }

    const rect = e.target.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top - 10;

    if (lookupCache.current[word]) {
      const cached = lookupCache.current[word];
      setTooltip({ visible: true, x, y, word: token, ...cached, loading: false });
      return;
    }

    debouncedFetchDefinition(word, token, x, y);
  }

  function onWordLeave() {
    if (hoverTimeout.current) {
      clearTimeout(hoverTimeout.current);
      hoverTimeout.current = null;
    }

    if (!tooltip.visible) {
      setTooltip((t) => ({ ...t, visible: false }));
      const video = document.getElementById("main-video");
      if (video && video.dataset.pausedByHover === "1") {
        video.play().catch(() => {});
        video.dataset.pausedByHover = "0";
      }
      return;
    }

    // give small delay to allow moving into tooltip
    hoverTimeout.current = setTimeout(() => {
      setTooltip((t) => ({ ...t, visible: false }));
      const video = document.getElementById("main-video");
      if (video && video.dataset.pausedByHover === "1") {
        video.play().catch(() => {});
        video.dataset.pausedByHover = "0";
      }
      hoverTimeout.current = null;
    }, 180);
  }

  function onTooltipEnter() {
    if (hoverTimeout.current) {
      clearTimeout(hoverTimeout.current);
      hoverTimeout.current = null;
    }
  }
  function onTooltipLeave() {
    if (hoverTimeout.current) clearTimeout(hoverTimeout.current);
    hoverTimeout.current = setTimeout(() => {
      setTooltip((t) => ({ ...t, visible: false }));
      const video = document.getElementById("main-video");
      if (video && video.dataset.pausedByHover === "1") {
        video.play().catch(() => {});
        video.dataset.pausedByHover = "0";
      }
      hoverTimeout.current = null;
    }, 120);
  }

  /* ----------------------------
     If tooltip visible and mouse leaves both video & tooltip, resume
     ---------------------------- */
  useEffect(() => {
    if (!tooltip.visible) return;
    function onMove(e) {
      const el = document.elementFromPoint(e.clientX, e.clientY);
      if (!el) return;
      const isOverTooltip = el.closest && el.closest("[data-hover-tooltip]");
      const isOverVideoArea = el.closest && el.closest("#video-inner-wrapper");
      if (isOverTooltip || isOverVideoArea) return;
      if (hoverTimeout.current) {
        clearTimeout(hoverTimeout.current);
        hoverTimeout.current = null;
      }
      setTooltip((t) => ({ ...t, visible: false }));
      const video = document.getElementById("main-video");
      if (video && video.dataset.pausedByHover === "1") {
        video.play().catch(() => {});
        video.dataset.pausedByHover = "0";
      }
    }
    window.addEventListener("mousemove", onMove);
    return () => window.removeEventListener("mousemove", onMove);
  }, [tooltip.visible]);

  /* ----------------------------
     Highlight saved tokens
     ---------------------------- */
  function isTokenSaved(token) {
    if (!token) return false;
    const w = token.replace(/^[^a-zA-Z0-9']+|[^a-zA-Z0-9']+$/g, "").toLowerCase();
    return savedWords.some((s) => (s.word || "").toLowerCase() === w);
  }

  const renderSubtitleSpans = () => {
    if (!currentText) return null;
    const tokens = currentText.split(/\s+/);
    return tokens.map((tok, idx) => {
      const saved = isTokenSaved(tok);
      return (
        <span
          key={idx}
          onMouseEnter={(e) => onWordEnter(e, tok)}
          onMouseLeave={onWordLeave}
          style={{
            cursor: "pointer",
            display: "inline-block",
            padding: "0 6px",
            margin: "0 3px",
            borderRadius: 4,
            color: saved ? "#111" : "#fff",
            background: saved ? "rgba(255,230,120,0.95)" : "transparent",
            textShadow: saved ? "none" : "0 2px 6px rgba(0,0,0,0.9)",
            fontWeight: saved ? 600 : 500,
          }}
        >
          {tok}
        </span>
      );
    });
  };

  /* ----------------------------
     Keep savedWords in sync with localStorage changes
     ---------------------------- */
  useEffect(() => {
    function onStorage() {
      setSavedWords(loadSavedWords());
    }
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  /* ----------------------------
     Overlay icon positioning using ResizeObserver (robust & efficient)
     ---------------------------- */
  function updateIconPosition() {
    const vid = document.getElementById("main-video");
    if (!vid) {
      setIconCoords({ left: null, top: null });
      return;
    }
    const rect = vid.getBoundingClientRect();
    const iconWidth = 48;
    const left = Math.min(window.innerWidth - 16 - iconWidth, rect.right - iconWidth - 14);
    const top = Math.max(8, rect.top + 12);
    setIconCoords({ left: Math.round(left), top: Math.round(top) });
  }

  useEffect(() => {
    // observe the video element size/position
    const vid = document.getElementById("main-video");
    if (!vid) {
      // try again soon if video not mounted
      const t = setTimeout(() => {
        const v2 = document.getElementById("main-video");
        if (v2) {
          ensureVideoStyle();
          updateIconPosition();
          if (resizeObserverRef.current) resizeObserverRef.current.disconnect();
          resizeObserverRef.current = new ResizeObserver(() => {
            ensureVideoStyle();
            updateIconPosition();
          });
          resizeObserverRef.current.observe(v2);
        }
      }, 200);
      return () => clearTimeout(t);
    }

    ensureVideoStyle();
    updateIconPosition();

    if (resizeObserverRef.current) resizeObserverRef.current.disconnect();
    resizeObserverRef.current = new ResizeObserver(() => {
      ensureVideoStyle();
      updateIconPosition();
    });
    resizeObserverRef.current.observe(vid);

    const onScroll = () => updateIconPosition();
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onScroll);

    return () => {
      if (resizeObserverRef.current) resizeObserverRef.current.disconnect();
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onScroll);
    };
  }, [videoSrc, currentText]);

  /* ----------------------------
     Delete saved word
     ---------------------------- */
  function deleteSavedWord(index) {
    const list = loadSavedWords();
    if (index < 0 || index >= list.length) return;
    list.splice(index, 1);
    localStorage.setItem("hoverLearnWords", JSON.stringify(list));
    setSavedWords(list);
  }

  /* ----------------------------
     Prevent background scroll when modal is open
     ---------------------------- */
  useEffect(() => {
    if (modalOpen) {
      const prev = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = prev;
      };
    }
    return;
  }, [modalOpen]);

  /* ----------------------------
     Styles (Netflix-like)
     ---------------------------- */
  const accent = "#E50914";
  const pageStyle = { padding: 0, background: "#000", minHeight: "100vh", color: "#fff", fontFamily: "'Segoe UI', Roboto, system-ui" };
  const subtitleOverlayStyle = { position: "absolute", left: "50%", transform: "translateX(-50%)", bottom: "6%", zIndex: 19, maxWidth: "96%", textAlign: "center", padding: "8px 12px", pointerEvents: "auto" };
  const subtitleTextStyle = { color: "#fff", fontSize: "clamp(18px, 2.2vw, 26px)", lineHeight: 1.1, display: "inline-block", padding: "8px 12px", borderRadius: 6, background: "rgba(0,0,0,0.36)", border: "1px solid rgba(255,255,255,0.04)" };
  const modalBackdropStyle = { position: "fixed", inset: 0, background: "rgba(0,0,0,0.55)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 20000 };
  const modalStyle = { width: "min(640px, 94%)", maxHeight: "72vh", overflowY: "auto", background: "#111", padding: 18, borderRadius: 10, boxShadow: "0 18px 50px rgba(0,0,0,0.6)", color: "#fff" };

  /* ----------------------------
     Render
     ---------------------------- */
  return (
    <div style={pageStyle}>
      <style>{`@keyframes spin { from { transform: rotate(0deg);} to { transform: rotate(360deg);} }`}</style>

      {/* header */} 
      <div style={{ height: 64, display: "flex", alignItems: "center", padding: "0 20px", borderBottom: "1px solid rgba(255,255,255,0.03)" }}>
        <h1 style={{ margin: 0, color: "#fff", fontSize: 18 }}>HoverLearn</h1>
      </div>

      {/* Centered video area */}
      <div style={{ width: "100%", display: "flex", justifyContent: "center", background: "#000", padding: "20px 0" }}>
        <div ref={videoWrapperRef} id="video-inner-wrapper" style={{ position: "relative", width: "min(980px, 98%)", maxWidth: "98%", display: "block", margin: "0 auto" }}>
          <div style={{ width: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}>
            {/* VideoPlayer: ensure it creates a <video id="main-video"> element */}
            <VideoPlayer videoSrc={videoSrc} onFileSelect={handleVideoUpload} onTimeUpdate={handleTimeUpdate} />
          </div>

          {/* overlay icon */}
          {iconCoords.left !== null && iconCoords.top !== null && (
            <div style={{ position: "fixed", left: iconCoords.left, top: iconCoords.top, zIndex: 60, pointerEvents: "auto" }}>
              <button
                title="Saved words (vocabulary)"
                onClick={() => {
                  updateIconPosition();
                  setModalOpen(true);
                }}
                style={{
                  background: "rgba(0,0,0,0.72)",
                  color: "#fff",
                  border: `1px solid rgba(255,255,255,0.06)`,
                  padding: "6px 8px",
                  borderRadius: 8,
                  cursor: "pointer",
                  fontSize: 16,
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <span style={{ fontSize: 18 }}>📘</span>
              </button>
            </div>
          )}

          {/* subtitle overlay (Netflix style) */}
          <div style={subtitleOverlayStyle} aria-hidden={!currentText}>
            <div style={subtitleTextStyle}>{renderSubtitleSpans()}</div>
          </div>
        </div>
      </div>

      {/* Controls / subtitle upload */}
      <div style={{ maxWidth: 1100, margin: "10px auto 28px", padding: "0 20px" }}>
        <div style={{ background: "#0b0b0b", borderRadius: 10, padding: 12, boxShadow: "0 8px 30px rgba(0,0,0,0.6)" }}>
          <SubtitleUpload onSubtitleFile={handleSubtitleUpload} />
          <div style={{ marginTop: 12, fontSize: 15, color: "#dcdcdc" }}>{subtitleText || "Subtitles will appear on the video"}</div>
        </div>
      </div>

      {/* Tooltip */}
      {tooltip.visible && (
        <div ref={tooltipRef} data-hover-tooltip onMouseEnter={onTooltipEnter} onMouseLeave={onTooltipLeave}
          style={{
            position: "fixed", left: tooltip.x, top: tooltip.y, transform: "translate(-50%, -120%)", zIndex: 30000, pointerEvents: "auto",
            background: "linear-gradient(180deg, rgba(10,10,10,0.92), rgba(8,8,8,0.85))", borderRadius: 6, padding: "6px 10px",
            minWidth: 160, maxWidth: 520, boxShadow: "0 8px 30px rgba(0,0,0,0.6)", border: "1px solid rgba(255,255,255,0.04)", fontSize: 13, color: "#fff", backdropFilter: "saturate(120%) blur(6px)",
          }}>
          <div style={{ height: 3, background: "#E50914", borderRadius: 3, margin: "-6px -10px 8px -10px" }} />
          <div style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 4 }}>{tooltip.word}</div>
              <div style={{ color: "#e6e6e6", lineHeight: 1.25, maxHeight: 96, overflow: "hidden", textOverflow: "ellipsis" }}>
                {tooltip.loading ? "" : tooltip.meaning || "—"}
              </div>
              <div style={{ marginTop: 6, display: "flex", gap: 8, alignItems: "center", color: "#cfcfcf", fontSize: 12 }}>
                <div><strong>Syn:</strong> {tooltip.synonyms && tooltip.synonyms.length ? tooltip.synonyms.join(", ") : "—"}</div>
                <div style={{ opacity: 0.7 }}>·</div>
                <div><strong>Hindi:</strong> {tooltip.hindi || "—"}</div>
              </div>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 6, alignItems: "flex-end" }}>
              {tooltip.loading ? <Spinner size={14} /> : null}
              <button onClick={(e) => { e.stopPropagation(); e.preventDefault(); if (!tooltip.loading) handleSaveWord(); }}
                disabled={tooltip.loading}
                style={{
                  padding: "6px 8px", borderRadius: 6, background: tooltip.loading ? "rgba(255,255,255,0.06)" : accent,
                  color: "#fff", border: "none", cursor: tooltip.loading ? "not-allowed" : "pointer", fontSize: 12, minWidth: 70, boxShadow: tooltip.loading ? "none" : "0 6px 18px rgba(229,9,20,0.18)",
                }}>
                {justSaved ? "✔ Saved" : (tooltip.loading ? "Please wait" : "+ Save")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Saved words modal */}
      {modalOpen && (
        <div style={modalBackdropStyle} onClick={() => setModalOpen(false)}>
          <div style={modalStyle} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <h2 style={{ margin: 0, fontSize: 20 }}>Saved Words</h2>
              <button onClick={() => setModalOpen(false)} style={{ background: "transparent", border: "1px solid rgba(255,255,255,0.06)", padding: "6px 8px", borderRadius: 6, cursor: "pointer", color: "#fff" }}>Close</button>
            </div>

            <div>
              {savedWords.length === 0 ? (
                <p style={{ color: "#9a9a9a" }}>No saved words yet. Hover a word and press +Save.</p>
              ) : (
                savedWords.slice().reverse().map((item, idx) => {
                  const originalIndex = savedWords.length - 1 - idx;
                  return (
                    <div key={idx} style={{ background: "#0b0b0b", padding: 12, borderRadius: 8, marginBottom: 12, boxShadow: "0 6px 18px rgba(0,0,0,0.5)", border: "1px solid rgba(255,255,255,0.03)" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                        <div style={{ fontSize: 18, fontWeight: 700 }}>{item.word || "—"}</div>
                        <div style={{ display: "flex", gap: 8 }}>
                          <button onClick={() => deleteSavedWord(originalIndex)} style={{ background: "transparent", border: "1px solid rgba(255,255,255,0.06)", color: "#fff", padding: "6px 8px", borderRadius: 6, cursor: "pointer", fontSize: 13 }} title="Remove">Remove</button>
                        </div>
                      </div>
                      <div style={{ marginBottom: 6, color: "#e6e6e6" }}><strong>Meaning:</strong> {item.meaning || "—"}</div>
                      <div style={{ marginBottom: 6, color: "#e6e6e6" }}><strong>Synonyms:</strong> {item.synonyms && item.synonyms.length ? item.synonyms.join(", ") : "—"}</div>
                      <div style={{ marginBottom: 6, color: "#e6e6e6" }}><strong>Hindi:</strong> {item.hindi || "—"}</div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
