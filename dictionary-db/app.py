from flask import Flask, request, jsonify
from flask_cors import CORS
import sqlite3
import json

app = Flask(__name__)
CORS(app)  # ✅ Enable CORS so React can call this API

DB_PATH = "dictionary.db"  # your SQLite DB


def lookup_words(words):
    """Fetch multiple words from SQLite DB."""
    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()

    results = {}

    for w in words:
        row = c.execute(
            "SELECT word_en, pos, meaning_en, synonyms_json, meaning_hi FROM words WHERE word_en=?",
            (w,)
        ).fetchone()

        if row:
            word_en, pos, meaning_en, syn_json, meaning_hi = row
            try:
                syn_list = json.loads(syn_json) if syn_json else []
            except:
                syn_list = []

            results[w] = {
                "pos": pos or "",
                "meaning": meaning_en or "",
                "synonyms": syn_list,
                "hindi": meaning_hi or ""
            }

    conn.close()
    return results


# ------------------------------
# API: /api/synonyms
# ------------------------------
@app.post("/api/synonyms")
def api_synonyms():
    data = request.get_json(silent=True)
    if not data or "words" not in data:
        return jsonify({})

    words = data["words"]
    if not isinstance(words, list):
        return jsonify({})

    words = [w.lower() for w in words if isinstance(w, str)]

    result = lookup_words(words)
    return jsonify(result)


# ------------------------------
# SERVER START
# ------------------------------
if __name__ == "__main__":
    print("🚀 Flask dictionary API running on http://127.0.0.1:5001")
    app.run(host="127.0.0.1", port=5001, debug=True)
