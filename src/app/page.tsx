"use client";

import Script from "next/script";
import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import styles from "./page.module.css";

declare global {
  interface Window {
    TYRO?: {
      IClientWithUI: new (
        apiKey: string,
        posProductInfo: PosProductInfo,
      ) => TyroIClientWithUI;
    };
  }
}

type TyroStatus = "inProgress" | "success" | "failure";

type PosProductInfo = {
  posProductVendor: string;
  posProductName: string;
  posProductVersion: string;
  siteReference: string;
};

type PairingResponse = {
  status: TyroStatus;
  message?: string;
  integrationKey?: string;
};

type ReceiptPayload = {
  merchantReceipt?: string;
  [key: string]: unknown;
};

type TransactionResponse = {
  result?: string;
  transactionReference?: string;
  customerErrorMessage?: string;
  customerReceipt?: string;
  cardType?: string;
  transactionId?: string;
  authorisationCode?: string;
  issuerActionCode?: string;
  [key: string]: unknown;
};

type TransactionResult = TransactionResponse & { merchantReceipt?: string };

type PurchaseRequest = {
  amount: string;
  integratedReceipt: boolean;
  enableSurcharge: boolean;
  cashout?: string;
  transactionId?: string;
  healthpointTransactionId?: string;
  mid?: string;
  tid?: string;
  integrationKey?: string;
};

type RefundRequest = {
  amount: string;
  integratedReceipt: boolean;
  transactionId?: string;
  mid?: string;
  tid?: string;
  integrationKey?: string;
};

type TyroIClientWithUI = {
  pairTerminal: (
    mid: string,
    tid: string,
    callback: (response: PairingResponse) => void,
  ) => void;
  initiatePurchase: (
    params: PurchaseRequest,
    callbacks: {
      receiptCallback: (receipt: ReceiptPayload) => void;
      transactionCompleteCallback: (response: TransactionResponse) => void;
    },
  ) => void;
  initiateRefund: (
    params: RefundRequest,
    callbacks: {
      receiptCallback: (receipt: ReceiptPayload) => void;
      transactionCompleteCallback: (response: TransactionResponse) => void;
    },
  ) => void;
};

type LogEntry = {
  ts: string;
  type: "info" | "success" | "error";
  message: string;
  payload?: unknown;
};

const TYRO_LIBRARY_URL = "https://iclientsimulator.test.tyro.com/iclient-with-ui-v1.js";
const TYRO_CONFIGURATION_URL = "https://iclientsimulator.test.tyro.com/configuration.html";
const TYRO_LOGS_URL = "https://iclientsimulator.test.tyro.com/logs.html";

const PURCHASE_AMOUNTS = [
  { value: "10000", label: "$100.00 — Approved · EFTPOS · cheque + PIN" },
  { value: "10250", label: "$102.50 — Approved · Visa · swipe + PIN" },
  { value: "10001", label: "$100.01 — Declined · EFTPOS · cheque + PIN" },
  { value: "10100", label: "$101.00 — Approved · EFTPOS · savings + PIN" },
  { value: "10101", label: "$101.01 — Declined · EFTPOS · savings + PIN" },
  { value: "10200", label: "$102.00 — Approved · Visa · credit + PIN" },
  { value: "10201", label: "$102.01 — Declined · Visa · credit + PIN" },
  { value: "10208", label: "$102.08 — Approved · Visa · credit + signature" },
  { value: "10300", label: "$103.00 — Approved · Mastercard · swipe + PIN" },
  { value: "10301", label: "$103.01 — Declined · Mastercard · swipe + PIN" },
  { value: "10308", label: "$103.08 — Approved · Mastercard · signature" },
  { value: "10400", label: "$104.00 — Approved · AMEX · swipe + PIN" },
  { value: "10401", label: "$104.01 — Declined · AMEX · swipe + PIN" },
  { value: "10408", label: "$104.08 — Approved · AMEX · signature" },
];

const CASHOUT_AMOUNTS = [
  { value: "", label: "No Cashout" },
  { value: "1000", label: "$10.00" },
  { value: "2000", label: "$20.00" },
  { value: "3000", label: "$30.00" },
];

