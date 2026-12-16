# Mad Kebab – Scan2Loyalty (Bydgoszcz)

## How it works (simple)
1. **Owner creates offers** in *Dashboard → Offers* (e.g. "Welcome 10% off", "Regular guest 20% off"). One offer is marked **WELCOME OFFER** – every new customer gets it automatically.
2. **Customer scans the restaurant QR code** (`/r/mad-kebab`), fills in the form and instantly sees their coupon (big % + QR code). They can screenshot it or open it from the link sent by email/SMS.
3. **At the till, staff open *Dashboard → Front desk* on a phone/tablet**, tap **📷 Scan QR code**, scan the customer's coupon, type the **bill total** → the screen shows *Discount X zł → customer pays Y zł* → tap **Redeem**. A coupon works only once; the visit and loyalty points are recorded automatically.
4. **Regulars:** *Offers → Give an offer to a customer* sends a 20% coupon (or any offer) to a customer's account.

Roles: **Owner/Admin** create & switch offers · **Manager** can also give offers & void coupons · **Staff** only use the Front desk (add staff in *Team*).

> Camera scanning needs **HTTPS** (works on `localhost` and on your deployed site, e.g. Vercel). Over plain `http://192.168…` the browser blocks the camera – staff can still type the code.

---

# Technical notes

One QR scan → customer registration → instant welcome coupon → automated retention (feedback, reminders, birthdays, loyalty points, referrals, campaigns).
Stack: Next.js 14 (App Router) · TypeScript · Tailwind · Prisma · Neon PostgreSQL · Resend · Twilio · Inngest.

