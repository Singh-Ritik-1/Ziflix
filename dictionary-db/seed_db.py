# seed_db.py
import sqlite3, json
from nltk.corpus import wordnet as wn

WORDS_FILE = "words_alpha.txt"      # ensure this is in the same folder
DB_FILE = "dictionary.db"
MAX_WORDS = 40000

def make_db():
    conn = sqlite3.connect(DB_FILE)
    c = conn.cursor()
    c.execute("""
      CREATE TABLE IF NOT EXISTS words (
        id INTEGER PRIMARY KEY,
        word_en TEXT UNIQUE,
        pos TEXT,
        meaning_en TEXT,
        synonyms_json TEXT,
        meaning_hi TEXT
      )
    """)
    conn.commit()
    return conn

def get_wordnet_data(w):
    synsets = wn.synsets(w)
    if not synsets:
        return None
    ss = synsets[0]       # most common sense
    pos = ss.pos()
    meaning = ss.definition()

    syns = set()
    for s in synsets:
        for lem in s.lemmas():
            syn_word = lem.name().replace('_',' ')
            if syn_word.lower() != w.lower():
                syns.add(syn_word.lower())

    # Hindi (OMW)
    hindi_candidates = []
    for s in synsets:
        try:
            names_hi = s.lemma_names(lang='hin')
            for nh in names_hi:
                nha = nh.replace("_", " ")
                if nha not in hindi_candidates:
                    hindi_candidates.append(nha)
        except:
            pass

    hindi = hindi_candidates[0] if hindi_candidates else ""
    return {
        "pos": pos,
        "meaning": meaning,
        "synonyms": sorted(syns),
        "hindi": hindi
    }

def main():
    conn = make_db()
    c = conn.cursor()
    count = 0

    with open(WORDS_FILE, encoding='utf-8') as f:
        for line in f:
            if count >= MAX_WORDS:
                break
            w = line.strip().lower()
            if not w:
                continue

            c.execute("SELECT 1 FROM words WHERE word_en=?", (w,))
            if c.fetchone():
                continue

            data = get_wordnet_data(w)
            if data:
                pos = data["pos"]
                meaning = data["meaning"]
                synonyms_json = json.dumps(data["synonyms"])
                hindi = data["hindi"]
            else:
                pos = ""
                meaning = ""
                synonyms_json = json.dumps([])
                hindi = ""

            c.execute("""
              INSERT OR IGNORE INTO words (word_en,pos,meaning_en,synonyms_json,meaning_hi)
              VALUES (?,?,?,?,?)
            """, (w, pos, meaning, synonyms_json, hindi))

            count += 1
            if count % 500 == 0:
                conn.commit()
                print(f"Inserted {count} words...")

    conn.commit()
    conn.close()
    print("DONE! Database created as dictionary.db")

if __name__ == "__main__":
    main()
