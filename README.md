# 🔍 Remote Job Finder

FastAPI + React + WebSocket — live remote job search for the US.

## Project structure

```
job_finder/
├── backend/
│   ├── main.py        ← FastAPI app, WebSocket endpoint, REST routes
│   ├── config.py      ← All settings (edit this to tune defaults)
│   ├── scraper.py     ← JobSpy integration (swap data source here)
│   ├── dedup.py       ← URL dedup store (swap for Redis here)
│   ├── scheduler.py   ← Per-connection refresh loop
│   ├── requirements.txt ← installs from pyproject.toml (`-e .`)
│   └── pyproject.toml   ← dependencies + supported Python (3.10–3.12)
│
├── frontend/
│   ├── index.html
│   ├── vite.config.js
│   ├── package.json
│   └── src/
│       ├── main.jsx               ← React entry
│       ├── App.jsx                ← Root component, wires everything
│       ├── hooks/
│       │   └── useJobSocket.js    ← WebSocket hook (reusable)
│       ├── api/
│       │   └── client.js          ← REST helpers
│       ├── components/
│       │   ├── FilterPanel.jsx    ← Sidebar controls
│       │   ├── JobCard.jsx        ← Single job card
│       │   └── StatsBar.jsx       ← Metrics row
│       └── styles/
│           └── index.css
│
└── README.md
```

## Quick start

### 1. Backend

Use **Python 3.10, 3.11, or 3.12** (recommended: **3.12**). [python-jobspy](https://pypi.org/project/python-jobspy/) pins `numpy==1.26.3`, and that NumPy build only publishes wheels for **CPython 3.9–3.12** on PyPI — not **3.13+**, so installs on newer Python try to compile NumPy and fail without Visual Studio Build Tools.

```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate
# macOS/Linux: source .venv/bin/activate

python -m pip install -U pip setuptools wheel
pip install -r requirements.txt
uvicorn main:app --reload
# → API running at http://localhost:8000
```

Use **`pip install -r requirements.txt`** (with `-r`). `pip install requirements.txt` treats the path as a package name and fails.

Dependencies live in **`backend/pyproject.toml`**. `requirements.txt` only contains `-e .` so **pip checks the supported Python range first**. If pip says the project needs another Python version (supported: **3.10–3.12**), install **3.12** (e.g. `py install 3.12` with the [Python install manager](https://docs.python.org/3/using/windows.html)), then `py -3.12 -m venv .venv` and `pip install -r requirements.txt` again.

### 2. Frontend

```bash
cd frontend
npm install
npm run dev
# → UI running at http://localhost:5173
```

Open http://localhost:5173 — type a query, hit Search.

---

## How WebSocket refresh works

```
Browser  ──connect──►  /ws/jobs  (FastAPI)
         ──params───►  { query, sites, interval, … }
         ◄──jobs────   { type:"jobs", jobs:[…] }   ← every N seconds
         ◄──jobs────   { type:"jobs", jobs:[…] }   ← only NEW ones
```

The server filters duplicates via `dedup.py` before pushing — so
the same job never appears twice even across hundreds of refreshes.

---

## How to extend

| Goal | File to edit |
|------|-------------|
| Add a new job board | `backend/config.py` → `supported_sites` |
| Change scraping logic | `backend/scraper.py` → `fetch_jobs()` |
| Swap dedup to Redis | `backend/dedup.py` → replace `DedupStore` |
| Add a new filter (e.g. salary min) | `backend/main.py` + `frontend/src/components/FilterPanel.jsx` |
| Add notifications (system tray) | Wrap with Tauri, use Tauri's notification API |
| Save/track applied jobs | Add SQLite via `aiosqlite` in backend, new REST endpoint |
| Deploy to web | `cd frontend && npm run build`, uncomment `app.mount` in `main.py` |

---

## Desktop app (Tauri)

```bash
# Install Tauri CLI
npm install -g @tauri-apps/cli

# From project root
npm create tauri-app@latest  # point src to frontend/
tauri dev                    # opens native window
tauri build                  # produces .exe / .app / .deb
```

The FastAPI backend runs as a sidecar process inside the Tauri app.
