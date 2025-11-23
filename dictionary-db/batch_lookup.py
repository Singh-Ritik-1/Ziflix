# batch_lookup.py
import sqlite3, json
from functools import lru_cache

DB_FILE = "dictionary.db"

def batch_lookup_db(words):
    # words: list of lowercase unique words
    if not words:
        return {}
    conn = sqlite3.connect(DB_FILE)
    c = conn.cursor()
    placeholders = ",".join("?" for _ in words)
    q = f"SELECT word_en, pos, meaning_en, synonyms_json, meaning_hi FROM words WHERE word_en IN ({placeholders})"
    c.execute(q, tuple(words))
    rows = c.fetchall()
    conn.close()
    return {r[0]: {"pos": r[1], "meaning": r[2], "synonyms": json.loads(r[3]), "hindi": r[4]} for r in rows}

# LRU wrapper for single-word cached lookups
@lru_cache(maxsize=20000)
def lookup_cached(word):
    res = batch_lookup_db([word]).get(word)
    return res

def batch_with_cache(words):
    words = list(dict.fromkeys([w.lower() for w in words if w]))  # unique, lowercase
    out = {}
    missing = []
    for w in words:
        v = lookup_cached(w)
        if v:
            out[w] = v
        else:
            missing.append(w)
    if missing:
        out.update(batch_lookup_db(missing))
        # optionally warm cache for the missing ones
        for k,v in out.items():
            try:
                lookup_cached.cache_set(k, json.dumps(v))  # small helper if supported
            except Exception:
                pass
    return out

if __name__ == "__main__":
    sample = ["apple", "run", "happy", "unknownword"]
    print(batch_with_cache(sample))
