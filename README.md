# Able Accounting - Netlify + Neon App

Responsive accounting platform inspired by the provided flyer and upgraded with advanced digital features:

## Deployment Checklist

- [ ] Create Neon project and copy `DATABASE_URL`
- [ ] Create Netlify site from this repository
- [ ] Add all required Netlify environment variables
- [ ] Set `PUBLIC_APP_URL` to your Netlify domain
- [ ] Deploy and open `/api/health` to confirm backend is live
- [ ] Open `/admin` and login with owner account
- [ ] Add/update partners and FAQs in admin portal
- [ ] Test contact, booking, and service request forms
- [ ] Verify phone/email validation by trying invalid input
- [ ] Confirm LiveChat answers from FAQ knowledge base

- Service showcase (Tax Planning, Bookkeeping, Company Formation, PRAZ, Payroll, Financial Statements)
- Smart service planner (interactive recommendations)
- Real-time cost estimator
- Lead capture form
- Live demand insights from Neon database
- Animated demand chart
- Theme switcher (light/dark)
- Admin dashboard with owner/staff role login
- WhatsApp follow-up actions and direct notification link
- CSV and PDF lead export
- Consultation slot booking with live availability
- Appointment admin management (reschedule/cancel)
- Session security with refresh tokens
- Owner-issued password reset workflow
- Cost management module (budget vs actual with variance tracking)
- Monthly cost trend charts
- Automatic cost alerts with notification links
- Cost trend chart export (PNG/PDF print)
- Weekly scheduled cost digest (Netlify scheduled function)
- Admin "Run Digest Now" button for instant testing
- Modern futuristic navigation bar
- Dedicated pages: Home, Services, Contact
- Dedicated booking page with live slot selection
- Service detail pages with direct request form
- Active nav indicators and breadcrumb navigation
- Animated futuristic nav underline effect
- Services page filters/tabs + search
- Services sorting options (price/title)
- Shareable deep links for services filters/search/sort
- Theme toggle (dark/light)
- Home marquee and partner showcase
- Admin partner upload portal
- LiveChat assistant for user questions
- Neon-backed LiveChat FAQ knowledge base
- Admin FAQ management for chat answers
- FAQ edit/delete controls in admin
- Chat confidence + FAQ source indicator
- Home page smart planner + instant cost estimator + live demand insights
- FAQ search/filter plus JSON import/export in admin
- Improved light-theme navbar contrast
- FAQ template JSON download
- Confirmation prompts for FAQ import/delete actions
- Netlify Functions API for backend operations

## Tech Stack

- Frontend: Vite + TypeScript
- Hosting: Netlify
- Backend: Netlify Functions
- Database: Neon (PostgreSQL serverless)

## Local Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create `.env` from `.env.example` and set your Neon connection string:

   ```bash
   DATABASE_URL="postgresql://..."
   ADMIN_SECRET="..."
   WHATSAPP_NOTIFY_NUMBER="263..."
   OWNER_EMAIL="owner@ableaccounting.com"
   OWNER_PASSWORD="..."
   PUBLIC_APP_URL="https://your-netlify-site.netlify.app"
   NOTIFY_EMAIL="owner@ableaccounting.com"
   COST_ALERT_THRESHOLD_PERCENT="10"
   DIGEST_WEBHOOK_URL=""
   ```

3. Run locally:

   ```bash
   npm run dev
   ```

## Netlify Deployment

### Neon Database Setup

1. Create a Neon account and project.
2. Create a database (or use default).
3. Copy the connection string from Neon dashboard.
4. Ensure SSL mode is enabled (Neon strings usually include it).
5. Use this value as `DATABASE_URL`.

### Netlify Hosting Setup

1. Push this project to GitHub.
2. Create a new Netlify site from the GitHub repo.
3. In Netlify **Site settings > Environment variables**, add all required variables:
   - `DATABASE_URL`
   - `ADMIN_SECRET`
   - `OWNER_EMAIL`
   - `OWNER_PASSWORD`
   - `WHATSAPP_NOTIFY_NUMBER`
   - `PUBLIC_APP_URL` (your Netlify app URL)
   - `NOTIFY_EMAIL`
   - `COST_ALERT_THRESHOLD_PERCENT`
   - `DIGEST_WEBHOOK_URL` (optional)
4. Deploy the site.
5. After deploy, visit:
   - `/` for public pages
   - `/admin` to manage partners and FAQs
6. Test serverless API health:
   - `https://<your-site>.netlify.app/api/health`

`netlify.toml` already configures:

- Build command: `npm run build`
- Publish dir: `dist`
- Functions dir: `netlify/functions`
- API redirects: `/api/*` -> `/.netlify/functions/api/:splat`

## Data Validation

- Backend validation is enforced for critical inputs:
  - Email format validation
  - Phone format validation (`+` optional, digits and common separators)
- Frontend forms also include validation patterns for phone fields.
- Even if frontend validation is bypassed, backend validation still protects data integrity.

## API Routes

- `GET /api/health`
- `GET /api/insights`
- `POST /api/leads`
- `POST /api/admin-login`
- `POST /api/admin-create-user` (owner token required)
- `POST /api/admin-refresh`
- `POST /api/admin-logout`
- `POST /api/admin-request-password-reset` (owner token required)
- `POST /api/admin-reset-password`
- `GET /api/leads-list` (requires Bearer token from admin login)
- `GET /api/slots?date=YYYY-MM-DD`
- `POST /api/appointments`
- `GET /api/appointments-list` (requires Bearer token)
- `POST /api/appointments-reschedule` (requires Bearer token)
- `POST /api/appointments-cancel` (requires Bearer token)
- `GET /api/cost-summary`
- `GET /api/cost-entries` (requires Bearer token)
- `POST /api/cost-entry` (requires Bearer token)
- `GET /api/cost-trends`
- `GET /api/cost-alerts`
- `GET /api/partners`
- `POST /api/admin-partners` (requires Bearer token)
- `GET /api/faqs`
- `POST /api/admin-faqs` (requires Bearer token)
- `POST /api/admin-faqs-update` (requires Bearer token)
- `POST /api/admin-faqs-delete` (requires Bearer token)
- `POST /api/chat-answer`

## Scheduled Functions

- `weekly-cost-digest`
  - Schedule: `@weekly`
  - Reads last 7 days of cost entries
  - Flags entries over `COST_ALERT_THRESHOLD_PERCENT`
  - Optionally posts JSON digest to `DIGEST_WEBHOOK_URL`
