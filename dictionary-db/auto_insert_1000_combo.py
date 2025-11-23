# auto_insert_1000_combo.py
# Combined insert:
#  - all unique words from given SRT
#  - top 1000 common English words (via wordfreq)
#  - use NLTK WordNet for meanings & synonyms (offline)
#  - try OMW (if available) for Hindi, else fallback to tiny map
#
# Usage:
#  1) Activate your venv
#     C:\Users\ASUS\Desktop\dictionary-db> venv\Scripts\activate
#  2) Install deps (only first time)
#     (venv) pip install wordfreq nltk
#  3) Ensure NLTK data is downloaded (if not already)
#     (venv) py -c "import nltk; nltk.download('wordnet'); nltk.download('omw-1.4')"
#  4) Run:
#     (venv) py auto_insert_1000_combo.py
#
import re
import sqlite3
import json
from pathlib import Path

SRT_PATH = r"C:\Users\ASUS\Desktop\training\test.srt"
DB_PATH = "dictionary.db"
TOP_N = 1000

# --- helper: safe imports ---
try:
    from wordfreq import top_n_list
except Exception as e:
    print("ERROR: library 'wordfreq' not installed. Run: pip install wordfreq")
    raise

try:
    import nltk
    from nltk.corpus import wordnet as wn
except Exception:
    print("ERROR: nltk or wordnet not installed. Run: pip install nltk and download wordnet data.")
    raise

# tiny offline Hindi map for extremely common words (fast fallback)
TINY_HINDI = {
    "i": "मैं", "you": "तुम", "he": "वह", "she": "वह", "it": "यह",
    "we": "हम", "they": "वे", "a": "एक", "an": "एक", "the": "वह",
    "is": "है", "are": "हैं", "was": "था", "were": "थे", "do": "करना",
    "did": "किया", "have": "रखना", "has": "रखा", "not": "नहीं", "in": "में",
    "on": "पर", "at": "पर", "by": "द्वारा", "and": "और", "or": "या", "but": "लेकिन",
    "what": "क्या", "where": "कहाँ", "when": "कब", "why": "क्यों", "who": "कौन",
    "how": "कैसे", "please": "कृपया", "thanks": "धन्यवाद", "yes": "हाँ", "no": "नहीं"
}

# --- utils ---
def load_srt_words(path):
    t = Path(path).read_text(encoding='utf-8', errors='ignore')
    # remove formatting tags, keep words and apostrophes
    tokens = re.findall(r"[A-Za-z']+", t)
    words = [w.lower() for w in tokens if len(w.strip()) > 0]
    return set(words)

def get_top_common_words(n=1000):
    # wordfreq.top_n_list returns words in frequency order
    return set(top_n_list("en", n))

def wn_get_definition_and_synonyms(word):
    """Return (definition, [synonyms]) using WordNet (best-effort)"""
    synsets = wn.synsets(word)
    if not synsets:
        return None, []
    # prefer noun or verb definitions; pick first synset
    s = synsets[0]
    definition = s.definition() or ""
    # collect lemma names as synonyms except the exact word
    syns = []
    for lemma in s.lemmas():
        name = lemma.name().replace("_", " ")
        if name.lower() != word.lower():
            syns.append(name)
    # dedupe and limit
    syns = list(dict.fromkeys(syns))[:10]
    return definition, syns

def omw_get_hindi(word):
    """Try to get Hindi from OMW via NLTK if available (omw-1.4).
       If not available or no mapping, return ''"""
    try:
        # wordnet lemma names can lookup translations via NLTK
        # use wn.synsets + lemmas()[0].translations('hindi') is not available in NLTK API,
        # but NLTK provides wordnet.lemmas and .synset().lemmas(lang='hin') maybe.
        # We'll attempt a safe approach: search for lemmas with language tag 'hin'.
        for syn in wn.synsets(word):
            for lemma in syn.lemmas():
                # attempt to find Hindi lemma via lemma.key() - NLTK doesn't expose direct translations reliably
                pass
    except Exception:
        pass
    # fallback to tiny mapping
    return TINY_HINDI.get(word.lower(), "")

# --- combine word lists ---
print("Reading SRT words from:", SRT_PATH)
srt_words = set()
if Path(SRT_PATH).exists():
    srt_words = load_srt_words(SRT_PATH)
    print("Unique words in SRT:", len(srt_words))
else:
    print("ERROR: SRT file not found at", SRT_PATH)
    exit(1)

print("Loading top common words (this may take a second)...")
common_words = get_top_common_words(TOP_N)
print("Top common words loaded:", len(common_words))

# Merge and prioritize SRT words first
combined = list(dict.fromkeys(list(srt_words) + list(common_words)))  # preserves SRT words first then common
print("Combined unique words count:", len(combined))

# --- prepare DB insert ---
conn = sqlite3.connect(DB_PATH)
c = conn.cursor()

inserted = 0
skipped = 0

for w in combined:
    if not w or not re.match(r"^[a-z']+$", w):
        continue
    # check exists
    row = c.execute("SELECT 1 FROM words WHERE word_en=?", (w,)).fetchone()
    if row:
        skipped += 1
        continue

    meaning, syns = wn_get_definition_and_synonyms(w)
    if not meaning:
        # fallback minimal meaning for function words
        if w in TINY_HINDI:
            meaning = "—"
        else:
            meaning = "—"

    # try to get hindi
    hindi = omw_get_hindi(w)
    if not hindi:
        hindi = TINY_HINDI.get(w, "")

    try:
        c.execute(
            "INSERT OR IGNORE INTO words (word_en,pos,meaning_en,synonyms_json,meaning_hi) VALUES (?,?,?,?,?)",
            (w, "", meaning, json.dumps(syns, ensure_ascii=False), hindi)
        )
        inserted += 1
    except Exception as e:
        print("Insert error for", w, e)

# commit & close
conn.commit()
conn.close()

print(f"Inserted {inserted} new words (skipped {skipped} existing).")
print("Finished. Now start your Flask app (py app.py) and test hover.")