const centsOnly = /^\d+$/;

function nowLabel() {
  return new Date().toLocaleTimeString();
}

export default function Home() {
  const iclientRef = useRef<TyroIClientWithUI | null>(null);

  const [scriptLoaded, setScriptLoaded] = useState(false);
  const [clientInitialized, setClientInitialized] = useState(false);
  const [apiKey, setApiKey] = useState(process.env.NEXT_PUBLIC_TYRO_API_KEY ?? "");
  const [siteReference, setSiteReference] = useState("demo-site-001");

  const [pairingVisible, setPairingVisible] = useState(false);
  const [showTyroLogs, setShowTyroLogs] = useState(false);
  const [iframePaired, setIframePaired] = useState(false);

  const [mid, setMid] = useState("");
  const [tid, setTid] = useState("");
  const [integrationKey, setIntegrationKey] = useState("");

  const [purchaseAmount, setPurchaseAmount] = useState("10000");
  const [purchaseCashout, setPurchaseCashout] = useState("");
  const [purchaseIntegratedReceipt, setPurchaseIntegratedReceipt] = useState(false);
  const [purchaseEnableSurcharge, setPurchaseEnableSurcharge] = useState(true);
  const [purchaseTransactionId, setPurchaseTransactionId] = useState("");
  const [purchaseUseCredentials, setPurchaseUseCredentials] = useState(false);

  const [refundAmount, setRefundAmount] = useState("10000");
  const [refundTransactionId, setRefundTransactionId] = useState("");
  useEffect(() => { setRefundTransactionId(crypto.randomUUID()); }, []);
  const [refundIntegratedReceipt, setRefundIntegratedReceipt] = useState(false);
  const [refundUseCredentials, setRefundUseCredentials] = useState(false);

  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [transactionResult, setTransactionResult] = useState<TransactionResult | null>(null);

  const addLog = useCallback((type: LogEntry["type"], message: string, payload?: unknown) => {
    setLogs((prev) => [{ ts: nowLabel(), type, message, payload }, ...prev].slice(0, 100));
  }, []);

  useEffect(() => {
    if (!scriptLoaded || !apiKey.trim() || !window.TYRO?.IClientWithUI) return;
    const productInfo: PosProductInfo = {
      posProductVendor: "Tyro Demo Co",
      posProductName: "Tyro iClient Next.js Demo",
      posProductVersion: "1.0.0",
      siteReference: siteReference.trim() || "demo-site-001",
    };
    iclientRef.current = new window.TYRO.IClientWithUI(apiKey.trim(), productInfo);
    setClientInitialized(true);
    addLog("success", "Tyro iClientWithUI initialized.", productInfo);
  }, [scriptLoaded, apiKey, siteReference, addLog]);

  function ensureClient() {
    if (!iclientRef.current) {
      addLog("error", "iClient is not initialized yet — wait for the script to load and ensure the API key is set.");
      return null;
    }
    return iclientRef.current;
  }

  function validateCredentialsIfNeeded(enabled: boolean) {
    if (!enabled) {
      return true;
    }

    if (!mid.trim() || !tid.trim() || !integrationKey.trim()) {
      addLog(
        "error",
        "MID, TID, and Integration Key are all required when explicit credentials are enabled.",
      );
      return false;
    }

    return true;
  }

  function pairHeadless(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const client = ensureClient();
    if (!client) {
      return;
    }

    if (!mid.trim() || !tid.trim()) {
      addLog("error", "MID and TID are required for headless pairing.");
      return;
    }

    addLog("info", "Starting headless pairing request.", { mid: mid.trim(), tid: tid.trim() });

    client.pairTerminal(mid.trim(), tid.trim(), (response) => {
      if (response.status === "success") {
        if (response.integrationKey) {
          setIntegrationKey(response.integrationKey);
        }
        addLog("success", response.message || "Pairing successful.", response);
        return;
      }

      if (response.status === "failure") {
        addLog("error", response.message || "Pairing failed.", response);
        return;
      }

      addLog("info", response.message || "Pairing in progress...", response);
    });
  }

  function makeCallbacks(tag: "purchase" | "refund") {
    return {
      receiptCallback: (receipt: ReceiptPayload) => {
        addLog("info", `${tag}: receipt callback`, receipt);
        setTransactionResult((prev) => ({ ...prev, merchantReceipt: receipt.merchantReceipt }));
      },
      transactionCompleteCallback: (response: TransactionResponse) => {
        setTransactionResult((prev) => ({ ...prev, ...response }));
        if (response.result === "APPROVED") {
          addLog("success", `${tag}: approved (${response.transactionReference ?? ""})`, response);
        } else {
          addLog("error", `${tag}: ${response.result ?? "UNKNOWN_RESULT"}`, response);
        }
      },
    };
  }

  function submitPurchase(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const client = ensureClient();
    if (!client) {
      return;
    }

    if (!centsOnly.test(purchaseAmount)) {
      addLog("error", "Purchase amount must be a positive cents string (e.g. 1000). ");
      return;
    }

    if (purchaseCashout && !centsOnly.test(purchaseCashout)) {
      addLog("error", "Cashout must be a positive cents string when provided.");
      return;
    }

    if (!validateCredentialsIfNeeded(purchaseUseCredentials)) {
      return;
    }

    const request: PurchaseRequest = {
      amount: purchaseAmount,
      integratedReceipt: purchaseIntegratedReceipt,
      enableSurcharge: purchaseEnableSurcharge,
    };

    if (purchaseCashout) {
      request.cashout = purchaseCashout;
    }
    if (purchaseTransactionId.trim()) {
      request.transactionId = purchaseTransactionId.trim();
    }
    if (purchaseUseCredentials) {
      request.mid = mid.trim();
      request.tid = tid.trim();
      request.integrationKey = integrationKey.trim();
    }

    setTransactionResult(null);
    addLog("info", "Sending purchase request.", request);
    client.initiatePurchase(request, makeCallbacks("purchase"));
  }

  function submitRefund(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const client = ensureClient();
    if (!client) {
      return;
    }

    if (!centsOnly.test(refundAmount)) {
      addLog("error", "Refund amount must be a positive cents string (e.g. 1000). ");
      return;
    }

    if (!validateCredentialsIfNeeded(refundUseCredentials)) {
      return;
    }

    const request: RefundRequest = {
      amount: refundAmount,
      integratedReceipt: refundIntegratedReceipt,
      transactionId: refundTransactionId.trim() || undefined,
    };

    if (refundUseCredentials) {
      request.mid = mid.trim();
      request.tid = tid.trim();
      request.integrationKey = integrationKey.trim();
    }

    setTransactionResult(null);
    addLog("info", "Sending refund request.", request);
    client.initiateRefund(request, makeCallbacks("refund"));
  }

  return (
    <div className={styles.page}>
      <Script
        src={TYRO_LIBRARY_URL}
        strategy="afterInteractive"
        onLoad={() => {
          setScriptLoaded(true);
          addLog("success", "Tyro iClient script loaded.");
        }}
        onError={() => {
          addLog("error", "Failed to load Tyro iClient script.");
        }}
      />

      <main className={styles.main}>
        <section className={styles.hero}>
          <p className={styles.kicker}>Tyro iClient Integration</p>
          <h1>Next.js Sandbox for Pairing, Purchase, and Refund</h1>
          <p>
            Uses Tyro simulator endpoints for fast integration testing. Keep this in a single tab during
            pairing because the iFrame configuration flow is tab-scoped.
          </p>
        </section>

        <section className={styles.card}>
          <h2>1) iClient Setup</h2>
          <div className={styles.grid2}>
            <label>
              API Key
              <input
                value={apiKey}
                onChange={(event) => setApiKey(event.target.value)}
                placeholder="Paste Tyro API key"
              />
            </label>
            <label>
              Site Reference
              <input
                value={siteReference}
                onChange={(event) => setSiteReference(event.target.value)}
                placeholder="customer-id-or-address"
              />
            </label>
          </div>
          <div className={styles.row}>
            <span className={styles.status}>
              Script: {scriptLoaded ? "loaded" : "loading..."} | API key: {apiKey ? "set" : "missing"} | iClient: {clientInitialized ? "ready" : "waiting..."}
            </span>
          </div>
          <p className={styles.hint}>
            Tip: add <code>NEXT_PUBLIC_TYRO_API_KEY</code> in <code>.env.local</code> to prefill the API key.
          </p>
        </section>

        <section className={styles.card}>
          <div className={styles.rowSpace}>
            <h2>2) Pairing</h2>
            <span className={integrationKey || iframePaired ? styles.badgePaired : styles.badgeUnpaired}>
              {integrationKey
                ? `Paired (headless) — MID ${mid || "?"} / TID ${tid || "?"}`
                : iframePaired
                  ? "Paired (iFrame)"
                  : "Not paired"}
            </span>
          </div>
          <div className={styles.row}>
            <button type="button" onClick={() => setPairingVisible((prev) => !prev)}>
              {pairingVisible ? "Hide" : "Show"} Embedded Pairing iFrame
            </button>
            <button type="button" onClick={() => setShowTyroLogs((prev) => !prev)}>
              {showTyroLogs ? "Hide" : "Show"} Tyro Logs iFrame
            </button>
            {pairingVisible && !iframePaired && !integrationKey && (
              <button type="button" onClick={() => setIframePaired(true)}>
                Mark as Paired (iFrame)
              </button>
            )}
          </div>

          {pairingVisible ? (
            <iframe
              title="Tyro Pairing Configuration"
              src={TYRO_CONFIGURATION_URL}
              className={styles.iframe}
            />
          ) : null}

          {showTyroLogs ? <iframe title="Tyro Logs" src={TYRO_LOGS_URL} className={styles.iframe} /> : null}

          <form onSubmit={pairHeadless} className={styles.formBlock}>
            <h3>Headless Pairing API</h3>
            <div className={styles.grid3}>
              <label>
                MID
                <input value={mid} onChange={(event) => setMid(event.target.value)} placeholder="Merchant ID" />
              </label>
              <label>
                TID
                <input value={tid} onChange={(event) => setTid(event.target.value)} placeholder="Terminal ID" />
              </label>
              <label>
                Integration Key
                <input
                  value={integrationKey}
                  onChange={(event) => setIntegrationKey(event.target.value)}
                  placeholder="Filled after successful headless pairing"
                />
              </label>
            </div>
            <div className={styles.row}>
              <button type="submit">Run pairTerminal(mid, tid)</button>
            </div>
          </form>
        </section>

        <section className={styles.card}>
          <h2>3) Purchase</h2>
          <form onSubmit={submitPurchase} className={styles.formBlock}>
            <div className={styles.grid4}>
              <label>
                Amount
                <select value={purchaseAmount} onChange={(event) => setPurchaseAmount(event.target.value)}>
                  {PURCHASE_AMOUNTS.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </label>
              <label>
                Cashout
                <select value={purchaseCashout} onChange={(event) => setPurchaseCashout(event.target.value)}>
                  {CASHOUT_AMOUNTS.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </label>
              <label>
                Transaction ID
                <input
                  value={purchaseTransactionId}
                  onChange={(event) => setPurchaseTransactionId(event.target.value)}
                  placeholder="Optional custom ID"
                />
              </label>
              <label className={styles.checkboxLabel}>
                <input
                  type="checkbox"
                  checked={purchaseUseCredentials}
                  onChange={(event) => setPurchaseUseCredentials(event.target.checked)}
                />
                Use MID/TID/Integration Key
              </label>
              <label className={styles.checkboxLabel}>
                <input
                  type="checkbox"
                  checked={purchaseIntegratedReceipt}
                  onChange={(event) => setPurchaseIntegratedReceipt(event.target.checked)}
                />
                Integrated Receipt
              </label>
              <label className={styles.checkboxLabel}>
                <input
                  type="checkbox"
                  checked={purchaseEnableSurcharge}
                  onChange={(event) => setPurchaseEnableSurcharge(event.target.checked)}
                />
                Enable Surcharge
              </label>
            </div>
            <p className={styles.hint}>
              Rule: keep surcharge on unless your POS has its own surcharge flow and a strict toggle to avoid
              double charging.
            </p>
            <div className={styles.row}>
              <button type="submit">Run initiatePurchase()</button>
            </div>
          </form>
        </section>

        <section className={styles.card}>
          <h2>4) Refund</h2>
          <form onSubmit={submitRefund} className={styles.formBlock}>
            <div className={styles.grid3}>
              <label>
                Amount (cents)
                <input value={refundAmount} onChange={(event) => setRefundAmount(event.target.value)} />
              </label>
              <label>
                Transaction ID
                <div className={styles.row}>
                  <input
                    value={refundTransactionId}
                    onChange={(event) => setRefundTransactionId(event.target.value)}
                    placeholder="UUID"
                  />
                  <button type="button" onClick={() => setRefundTransactionId(crypto.randomUUID())}>
                    New
                  </button>
                </div>
              </label>
              <label className={styles.checkboxLabel}>
                <input
                  type="checkbox"
                  checked={refundIntegratedReceipt}
                  onChange={(event) => setRefundIntegratedReceipt(event.target.checked)}
                />
                Integrated Receipt
              </label>
              <label className={styles.checkboxLabel}>
                <input
                  type="checkbox"
                  checked={refundUseCredentials}
                  onChange={(event) => setRefundUseCredentials(event.target.checked)}
                />
                Use MID/TID/Integration Key
              </label>
            </div>
            <p className={styles.hint}>
              Refund constraints: do not send <code>enableSurcharge</code>, do not include cashout, amount must
              already include any original surcharge.
            </p>
            <div className={styles.row}>
              <button type="submit">Run initiateRefund()</button>
            </div>
          </form>
        </section>

        {transactionResult ? (
          <section className={styles.card}>
            <h2>5) Transaction Result</h2>
            <div className={styles.grid3}>
              <div>
                <h3>Merchant Receipt</h3>
                {transactionResult.merchantReceipt ? (
                  <pre className={styles.receipt}>{transactionResult.merchantReceipt}</pre>
                ) : <p className={styles.hint}>No merchant receipt.</p>}
              </div>
              <div>
                <h3>Customer Receipt</h3>
                {transactionResult.customerReceipt ? (
                  <pre className={styles.receipt}>{transactionResult.customerReceipt}</pre>
                ) : <p className={styles.hint}>No customer receipt.</p>}
              </div>
              <div>
                <h3>Result</h3>
                <div className={styles.resultInfo}>
                  {transactionResult.result && <div>Result: <strong>{transactionResult.result}</strong></div>}
                  {transactionResult.cardType && <div>Card type: {transactionResult.cardType}</div>}
                  {transactionResult.transactionReference && <div>Trans ref: {transactionResult.transactionReference}</div>}
                  {transactionResult.transactionId && <div>Trans ID: {transactionResult.transactionId}</div>}
                  {transactionResult.authorisationCode && <div>Auth code: {transactionResult.authorisationCode}</div>}
                  {transactionResult.issuerActionCode && <div>Action code: {transactionResult.issuerActionCode}</div>}
                </div>
              </div>
            </div>
          </section>
        ) : null}

        <section className={styles.card}>
          <div className={styles.rowSpace}>
            <h2>Integration Log</h2>
            <button type="button" onClick={() => setLogs([])}>
              Clear
            </button>
          </div>
          <div className={styles.logPanel}>
            {logs.length === 0 ? <p>No events yet.</p> : null}
            {logs.map((entry, index) => (
              <article key={`${entry.ts}-${index}`} className={`${styles.logEntry} ${styles[entry.type]}`}>
                <div className={styles.logMeta}>
                  <strong>{entry.type.toUpperCase()}</strong>
                  <span>{entry.ts}</span>
                </div>
                <p>{entry.message}</p>
                {entry.payload ? <pre>{JSON.stringify(entry.payload, null, 2)}</pre> : null}
              </article>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
