# EvigDog Studio

Progetto d'esame per **Applicazioni Web, Mobile e Cloud** (2025/2026)  
**UNICAM** — Laurea in Informatica per la Comunicazione Digitale

- **Componenti del gruppo:** `Michele Pierini`, `Lorenzo Donadio`
- **URL Sito (OnRender):** `https://evigdog-studio.onrender.com`

---

## 1. Cos'è il Progetto

**EvigDog Studio** è un'applicazione web **Cloud-Native a 3 livelli** (Frontend, Backend, Database) per la gestione digitale di un'agenzia creativa.  
Il sistema comprende:
- **Sito pubblico** multipagina responsive (`index.html`, `servizi.html`, `portfolio.html`, `team.html`, `metodo.html`, `contatti.html`, `manutenzione.html`) con contenuti caricati dinamicamente dal database e invio reale di richieste di contatto ed email.
- **Dashboard riservata** (`admin.html`, accessibile solo tramite URL diretto) protetta da login e controllo accessi basato sui ruoli (**RBAC: `superadmin` e `admin`**) per monitorare lo stato del server, gestire i messaggi ricevuti, attivare la modalità manutenzione in tempo reale e amministrare gli account.

---

## 2. Architettura a 3 Livelli e Scelte Tecniche

```mermaid
flowchart LR
    Client["Browser Utente"] -->|"HTTP :8080"| Nginx["Frontend (nginx:alpine)\nFile Statici + Reverse Proxy /api/"]
    Nginx -->|"/api/*"| Backend["Backend (Node.js 20 + Express :3000)\nAPI REST + Auth RBAC"]
    Backend -->|"mongodb :27017 / Atlas"| DB[("MongoDB\n(Volume / Cloud)")]
    Backend -.->|"Fallback se DB spento"| JSON[("data-store.json")]
```

### Perché queste scelte
- **Frontend (`nginx:alpine`, HTML5, CSS3, Vanilla JS, WebGL2):**
  - Nessun framework pesante: caricamento rapido e codice semplice da mantenere.
  - **Nginx** serve i file statici con compressione Gzip e fa da **Reverse Proxy** inoltrando `/api/*` al container Backend. In questo modo il browser vede un'unica origine ed evita problemi di CORS.
- **Backend (`node:20-alpine` + Express):**
  - Espone API REST separate per dominio (`systemRoutes`, `contentRoutes`, `contactRoutes`, `authRoutes`).
  - **Sicurezza:** password hashate con algoritmo lento `scrypt` e salt casuale per utente (`node:crypto`), sessioni con token Bearer in `sessionStorage`, separazione permessi tra `admin` e `superadmin` (401/403) e sanitizzazione XSS in dashboard.
- **Database (`MongoDB` + Fallback JSON):**
  - Al primo avvio popola automaticamente le collezioni iniziali (progetti, servizi, team, FAQ, impostazioni, primo SuperAdmin).
  - Se avviato in locale senza MongoDB, passa in automatico a un file JSON (`backend/data-store.json`) senza bloccare l'app.
- **Cloud (Render + MongoDB Atlas):**
  - Su Render gratuito il disco locale viene azzerato ad ogni standby per inattività: per questo in produzione i dati vengono salvati su un cluster esterno **MongoDB Atlas**.

---

## 3. Configurazione e Avvio Rapido

Il file `.env` viene creato prima di avviare, partendo partendo dal template:

```bash
cp .env.example .env
```

Nel file `.env` (escluso da Git tramite `.gitignore`) puoi impostare:
- `MONGODB_URI` / `MONGODB_DB`: indirizzo del database (in locale usa `mongodb://localhost:27017`; su Docker Compose viene impostato automaticamente su `mongodb://mongo:27017`; su Render va inserita la stringa di MongoDB Atlas).
- `INITIAL_ADMIN_USERNAME`, `INITIAL_ADMIN_PASSWORD` / `ADMIN_SECRET_CODE`: credenziali del primo account SuperAdmin generato al primo avvio (modificabili poi dalla dashboard).

### Opzione A — Con Docker Compose (3 container)

```bash
docker compose up --build -d
```

- **Sito Web:** http://localhost:8080
- **Healthcheck Backend:** http://localhost:3000/api/health
- **Spegnimento container:** `docker compose down` *(i dati restano nel volume `mongo_data`)*

### Opzione B — In Locale senza Docker

```bash
npm --prefix backend install
npm --prefix backend start
```

- **Sito Web + API:** http://localhost:3000 *(Express serve direttamente anche la cartella `frontend/`)*

---

## 4. Test Automatici e API Client

Il backend include una suite di **16 test** basata sul test runner nativo di Node.js (`node:test`):

```bash
npm --prefix backend test
```

Nella cartella `bruno_collection/` sono inoltre pronte le richieste da importare in **Bruno** per testare manualmente gli endpoint.

---

## 5. Riepilogo Endpoint REST

| Area | Metodo e Percorso | Accesso | Funzione |
| :--- | :--- | :--- | :--- |
| **Sistema** | `GET /api/health` | Pubblico | Telemetria server (hostname, uptime, RAM, stato DB) |
| **Sistema** | `GET /api/status` | Pubblico | Verifica se la modalità manutenzione è attiva |
| **Sistema** | `POST /api/status` | Admin | Attiva o disattiva la modalità manutenzione |
| **Contenuti** | `GET /api/projects` | Pubblico | Lista progetti (filtro opzionale `?category=...`) |
| **Contenuti** | `GET /api/services`, `/team`, `/faqs` | Pubblico | Dati di servizi, membri del team e FAQ |
| **Contatti** | `POST /api/contacts`, `POST /api/newsletter` | Pubblico | Salva messaggi dal form contatti e email dal footer |
| **Contatti** | `GET / PATCH / DELETE /api/contacts/:id` | Admin | Legge, cambia stato o elimina i messaggi |
| **Contatti** | `GET / DELETE /api/newsletter/:id` | Admin | Legge o rimuove le email raccolte nel footer |
| **Auth** | `POST /api/auth/login`, `POST /api/auth/logout` | Pubblico | Accesso con credenziali (token Bearer) e disconnessione |
| **Auth** | `GET /api/auth/me`, `PUT /api/auth/profile` | Admin | Profilo corrente e cambio username/password |
| **Utenti** | `GET / POST / DELETE /api/admin/users` | SuperAdmin | Elenca, crea ed elimina account amministratori |
