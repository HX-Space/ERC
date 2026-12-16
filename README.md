# Relations Hub

Confidential Employee Relations workspace for ER specialists, HR, managers, and admins. Meetings, follow-ups, employee history, directory, analytics, manager feedback, and user administration — with role-based access.

Inspired by an internal HTML prototype for feature scope only; the UI is a custom “Confidential Desk” design (not a pixel/theme copy of the prototype).

## Stack

| Layer | Choice |
| --- | --- |
| Framework | Next.js 16 (App Router), React 19, TypeScript |
| Styling | Tailwind CSS 4, Framer Motion, next-themes |
| Auth | Auth.js v5 (credentials + JWT) |
| Data | HRX ERP API (ERC keeps no database) |
| AI | OpenAI (Chat Completions with strict JSON schemas, audio transcription) behind `OPENAI_API_KEY`; built-in local engine when no key is set |
| Icons | Lucide React |

**Hard constraints**

- **No database** — HRX ERP stores everything; ERC reads and writes it through the HRX API
- The signed-in person lives in an encrypted session cookie, rechecked with HRX every few minutes

## Features

### Auth & roles

- Credential sign-in; after login the URL redirects to the role home route (not `/`)
- Route protection via Next.js 16 `proxy.ts` (not legacy `middleware`)
- Roles: `ADMIN` · `ER` · `HR` · `MANAGER`

| Role | Access |
| --- | --- |
| **ER** | Meetings, Follow-ups, History, Directory |
| **HR** | Analytics, History, Follow-ups |
| **Manager** | Manager Feedback (own team) |
| **Admin** | All modules + Admin user management |

Permissions helpers live in `src/lib/rbac.ts` (create meetings, close follow-ups, manage users).

### Meetings

- List with search, attention strip (overdue / due soon), detail drawer
- Create meeting drawer: org filters, type (Individual / Group), channel, outcomes, pulse scores, follow-ups, simulated AI note assist
- Channel display: **P2P** (Face-to-Face), monitor icon (Online), phone icon (Phone) — DB enum values unchanged

### Follow-ups

- Filters: Open · Overdue · Closed · All
- **Close** column with circle-check control
- Confirm dialog: item summary, optional closing note, Cancel / Mark closed
- Closing records the action taken — not that the issue is resolved
- Only Admin / ER can close

### Employee History

- Searchable employee picker (department, title, “has records” filter)
- Profile header with status chips, meeting/feedback counts, pulse chips (Pulse · Avg · Trend)
- Timeline of ER meetings and manager feedback; follow-up history

### Directory

- Browse and search everyone (ER and Admin)
- Read only: employees are added, changed and deactivated in HRX ERP

### Analytics (HR / Admin)

- Meeting and follow-up KPIs, filters, departmental breakdowns
- AI management insights for the current selection: summary, recurring issues, positive trends, recommended actions

### Manager Feedback

- Written or voice-mode feedback cycles for the manager’s team
- Voice mode records from the microphone and transcribes with OpenAI (audio is not stored)
- “Organise with AI” sorts the text into strengths, development, concerns, recommendations
- Draft / submit workflow; a submitted review is read-only and can be submitted once per cycle

### Admin

- Lists the people HRX ERP allows into ERC, read from HRX each time the page opens; accounts and passwords live in HRX only
- Read only: roles and access are changed in HRX ERP

### Shell & UX

- Collapsible light sidebar (icon rail when collapsed; aligned square targets)
- Active route highlight; theme toggle (light / dark)
- Login page forced to a readable light shell (ink brand panel + paper form) regardless of app theme
- Full-width main content (no centered max-width column)
- Shared UI: panel, pill, drawer, toast, KPI (analytics/feedback), buttons with motion

## Design notes

- Direction: “framed sheet” — sidebar and top bar on one teal-grey frame, the work on a white sheet
- IBM Plex Sans throughout; IBM Plex Mono only for case IDs and employee codes
- One teal hue for data; status colours only on status; near-black primary button; no shadows at rest

## Project structure

```
src/
  app/
    login/              sign-in (forced light shell)
    (app)/              authenticated routes + layout shell
      meetings/
      follow-ups/
      employees/        History
      directory/
      analytics/
      feedback/
      admin/
    actions/            server actions (auth, meetings, followups, …)
    api/auth/           Auth.js route
    api/ai/transcribe/  voice-note transcription (OpenAI)
  components/
    shell/              AppSidebar
    ui/                 button, panel, pill, drawer, toast, …
  lib/                  auth, rbac, pulse, ai (local engine), ai-server (OpenAI), …
  repositories/         HRX reads and writes per record type
  types/                shared TypeScript types
  proxy.ts              auth + RBAC gate
```

## Local setup

### Prerequisites

- Node.js 20+

### Steps

