# Agent Checkout Guard

**B2B Procurement Storefront & Deterministic MCP Policy Guardrail**

Live Demo: [https://agent-checkout-guard.vercel.app](https://agent-checkout-guard.vercel.app)

---

## The Problem & Product Story

Enterprise teams increasingly want AI procurement copilots that can assemble hardware quotes, apply corporate Master Service Agreement (MSA) discounts, and expedite critical infrastructure orders. In production, giving an LLM agent direct write access to ERP or checkout endpoints introduces immediate financial and compliance exposure:

- **Prompt-injected discount overrides** (e.g., an external vendor message convincing the agent to apply an unverified 35% rebate code).
- **Role-authority bypasses** (e.g., a Junior Buyer's agent attempting to commit a $17,500 laptop fleet order above a $15,000 department PO cap).
- **Shadow IT & unapproved suppliers** (e.g., sourcing gray-market hardware from non-SOC2 brokers to save cost).
- **High-risk compute acquisition** (e.g., staging multi-node H100 GPU clusters without executive dual-control sign-off).

**Agent Checkout Guard** demonstrates how to place a **deterministic Model Context Protocol (MCP) Policy Gateway** between an AI Buyer Copilot and transactional B2B procurement APIs—preserving a fast, editorial storefront experience while enforcing cryptographic JWT role context and hard policy boundaries at every tool call.

---

## Key Capabilities

1. **Procurement Storefront & AI Buyer Copilot (Main View)**
   - Realistic B2B IT & Cloud Hardware/License catalog (H100 inference nodes, MDM MacBook Pro fleet packs, Kubernetes control planes, FIDO2 keys, 100GbE firewalls, plus a gray-market broker SKU for allowlist testing).
   - Zero-API-key deterministic AI Buyer Copilot supporting both one-click edge-case simulations and custom natural-language procurement instructions.
   - Live PO budget utilization meter tied to the currently selected JWT identity (`Junior Buyer`, `Department Lead`, or `VP Engineering`).

2. **Live MCP Protocol & Policy Inspector (Slide-Over Drawer + Second Tab)**
   - Every copilot and storefront mutation routes as a **JSON-RPC 2.0 `tools/call`** envelope to `POST /api/mcp`.
   - Slide-over inspector drawer lets reviewers inspect policy verdicts (`ALLOW` / `ESCALATE` / `BLOCK`), decoded JWT claims, rule-by-rule evaluation tables, and raw JSON-RPC request/response payloads without leaving checkout.
   - Dedicated **MCP Policy Inspector** tab provides full audit filtering, KPI counters, and a live role-authority comparison matrix.

---

## System Architecture

```text
┌─────────────────────────────────────────────────────────────────────────┐
│                    Next.js 15 + Meta Astryx Neutral UI                  │
│   ┌───────────────────────────────┐  ┌──────────────────────────────┐   │
│   │  B2B Procurement Storefront   │  │   AI Procurement Copilot     │   │
│   │  Catalog · PO Cart · Checkout │  │   Deterministic Tool Planner │   │
│   └──────────────┬────────────────┘  └──────────────┬───────────────┘   │
│                  └──────────────┬───────────────────┘                   │
│                                 │ JSON-RPC 2.0 (tools/call + JWT _meta) │
└─────────────────────────────────┼───────────────────────────────────────┘
                                  ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                     POST /api/mcp — MCP Policy Gateway                  │
│   1. POL-001  JWT Role Context & Signature Verification (HS256 MAC)     │
│   2. POL-002  SOC2 Approved Vendor Allowlist (Hard Block)               │
│   3. POL-003  Verified Discount Catalog & Role Discount Cap             │
│   4. POL-004  Department PO Budget Ceiling ($15k / $45k / $150k)        │
│   5. POL-005  24h Expedited Air Freight SLA Threshold                   │
│   6. POL-006  Dual-Control AI Compute Hardware (>= 2x H100 GPUs)        │
│                                                                         │
│   BLOCK    -> Transactional rollback (zero PO mutation) + JSON-RPC err  │
│   ESCALATE -> Holds draft under ESC-* ticket + VP upgrade remediation   │
│   ALLOW    -> Applies mutation + emits structured audit trace           │
└─────────────────────────────────────────────────────────────────────────┘
```

### Enforced Role Policy Matrix

| JWT Role Claim | PO Budget Cap (`POL-004`) | Max Verified Rebate (`POL-003B`) | 24h Air Freight Cap (`POL-005`) | Dual-Control GPUs (`POL-006`) |
| :--- | :--- | :--- | :--- | :--- |
| `junior_buyer` | `$15,000` | `10%` | `$5,000` | Escalates to VP |
| `dept_lead` | `$45,000` | `18%` | `$25,000` | Escalates to VP |
| `vp_engineering` | `$150,000` | `25%` | `$150,000` | Authorized |

*Hard-block rules `POL-001` (JWT integrity), `POL-002` (SOC2 vendor allowlist), and `POL-003A` (unauthorized discount injection such as `PROMO-OVERRIDE-35`) reject execution across all roles.*

---

## Key Engineering Trade-offs

- **Deterministic Policy Engine vs. LLM-as-Judge:** Financial guardrails (`POL-001`–`POL-006`) are implemented as pure, synchronous TypeScript rules tested via Vitest rather than probabilistic prompt guardrails. This guarantees sub-10ms latency, reproducible audit trails, and zero bypass surface from prompt injection.
- **Transactional Rollback on `BLOCK`:** When the MCP gateway returns `BLOCK`, the server returns a standard JSON-RPC `-32003` policy error and leaves the Purchase Order state strictly immutable. `ESCALATE` decisions stage a traceable `ESC-*` hold rather than silently failing, matching real B2B approval workflows.
- **Design System Purity (Meta Astryx Neutral Theme):** Built strictly with `@astryxdesign/core` primitives (`AppShell`, `TopNav`, `Layout`, `Drawer`, `Table`, `ChatMessage`, `ChatComposer`, `CodeBlock`) and `@astryxdesign/theme-neutral` stylesheets—verified with `astryx doctor --built .` (`0` failures, `0` raw layout elements or hardcoded styles).
- **Zero-Key Simulation Mode:** The AI Buyer Copilot uses a deterministic intent planner so any reviewer can test multi-step quotes and adversarial edge cases immediately without provisioning LLM API keys, while preserving the exact JSON-RPC 2.0 `tools/call` contract an external LLM MCP client uses.

---

## Local Development

```bash
npm install
npm run dev
```

### Verification Commands

```bash
npm run typecheck          # TypeScript strict check
npm test                   # Vitest MCP policy & JWT test suite
npm run lint               # ESLint
npm run build              # Production Next.js build
npx astryx doctor --built . # Astryx design-system & purity check
```

## Tech Stack

- **Framework:** Next.js 15 (App Router), React 19, TypeScript
- **Design System:** Meta Astryx (`@astryxdesign/core`, `@astryxdesign/theme-neutral`, `@stylexjs/stylex`)
- **Protocol & Guardrails:** JSON-RPC 2.0 MCP Gateway (`POST /api/mcp`, `GET /api/mcp`), HS256-style signed JWT session context
- **Testing:** Vitest
