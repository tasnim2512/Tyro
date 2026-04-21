# Tyro iClient Next.js Sandbox

This project is a fresh Next.js app with Tyro iClient integration for:

- Pairing (embedded iFrame + headless `pairTerminal`)
- Purchase (`initiatePurchase`)
- Refund (`initiateRefund`)
- Live callback/event logging in the browser

The app uses Tyro simulator endpoints:

- Library: `https://iclientsimulator.test.tyro.com/iclient-with-ui-v1.js`
- Pairing iFrame: `https://iclientsimulator.test.tyro.com/configuration.html`
- Logs iFrame: `https://iclientsimulator.test.tyro.com/logs.html`

## Run Locally

1. Install dependencies (already done if scaffolded with `create-next-app`):

```bash
npm install
```

2. Create env file:

```bash
cp .env.example .env.local
```

3. Add your Tyro API key to `.env.local` (optional but recommended):

```bash
NEXT_PUBLIC_TYRO_API_KEY=your_key_here
```

4. Start dev server:

```bash
npm run dev
```

5. Open `http://localhost:3000`

## How To Test

1. In **iClient Setup**, set API key and click **Initialize iClient**.
2. In **Pairing**:
   - Preferred: open the embedded pairing iFrame and complete pairing in the same tab.
   - Headless: provide MID/TID and run `pairTerminal`; copy/store returned `integrationKey`.
3. In **Purchase**, submit an amount in cents (`1000` = $10.00). Optionally add cashout.
4. In **Refund**, submit refund amount in cents.
5. Observe callback payloads in **Integration Log**.

## Important Tyro Rules Implemented

- Purchase sends `enableSurcharge` and defaults it to `true`.
- Refund does not send `enableSurcharge`.
- Refund does not send cashout.
- Optional explicit `mid`, `tid`, `integrationKey` are supported for headless pairing/multi-merchant flows.

## Notes

- Keep the pairing/config flow in one browser tab.
- This project is for integration testing with Tyro simulator endpoints, not production endpoints.
