# JobApply Local AI — 100% Free Job Search & One-Click Application Platform

A **₹0 / $0** privacy-first, open-source AI job search, matching, resume tailoring, and application tracking platform built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **SQLite + Prisma**, **Auth.js**, and **optional local Ollama AI**.

Runs completely locally on Windows with **zero paid APIs, zero paid databases, zero paid hosting, and zero external data sharing**.

---

## Key Features

1. **100% Free Local Architecture**: SQLite database (`prisma/dev.db`), local filesystem storage (`./storage/`), Auth.js email/password authentication with `bcryptjs`, and AES-256-GCM local secret encryption.
2. **Local Resume Parsing (PDF / DOCX / DOC)**: Pure Node.js extraction (`pdf-parse`, `mammoth`, `word-extractor`) that parses contact info, skills, experience, education, certifications, and projects without sending resumes to external cloud APIs.
3. **Optional Local Ollama AI + Rule-Based Fallback**:
   - Automatically detects if Ollama is running at `http://127.0.0.1:11434`.
   - Detects system RAM and recommends appropriate open-source models (e.g., `llama3.2:1b`, `qwen2.5:1.5b`, `llama3.2:3b`, `nomic-embed-text` for 8 GB RAM).
   - Continues working 100% offline in deterministic keyword/rule-based fallback mode if Ollama is not installed.
4. **Permitted Free Job Sources**:
   - **Remotive Public API**
   - **Arbeitnow Public API**
   - **RemoteOK Public API**
   - **Greenhouse Public Job Boards API** (configurable company tokens)
   - **Lever Public Postings API** (configurable company handles)
   - **Ashby Public Job Boards API** (configurable boards)
   - **India National Career Service (NCS)** & restricted portals (LinkedIn, Indeed, Naukri, Foundit, Glassdoor, Wellfound, Instahyre, Cutshort, Workday) are surfaced with compliant manual application links—never scraped or bypassed.
5. **0–100 Weighted Job Matching Engine**:
   - Skills (30%), Experience (25%), Responsibilities (15%), Education (10%), Location (10%), Salary (5%), Employment Type (5%) — all customizable in Admin Panel.
   - Separate mandatory eligibility checks (excluded companies, experience gaps).
6. **FIND NEW JOBS & APPLY Workflow**:
   - Searches enabled sources, deduplicates via SHA-256 hash, scores matches, prepares tailored resumes & cover letters (never fabricating experience), generates application answers, and routes external applications to an **Approval Queue** with idempotency protection.
7. **Application Tracker, Notifications, Local Scheduler & Admin Panel**:
   - Full search, status filters, sorting, pagination, notes, CSV export, archive, in-app + browser notifications, local Node.js discovery scheduler (`manual`, `6h`, `12h`, `daily`), and Admin Dashboard.

---

## Windows Local Setup Instructions

### Prerequisites
- **Node.js 20+** (verified on `v22.23.4`) and **npm**
- **Ollama (Optional)**: Download for free at [https://ollama.com/download/windows](https://ollama.com/download/windows)
  ```powershell
  ollama pull llama3.2:1b
  ollama pull nomic-embed-text
  ```

### 1. Environment Setup
Copy `.env.example` to `.env` (already generated for local dev) and ensure `AUTH_SECRET` and `LOCAL_ENCRYPTION_KEY` are set to random values.

### 2. Install Dependencies & Initialize SQLite
```powershell
npm install
npx prisma generate
npx prisma db push
```

### 3. Run Development Server
```powershell
npm run dev
```
Open [http://localhost:3000](http://localhost:3000), register your first account (the first user automatically receives `ADMIN` role), upload your resume, and click **FIND NEW JOBS & APPLY**.

### 4. Production Build & Local Start
```powershell
npm run build
npm start
```

### 5. Run Tests, Typecheck & Lint
```powershell
npm test
npx tsc --noEmit
npm run lint
```

---

## Important Notes on Local Scheduler & Platform Policies
- **Local Scheduler**: Recurring job discovery (`6h`, `12h`, `daily`) runs inside the local Node.js process and stops when your computer or server is shut down. Recurring jobs only discover and match listings; they never auto-submit applications.
- **Compliance**: This platform never bypasses CAPTCHAs, logins, or anti-bot protections, and never fabricates candidate qualifications or application submission results.