## 1. Requirements
- Node.js 18.18+ (20 recommended) and npm
- A free [Neon](https://neon.tech) PostgreSQL project
- (Optional for real sending) Resend and Twilio accounts. **Without them, emails/SMS are printed in the server console** so you can develop and test end-to-end.

## 2. Setup
```bash
unzip scan2loyalty.zip && cd scan2loyalty
npm install
cp .env.example .env          # then edit .env (see below)
```
Edit `.env`:
| Variable | What to put |
|---|---|
| `DATABASE_URL` | Neon **pooled** connection string (host contains `-pooler`) |
| `DIRECT_URL` | Neon **direct** connection string (used for migrations) |
| `AUTH_SECRET` | `openssl rand -base64 32` |
| `APP_URL` | `http://localhost:3000` locally, your real domain in production |
| `RESEND_API_KEY`, `EMAIL_FROM` | optional – real email (verify your sending domain in Resend) |
| `TWILIO_*` | optional – real SMS/WhatsApp (`TWILIO_CHANNEL=sms` or `whatsapp`) |
| `INNGEST_EVENT_KEY`, `INNGEST_SIGNING_KEY` | production only (Inngest Cloud) |
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` | the first owner login created by the seed |

Create the database schema and demo data:
```bash
npx prisma migrate dev --name init   # creates prisma/migrations/ and applies it (commit that folder)
npm run db:seed                      # demo restaurant, QR code "mad-kebab", reward tiers, owner login
```

## 3. Run (two terminals)
```bash
npm run dev          # terminal 1 → http://localhost:3000
npm run inngest      # terminal 2 → Inngest dev server UI at http://localhost:8288 (runs the background jobs)
```
Log in at http://localhost:3000/login with the seeded owner. The customer registration page is `http://localhost:3000/r/mad-kebab`.

## 4. Try it end-to-end (verification checklist)
1. **Register** at `/r/mad-kebab` (tick both consents). You land on the coupon card (`/c/WLC-…`). The welcome message appears in the terminal running `npm run dev` (or your inbox/phone if providers are configured).
2. **Duplicate protection:** register again with the same email/phone → you get the privacy-safe "already registered" page, no second customer.
3. **Front desk → Redeem:** scan or type the code, enter a bill (e.g. 100 zł) → 10% off, customer pays 90 zł, visit recorded, **90 points** added (see the customer's ledger). Redeem the same code again → rejected.
4. **Feedback:** the customer gets a feedback message `feedbackDelayHours` after the visit (set it to 0 in *Automations → Timing* to see it within 5 minutes). Open the `/f/…` link, submit a rating → appears in *Feedback*.
5. **Reminder:** register a second customer, don't redeem → after `reminderDelayDays` the reminder is sent only if the welcome coupon is still unused (set to 0 to test).
6. **Referral:** open a customer's profile link (`/me/…`), copy the referral URL, register a friend through it → *Referrals* shows PENDING. Record a visit ≥ the minimum spend for the friend → both get coupons, referrer gets bonus points, status REWARDED.
7. **Campaign:** *Campaigns → New* (Monday BOGO template) → preview → *Send test* to an opted-in customer → *Schedule/send*. Only opted-in customers receive it; opted-out ones are never queued. Clicks on `{{ordering_link}}` are tracked.
8. **Birthday:** register with a date of birth a few days ahead; see the `BIRTHDAY_*` jobs in *Automations*.
9. **GDPR:** customer page → *Export data* (JSON), *Erase customer* (anonymises), `/unsubscribe/<token>` link in every message.
10. `npm test` runs unit tests (templates, phone normalisation, timezone/DST scheduling, birthday maths, CSV safety, code generation).

## 5. Deploy (Vercel + Neon + Inngest Cloud)
1. Push to GitHub, import in Vercel, add all `.env` variables (set `APP_URL` to the production URL).
2. Run `npx prisma migrate deploy` against Neon (locally with the production `DIRECT_URL`, or as a Vercel build step), then `npm run db:seed` once (change the seed password afterwards).
3. In Inngest Cloud create an app, sync `https://YOUR_DOMAIN/api/inngest`, and copy the event + signing keys into Vercel.
4. Resend: verify the domain and set `EMAIL_FROM`. Twilio: buy/approve a sender (WhatsApp needs an approved sender and templates for business-initiated messages).
5. Replace the default privacy policy text in *Settings* (have it reviewed by counsel).

## 6. Architecture notes
- **Multi-tenant isolation:** every dashboard query/action is scoped by the session's `restaurantId`; API routes by API key or session.
- **Coupon safety:** codes are 8 chars from a 32-symbol alphabet (crypto-random), rate-limited endpoints, and redemption is one *conditional atomic UPDATE* inside a Serializable transaction – two concurrent requests cannot both succeed.
- **Loyalty:** append-only `LoyaltyTransaction` ledger with `balanceAfter` and unique idempotency keys; balance is a cached projection.
- **Automations:** `ScheduledAutomation` rows (UTC `runAt`, restaurant-timezone aware) are claimed atomically by an Inngest cron every 5 min; retries with exponential back-off (5 attempts), `AutomationExecution` log per attempt, unique idempotency keys, recovery of crashed runs.
- **Consent:** current state on `Customer` (`emailConsent`/`smsConsent`) + full history in `CustomerConsent`; consent is re-checked at send time for every message and campaign delivery.
- **Categories of coupon:** `type` = mechanic (percent, fixed, free appetizer/dessert, BOGO); `source` = welcome, birthday, referral, loyalty, campaign, manual.

## 7. Known limitations (be aware before going live)
- Delivery status = "accepted by provider". Resend/Twilio delivery & bounce **webhooks are not implemented**.
- The rate limiter is in-memory (per instance); use Redis/Upstash when running multiple instances.
- Loyalty-points expiry is an approximation (expires earned rows past their date, capped at the current balance; not strict FIFO).
- A staff user belongs to the first restaurant they were added to (no restaurant switcher UI yet), and there is no password-reset flow – owners reset staff by re-adding them.
- No native POS connector: POS systems integrate through the REST endpoints in *Integrations*.
- Analytics is the Overview page (date filters, charts, CSV export); there is no separate deep-dive analytics page.
- This code was written without being able to run `prisma generate`/`next build` in the authoring sandbox. Pure logic is unit-tested; run `npm run build` and the checklist above on your machine and report any errors.
