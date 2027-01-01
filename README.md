# Britton Field

Crew companion app for **Great Britton Construction**.

Live: https://field.greatbrittongc.com

## Develop

```bash
cp .env.example .env.local
# Fill VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
npm install
npm run dev
```

Without `.env.local`, the app runs in **demo mode** (localStorage POC data, no login).

With Supabase configured, users sign in at `/login` via **email one-time code**. Access is **invite-only**: the login form will not create accounts (`shouldCreateUser: false`). New users must be invited from **Operations** (Edge Function `invite-user`). Optionally update **Authentication → Email Templates → Magic Link** using `supabase/email-template-magic-link.html` so the email shows the code and a cross-device clickable link.

## Supabase setup (version 1)

1. Create a project at [supabase.com](https://supabase.com).
2. **SQL Editor** → run `supabase/migrations/20261103000000_initial.sql`.
3. **Authentication → URL configuration**
   - Site URL: `https://field.greatbrittongc.com`
   - Redirect URLs: `https://field.greatbrittongc.com/auth/callback`, `http://localhost:5173/auth/callback`
4. **Authentication → Providers → Email**: enable magic link / OTP. Turn **Allow new users to sign up** **OFF** so only invited Auth users can request a code.
5. Copy Project URL + `anon` key into `.env.local` (and GitHub Actions secrets for production). Set `VITE_APP_URL` to the public app origin (`https://field.greatbrittongc.com` in production, `http://localhost:5173` locally).
6. **Authentication → Users**: invite people; then set `app_role` on `profiles` (`admin` | `project_manager` | `site_supervisor` | `crew`).
7. Enter **projects**, **site_contacts**, and **project_assignments** in the Table Editor (admin).

Roles and RLS match the proposal: crew see assigned jobs only; admin/PM see all; supervisors manage assigned jobs.

### Admin screens

Admins use **Admin** in the app (`/admin/projects`, `/admin/people`) to manage projects, assignments, site contacts, and invites.

**Job title** (`profiles.title`) is display-only. **App role** (`profiles.app_role`) controls permissions: `admin` | `project_manager` | `site_supervisor` | `crew`.

Invite emails need the Edge Function deployed, plus `SITE_URL` on the function. The function refuses to send an invite if `SITE_URL` is missing.

Supabase’s built-in mailer allows only **2 auth emails per hour** for the whole project. Invites and sign-in codes share that cap. For crew sign-in, set **Authentication → SMTP** to a custom provider, then raise **Authentication → Rate Limits → Emails sent**. Until then, Operations can use **Send sign-in email** on a person’s App access tab; if mail is blocked, the page shows a one-time sign-in link.

```bash
npx supabase login
npx supabase secrets set SITE_URL=https://field.greatbrittongc.com --remote=znkucrtehtyoatxfnozw
npx supabase functions deploy invite-user --remote=znkucrtehtyoatxfnozw
```

Also paste `supabase/email-template-invite.html` into **Authentication → Email Templates → Invite user**, and keep **Site URL** on the production origin. If Site URL is still `http://localhost:3000`, invite links fall back there whenever the redirect URL is missing or not allow-listed.

### Home Screen install and message alerts

iPhone notifications work after the crew member adds Britton Field to the Home Screen, opens that icon, and taps **Enable alerts** on Messages.

Apply `supabase/migrations/20261223110000_message_push.sql`, then set VAPID keys and deploy the push function. Keep the private key and webhook secret out of git.

```bash
npx supabase secrets set VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=... VAPID_SUBJECT=https://field.greatbrittongc.com MESSAGE_PUSH_SECRET=... --remote=znkucrtehtyoatxfnozw --yes
npx supabase functions deploy message-push --remote=znkucrtehtyoatxfnozw --no-verify-jwt --yes
```

Store the same webhook secret in Vault as `message_push_webhook` so a saved message can call the function.

### Job schedule (Operations)

**Operations → All Jobs → [job]** opens Schedule first. Tabs run Schedule, Crew, Team Chat, Customer, Documents, Photos, Contacts, then Details. Team Chat is internal. Customer is the customer thread, with a Visible to customer banner and a Send to Customer button. Unread counts sit on Team Chat and Customer.

**Operations → All Jobs → [job] → Schedule** builds a roadmap from the scope of work. Enter a finish date, estimate a baseline, then drag or stretch each phase. Phases can overlap. Use Roadmap or Calendar, and mark items not started, in progress, completed, on hold, or overdue.

Apply migrations `supabase/migrations/20270101120000_job_schedule_milestones.sql` and `supabase/migrations/20270101140000_schedule_window_and_categories.sql` before using the live schedule.

```bash
npx supabase functions deploy estimate-job-schedule --remote=znkucrtehtyoatxfnozw --yes
```

The estimate function uses the same `OPENAI_API_KEY` as Ask Field. If it is unavailable, the app still builds a local baseline.

### Ask Field (Operations)

**Operations → Ask Field** runs read-only LLM briefings (presets + free-text) using the same Field query surface as the MCP tools.

```bash
npx supabase functions deploy ask-field --remote=znkucrtehtyoatxfnozw --yes
npx supabase functions deploy ask-field-transcribe --remote=znkucrtehtyoatxfnozw --yes
npx supabase functions deploy ask-field-speak --remote=znkucrtehtyoatxfnozw --yes
npx supabase secrets set OPENAI_API_KEY=sk-... --remote=znkucrtehtyoatxfnozw --yes
# optional:
npx supabase secrets set OPENAI_MODEL=gpt-4o-mini --remote=znkucrtehtyoatxfnozw --yes
npx supabase secrets set OPENAI_TTS_VOICE=alloy --remote=znkucrtehtyoatxfnozw --yes
# optional persona name (default Scotty):
npx supabase secrets set ASK_FIELD_ASSISTANT_NAME=Scotty --remote=znkucrtehtyoatxfnozw --yes
```

Only Owner/Admin, General Manager, and Operations Manager can call it. The OpenAI key stays server-side.

**Voice:** Talk uses Whisper (`ask-field-transcribe`); answers can play via OpenAI TTS (`ask-field-speak`). Allow microphone permission in the browser. The assistant persona defaults to **Scotty**.

## LLM demo (MCP)

A read-only MCP server under `mcp/` lets Cursor (or other MCP clients) query live Field data.

```bash
cd mcp && npm install
```

Project config: `.cursor/mcp.json`. Reload MCP in Cursor Settings, then ask things like “What’s on hold in Field?” See `mcp/README.md`.

## Deploy

Every push to `main` builds and deploys via `.github/workflows/deploy.yml`.

Add repository secrets (or Variables) for the Vite build:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`
- `VITE_APP_URL` (`https://field.greatbrittongc.com`)

Wire them into the workflow `env` for the build step when you are ready for production auth.

- `public/CNAME` → `field.greatbrittongc.com`
- DNS: `field` CNAME → `websiteadmingbc.github.io`

## Stack

React · TypeScript · Vite · Tailwind · React Router · Lucide · Supabase
