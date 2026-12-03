export const SAMPLE_MARKDOWN_BRIEF = `# Q4 Checkout Modernization & Payment Gateway Cutover Brief

Prepared by: Maya Lin (VP of Product) & David Okafor (Principal Payments Architect)
Target Launch: November 18, 2026

## 1. Executive Context & Conversion Metrics
Over the past two quarters, mobile checkout abandonment rose from 14.2% to 19.8%, driven primarily by 3DS challenge latency on our legacy gateway and lack of saved wallet tokens in European markets. Switching primary card acquiring to Stripe + Adyen dual-routing in staging reduced median authorization latency from 1,420ms to 480ms.

Stakeholders involved:
- Maya Lin (VP Product) — Executive sponsor and launch go/no-go owner
- David Okafor (Principal Architect) — Technical lead for dual-routing cutover
- Priya Nair (Head of Risk & Compliance) — PCI-DSS scope and fraud rules sign-off
- Samira Haddad (VP Customer Operations) — Support readiness and refund macro updates

## 2. Dual-Routing Cutover Plan & Rollback Guardrails
Engineering recommends a 3-stage canary rollout starting November 4:
- Stage 1: 5% US traffic routed to new tokenization pipeline for 48 hours.
- Stage 2: 25% global non-EU traffic with automated circuit breaker if decline rate spikes > 0.8%.
- Stage 3: Full 100% cutover including PSD2/SCA exemption handling in EU.

Open engineering blocker: Webhook idempotency under burst retries still shows 0.3% duplicate ledger events in load tests. David's team needs 4 engineering days to patch the Redis lock TTL before Stage 1 begins.

## 3. PCI-DSS Compliance & Fraud Threshold Trade-offs
Priya Nair flagged that retaining raw fallback card tokens for 72 hours during rollback increases our SAQ-D audit surface. Alternative is zero-retention immediate failover, which adds $18,000 in external penetration testing fees if delayed past October 25. Compliance must decide whether to accept the $18k accelerated audit fee or defer EU rollout by 3 weeks.

## 4. Customer Support Readiness & Partner Comms
Samira Haddad's operations team needs updated refund SLA scripts and live dashboard alerts for soft-declines before Stage 2. Marketing also requested 10 business days' notice before announcing Apple Pay Express Checkout to enterprise merchants.

## 5. Immediate Pre-Launch Action Decisions Needed
- Approve the $18,000 accelerated PCI penetration test budget (Priya Nair & Finance, due Friday).
- Finalize Redis webhook lock fix and publish load test sign-off (David Okafor, due Tuesday).
- Lock Stage 1 canary date and support escalation rotation (Maya Lin & Samira Haddad, due Wednesday).
`;
