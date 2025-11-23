import sqlite3, json

DB = "dictionary.db"

common_words = {
    # Pronouns
    "i": ("pronoun", "Used by a speaker to refer to themselves.", ["me"], "मैं"),
    "you": ("pronoun", "Used to refer to the person spoken to.", ["u"], "तुम / आप"),
    "he": ("pronoun", "Refers to a male person previously mentioned.", [], "वह (पुरुष)"),
    "she": ("pronoun", "Refers to a female person previously mentioned.", [], "वह (महिला)"),
    "it": ("pronoun", "Refers to a thing, animal, or situation.", [], "यह / वह"),
    "we": ("pronoun", "Refers to the speaker and others.", [], "हम"),
    "they": ("pronoun", "Refers to people or things previously mentioned.", [], "वे"),

    # Articles
    "a": ("article", "Used before a singular noun.", [], "एक"),
    "an": ("article", "Used before a vowel sound.", [], "एक"),
    "the": ("article", "Used to refer to specific things.", [], "वह / वह वाला"),

    # Auxiliary verbs
    "is": ("verb", "Third-person singular of 'be'.", ["exists"], "है"),
    "am": ("verb", "First-person singular of 'be'.", [], "हूँ"),
    "are": ("verb", "Plural form of 'be'.", [], "हैं"),
    "was": ("verb", "Past form of 'be'.", [], "था / थी"),
    "were": ("verb", "Plural past of 'be'.", [], "थे"),
    "be": ("verb", "To exist.", ["exist"], "होना"),
    "been": ("verb", "Past participle of 'be'.", [], "रहा है"),
    "being": ("verb", "Present participle of 'be'.", [], "हो रहा"),

    # Common verbs
    "do": ("verb", "To perform an action.", ["perform"], "करना"),
    "does": ("verb", "Third person of 'do'.", [], "करता है"),
    "did": ("verb", "Past form of 'do'.", [], "किया"),
    "have": ("verb", "To possess.", ["own"], "रखना"),
    "has": ("verb", "Third person of 'have'.", [], "रखा है"),
    "had": ("verb", "Past of have.", [], "था / थे"),

    # Question words
    "what": ("pronoun", "Asking for information.", ["which thing"], "क्या"),
    "where": ("adverb", "Asking for place.", [], "कहाँ"),
    "why": ("adverb", "Asking for reason.", [], "क्यों"),
    "when": ("adverb", "Asking for time.", [], "कब"),
    "who": ("pronoun", "Asking which person.", [], "कौन"),
    "whom": ("pronoun", "Object form of who.", [], "किसे"),
    "which": ("pronoun", "Asking to choose.", [], "कौन सा"),
    "how": ("adverb", "Asking manner or process.", [], "कैसे"),

    # Prepositions
    "in": ("preposition", "Inside something.", ["inside"], "में"),
    "on": ("preposition", "Resting on a surface.", ["atop"], "पर"),
    "at": ("preposition", "Used to show time or place.", [], "पर / में"),
    "by": ("preposition", "Near or through.", ["near"], "द्वारा / पास"),

    # Conjunctions
    "and": ("conjunction", "Used to connect words.", [], "और"),
    "or": ("conjunction", "Used to express choice.", [], "या"),
    "but": ("conjunction", "Used to show contrast.", ["however"], "लेकिन"),
    "because": ("conjunction", "Shows reason.", [], "क्योंकि"),
    "if": ("conjunction", "Shows condition.", [], "अगर"),
    "though": ("conjunction", "Even if.", ["although"], "हालाँकि"),

    # Common adverbs
    "not": ("adverb", "Used to form negatives.", [], "नहीं"),
    "very": ("adverb", "To a high degree.", ["extremely"], "बहुत"),
    "too": ("adverb", "More than needed.", ["excessively"], "बहुत ज़्यादा"),

    # Common adjectives
    "good": ("adjective", "Positive quality.", ["nice"], "अच्छा"),
    "bad": ("adjective", "Negative quality.", ["poor"], "खराब"),
    "new": ("adjective", "Recently made.", ["fresh"], "नया"),
    "old": ("adjective", "Aged.", ["ancient"], "पुराना"),

    # Frequency words
    "always": ("adverb", "At all times.", [], "हमेशा"),
    "never": ("adverb", "Not ever.", [], "कभी नहीं"),
    "sometimes": ("adverb", "Occasionally.", [], "कभी-कभी"),

    # Misc common words
    "yes": ("adverb", "Positive reply.", ["yeah"], "हाँ"),
    "no": ("adverb", "Negative reply.", ["nope"], "नहीं"),
    "please": ("adverb", "Used to make polite request.", ["kindly"], "कृपया"),
    "thanks": ("interjection", "Expression of gratitude.", ["thank you"], "धन्यवाद"),
}

conn = sqlite3.connect(DB)
c = conn.cursor()

count = 0

for word, (pos, meaning, syn, hindi) in common_words.items():
    c.execute(
        "INSERT OR IGNORE INTO words (word_en, pos, meaning_en, synonyms_json, meaning_hi) VALUES (?,?,?,?,?)",
        (word, pos, meaning, json.dumps(syn), hindi)
    )
    count += 1

conn.commit()
conn.close()

print(f"Inserted {count} common words into dictionary.db ✔")
