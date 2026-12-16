# Run Mad Kebab loyalty

1. Install Node.js 20 and create a free database at https://neon.tech
2. In this folder: `npm install`
3. Copy `.env.example` to `.env`. Fill DATABASE_URL, DIRECT_URL, AUTH_SECRET (any long random text), SEED_ADMIN_EMAIL, SEED_ADMIN_PASSWORD.
4. `npx prisma migrate dev --name member_qr`
5. `npm run db:seed` (first time only)
6. `npm run dev`, then open http://localhost:3000/login
7. Customer registration: http://localhost:3000/r/mad-kebab

## Test
Register a customer, open "Open my member QR & rewards". In Dashboard > Front desk, find them by email,
enter 100 and save. The customer page now shows the 50% reward. Find them again, tick "Use", enter 300:
they pay 200 (50% off the first 200 zł).

## Change the rule
Edit `src/lib/spend-reward.ts` (target, days, percent, max bill, validity).