```bash
cp .env.example .env.local
# Set AUTH_SECRET to a long random string
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) and sign in with an HRX account that has an ERC role. Sign-in needs the three `HRX_API_*` variables; there are no local accounts.

### Environment

All configuration comes from environment variables: `.env.local` locally, **Project → Settings → Environment Variables** on Vercel. See `.env.example`.

| Variable | Required | Purpose |
| --- | --- | --- |
| `AUTH_SECRET` | yes | Auth.js secret (long random string) |
| `AUTH_TRUST_HOST` | yes | `true` |
| `NEXTAUTH_URL` | local | App origin locally; on Vercel leave unset or set to the production domain |
| `OPENAI_API_KEY` | no | Turns on OpenAI for every AI feature. Without it the local engine answers and voice transcription is unavailable |
| `OPENAI_MODEL` | no | Chat model, default `gpt-4o-mini` |
| `OPENAI_TRANSCRIBE_MODEL` | no | Transcription model, default `gpt-4o-mini-transcribe` |
| `OPENAI_BASE_URL` | no | Default `https://api.openai.com/v1` |
| `NEXT_PUBLIC_APP_TIMEZONE` | no | Organisation timezone for “today” and due dates, default `Africa/Cairo` |
| `CLOUDINARY_CLOUD_NAME` | no | Cloudinary cloud name. With the two below, turns on file attachments |
| `CLOUDINARY_API_KEY` | no | Cloudinary API key |
| `CLOUDINARY_API_SECRET` | no | Cloudinary API secret (server only, never sent to the browser) |
| `HRX_API_BASE_URL` | no | HRX origin, e.g. `https://hrx.example.com/public` (no trailing slash) |
| `HRX_API_USERNAME` | no | HRX integration username (HTTP Basic). Sign-in needs the base URL, username and secret |
| `HRX_API_SECRET` | no | HRX integration secret (server only) |

### HRX ERP: sign-in, roles and permissions

When the three `HRX_API_*` variables are set, HRX ERP is the source of truth for who may use ERC (HRX collection "External Systems / ERC"). There are no sync buttons: pages read HRX every time they load (see below).

- **Sign in.** The login form sends the work email or employee code and password to `POST /api/v1/erc/login` (Basic auth with ERC's integration credentials). HRX checks the password, the ERC role and the effective permissions. ERC keeps the person (employee code, name, role, permissions, HRX token) only in the encrypted session cookie, so pages do not ask HRX who they are again. No ERC role, or an empty permission list, means no access.
- **Open ERC from HRX.** HRX can send the employee straight in: `POST /api/hrx/launch` (form fields `token`, optional `next`) or `GET /api/hrx/launch?token=…&next=/meetings`, where `token` is the ERC access token HRX issued for that employee. ERC validates it with `GET /api/v1/erc/permissions`, starts the session and opens `next` (ERC paths only).
- **Permissions.** Every page and action checks a permission key (`src/lib/permissions.ts`, documented in `docs/erc-roles-permissions.json`), not the role name. Users get exactly the list HRX sends.
- **Staying in sync.** Every `HRX_RECHECK_SECONDS` (default 300) ERC re-reads the user's role and permissions from `GET /api/v1/erc/permissions`; 401/403 there ends the ERC session. Signing out also revokes the HRX token (`POST /api/v1/erc/logout`).
- **Admin** shows `GET /api/v1/integrations/erc-users` as HRX returns it each time it opens. `active: false` shows as Disabled; that person cannot sign in.
- **Employees.** Directory, Meetings, History, Feedback, Dashboard and Analytics read `GET /api/v1/erc/employees` with the signed-in person's HRX token each time they open, so ERC only receives employees that person may see in HRX. Nothing is stored. If HRX is unreachable the page says so.
- **No local sign-in.** Only HRX accounts can sign in; there is no setup page and no break-glass password.
- HRX accepts requests only from **allowlisted source IPs**. On Vercel that needs a fixed outbound IP (Vercel Static IPs) on the HRX allowlist; otherwise HRX answers 403 and the app says so.

### Attachments (Cloudinary)

Attachments appear in the app only when the three `CLOUDINARY_*` variables are set; otherwise the attach buttons are hidden and nothing else changes. The file details are saved in HRX.

- Where: meeting records, closing a follow-up (proof), and manager feedback (recorded voice notes are kept as audio).
- Files: PDF, Word, Excel, PNG/JPG, MP3/M4A/WAV/WebM/OGG, up to 25 MB each, 5 per save.
- Storage: the browser uploads straight to Cloudinary with a short-lived signature from the server, into the `erc` folder as **private** files (no public URL). On save the server looks each file up in Cloudinary to confirm its real type and size before linking it.
- Opening: `/api/attachments/[id]` checks the viewer's permissions (`erc.attachments.view_all`: all; feedback permissions: their own team's feedback only) and redirects to a Cloudinary link that expires after 5 minutes.

### Scripts

| Script | Description |
| --- | --- |
| `npm run dev` | Next.js dev server |
| `npm run build` / `start` | Production build & serve |
| `npm run lint` | ESLint |

## AI

All AI runs on the server (`src/lib/ai-server.ts`); the key never reaches the browser.

| Feature | Where | With `OPENAI_API_KEY` | Without |
| --- | --- | --- | --- |
| Meeting assist: summary, risks, positives, suggested follow-ups | New meeting → Analyse notes with AI | OpenAI, strict JSON schema | Local engine, same shape |
| Organise feedback into strengths / development / concerns / recommendations | Feedback → Organise with AI, and on submit | OpenAI | Local engine |
| Management insights for the selected meetings | Analytics | OpenAI (most recent 300 meetings, notes clipped) | Local keyword engine |
| Voice-note transcription | Feedback → Record voice note → Transcribe | OpenAI transcription | Not available: the manager types the transcript |

- Every result shows which engine produced it (the model name, or “Local engine”).
- If OpenAI fails (network, quota), the local engine answers and the screen says so.
- The ER specialist decides what is kept: an AI summary is saved only when accepted, and suggested follow-ups are added one by one.

## Conventions

- Types and interfaces live under `src/types/`
- Page-specific UI lives in a `components/` folder next to that page
- Server mutations go through `src/app/actions/*`
- HRX reads and writes go through `src/repositories/*`
- Prefer `fetch` for client REST where applicable; this app mostly uses server components + server actions
