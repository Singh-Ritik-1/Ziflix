# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Babel](https://babeljs.io/) (or [oxc](https://oxc.rs) when used in [rolldown-vite](https://vite.dev/guide/rolldown)) for Fast Refresh
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/) for Fast Refresh

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.

# HoverLearn — Setup & Contribution Guide

This repository contains two parts used together for the HoverLearn project:

* **HoverLearn (React + Node proxy)** — frontend + Node server in the same folder
* **dictionary-db** — Python Flask backend and `dictionary.db` (offline dictionary)

This single README explains how to run everything locally, what to include in Git, and quick troubleshooting steps.

---

## Repository layout (what we expect)

```
HOVERLEARN/
├─ README.md            # this file
├─ package.json         # React + node dependencies
├─ server.js            # Node proxy (serves /static + proxies to Flask)
├─ public/              # static assets for frontend and proxy (optional)
├─ src/                 # React source
└─ ...

dictionary-db/
├─ app.py               # Flask app (reads dictionary.db)
├─ dictionary.db        # SQLite DB (optional to include)
├─ requirements.txt
└─ helper-scripts.py    # optional seed scripts (seed_db.py, auto_insert_1000_combo.py)
```

> Note: We keep `dictionary-db` as a sibling folder to `HOVERLEARN`.

---

## Quickstart (Windows — recommended for teammates)

You will run three processes: Flask (Python), Node (proxy), and React (Vite).

### 1) Prepare Python (one-time)

Open a terminal, then:

```cmd
cd dictionary-db
py -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
# one-time: download NLTK data
py -c "import nltk; nltk.download('wordnet'); nltk.download('omw-1.4')"
```

`requirements.txt` should contain at least:

```
flask
flask-cors
nltk
```

If `dictionary.db` is not included in the repo, run the helper seed scripts:

```cmd
py seed_db.py
py auto_insert_1000_combo.py
```

---

### 2) Start Flask (dictionary API)

Keep this terminal open (it uses the virtual environment):

```cmd
cd dictionary-db
venv\Scripts\activate
py app.py
```

Flask runs on `http://127.0.0.1:5001` by default. It exposes endpoints used by the proxy and frontend, for example `/api/synonyms` and `/api/translate`.

---

### 3) Start Node proxy + serve static files

Open a new terminal (no need for venv here):

```cmd
cd HOVERLEARN
npm install       # first time only
node server.js
```

Node proxy runs on `http://localhost:4000` and serves `/static/*` from the `public/` folder. It forwards requests to the Flask backend.

> Make sure `server.js` points to Flask at `http://127.0.0.1:5001`.

---

### 4) Start React frontend (Vite)

Open a third terminal and run:

```cmd
cd HOVERLEARN
npm install       # first time only
npm run dev
```

Open the printed URL (usually `http://localhost:5173`). The frontend expects the proxy at `http://localhost:4000`.

---

## Optional: prefetch wordlist for zero-latency lookups

If you want instant (0ms) lookups without calling the proxy on every hover, generate `all_words_40000.json` and place it in `HOVERLEARN/public/` and restart Node.

Then run the prefetch snippet from the browser console (one-time):

```js
(async ()=>{
  const resp = await fetch('/static/all_words_40000.json');
  const words = await resp.json();
  const chunkSize = 500;
  window.__offlineCache = window.__offlineCache || {};
  for (let i=0;i<words.length;i+=chunkSize){
    const chunk = words.slice(i,i+chunkSize);
    const r = await fetch('http://localhost:4000/api/offline-dictionary',{
      method:'POST', headers:{'Content-Type':'application/json'},
      body: JSON.stringify({ words: chunk })
    });
    const data = await r.json();
    Object.assign(window.__offlineCache, data);
  }
  console.log('Prefetch done, cache size:', Object.keys(window.__offlineCache).length);
})();
```

---

## .gitignore recommendations

Add a `.gitignore` at the repo root (HOVERLEARN) containing:

```
node_modules/
dist/
.vscode/
.env
venv/
*.pyc
__pycache__/
*.db     # add only if you don't want to commit dictionary.db
/public/all_words_40000.json  # optional, if you don't want to include a large JSON
```

---

## One-click Windows launcher (optional)

Create `run_all_windows.bat` at the repo root to start all three processes (for teammates who want one click):

```bat
@echo off
start cmd /k "cd %~dp0\dictionary-db && venv\Scripts\activate && py app.py"
start cmd /k "cd %~dp0\HOVERLEARN && node server.js"
start cmd /k "cd %~dp0\HOVERLEARN && npm run dev"
```

Double-click this file to open three terminals and run the stack.

---

## Troubleshooting (quick answers)

* **Flask CORS errors**: ensure `flask-cors` is installed and `CORS(app)` is used in `app.py`.
* **Proxy returns `{}`**: confirm Flask is running and `server.js` points to `http://127.0.0.1:5001`.
* **`/static/all_words_40000.json` 404**: ensure the JSON file is placed in `HOVERLEARN/public/` and Node restarted.
* **SRT not parsing**: check for BOM or nonstandard timestamps. Use `fix_srt.py` helper to normalize.

---


