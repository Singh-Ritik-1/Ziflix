# test_lookup.py
import sqlite3, json

POS_MAP = {
    "n": "noun",
    "v": "verb",
    "a": "adjective",
    "s": "adjective",
    "r": "adverb"
}

def lookup(word):
    conn = sqlite3.connect("dictionary.db")
    c = conn.cursor()
    c.execute("SELECT word_en, pos, meaning_en, synonyms_json, meaning_hi FROM words WHERE word_en=?", (word,))
    r = c.fetchone()
    conn.close()
    if not r:
        return None

    # convert 'n' → 'noun', etc.
    full_pos = POS_MAP.get(r[1], r[1])

    return {
        "word": r[0],
        "pos": full_pos,    # updated
        "meaning": r[2],
        "synonyms": json.loads(r[3]),
        "hindi": r[4]
    }

if __name__ == "__main__":
    print(lookup("apple"))
