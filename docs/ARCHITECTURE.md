# System Architecture — Verity Markets (AVT)

## Modular Monolith
Verity Markets runs as a single Next.js App Router + TypeScript deployment backed by managed PostgreSQL via Prisma ORM. Domain services stay strictly isolated in `src/modules/` and external providers in `src/integrations/`.

```text
Web Browser / Telegram Bot Webhook
        │
        ▼
Next.js App Router API Layer (Zod validation, rate limits, error envelope)
        │
        ▼
Application Services (Research Orchestrator, Telegram Adapter, Alert Service)
        │
        ▼
Domain Services (src/modules/*)
  - assets/     Asset resolver (CMC IDs, disambiguation)
  - market/     Normalised quotes, history, global metrics, cache
  - analytics/  Pure decimal.js calculations (no external I/O)
  - evidence/   EvidenceRecord creation & numeric-claim validator
  - research/   Job lifecycle & report builder
  - alerts/     Threshold + cooldown evaluation
        │
        ├──► PostgreSQL (Prisma ORM: jobs, evidence, calculations, findings, usage)
        └──► Provider Clients (src/integrations/*: CMC, Gemini, Telegram)
```

## Non-Negotiable Rules
1. Only `src/integrations/cmc/` calls CoinMarketCap.
2. Only `src/integrations/gemini/` calls Gemini.
3. `src/modules/analytics/` is pure deterministic `decimal.js` code with zero external I/O.
4. `EvidenceRecord` and `CalculationRecord` entries are created solely by backend code, never invented by Gemini.
5. Report, evidence, calculation, and finding writes run inside database transactions.
6. Webhook updates (`updateId`) and retried research jobs use idempotency keys.

## Research Job Lifecycle
`QUEUED → PLANNING → RETRIEVING → NORMALIZING → CALCULATING → VALIDATING → GENERATING_REPORT → COMPLETED`  
Any stage may terminate in `COMPLETED_WITH_GAPS` or `FAILED`.
