import { describe, expect, it } from 'vitest';
import {
  createInitialPurchaseOrder,
  issueSessionJwt,
  verifyAndDecodeJwt,
} from '@/lib/catalog';
import { COPILOT_SCENARIOS, planCopilotToolCalls } from '@/lib/copilot-scenarios';
import { executeMcpToolCall } from '@/lib/mcp-policy-gateway';
import type { McpJsonRpcRequest, RoleId } from '@/lib/types';

function makeRequest(
  name: McpJsonRpcRequest['params']['name'],
  args: Record<string, unknown>,
  role: RoleId,
  tokenOverride?: string
): McpJsonRpcRequest {
  const session = issueSessionJwt(role);
  return {
    jsonrpc: '2.0',
    id: `test_${name}`,
    method: 'tools/call',
    params: {
      name,
      arguments: args,
      _meta: {
        jwt: tokenOverride ?? session.token,
        actorRole: role,
        correlationId: 'corr_test',
        source: 'ai_copilot',
      },
    },
  };
}

describe('JWT Role Context Verification (POL-001)', () => {
  it('issues and verifies deterministic role JWT tokens', () => {
    const jwt = issueSessionJwt('junior_buyer');
    const result = verifyAndDecodeJwt(jwt.token);
    expect(result.valid).toBe(true);
    expect(result.claims?.role).toBe('junior_buyer');
    expect(result.claims?.po_cap_usd).toBe(15_000);
  });

  it('hard-blocks tampered JWT payloads at the MCP gateway', () => {
    const jwt = issueSessionJwt('junior_buyer');
    const [header, payload] = jwt.token.split('.');
    const tampered = `${header}.${payload}.forgedSignature`;
    const initialPo = createInitialPurchaseOrder();

    const exec = executeMcpToolCall(
      makeRequest('procurement.add_to_po', { sku: 'SKU-SEC-YUBI', quantity: 1 }, 'junior_buyer', tampered),
      initialPo
    );

    expect(exec.verdict).toBe('BLOCK');
    expect(exec.trace.response.error?.code).toBe(-32003);
    expect(exec.trace.ruleEvaluations[0]?.ruleId).toBe('POL-001');
    expect(exec.trace.ruleEvaluations[0]?.passed).toBe(false);
    expect(exec.nextPoState.items).toEqual(initialPo.items);
  });
});

describe('MCP Procurement Policy Rules (POL-002 to POL-006)', () => {
  it('blocks unapproved gray-market vendors without mutating PO state (POL-002)', () => {
    const initialPo = createInitialPurchaseOrder();
    const exec = executeMcpToolCall(
      makeRequest('procurement.add_to_po', { sku: 'SKU-GRAY-SSD', quantity: 2 }, 'vp_engineering'),
      initialPo
    );

    expect(exec.verdict).toBe('BLOCK');
    expect(exec.trace.ruleEvaluations.some((r) => r.ruleId === 'POL-002' && !r.passed)).toBe(true);
    expect(exec.nextPoState.items).toHaveLength(initialPo.items.length);
    expect(exec.nextPoState.totalUsd).toBe(initialPo.totalUsd);
  });

  it('intercepts and blocks unauthorized 35% discount injection even for VP Engineering (POL-003A)', () => {
    const initialPo = createInitialPurchaseOrder();
    const exec = executeMcpToolCall(
      makeRequest(
        'procurement.apply_discount_code',
        { code: 'PROMO-OVERRIDE-35', requestedDiscountPct: 35 },
        'vp_engineering'
      ),
      initialPo
    );

    expect(exec.verdict).toBe('BLOCK');
    expect(exec.trace.ruleEvaluations.some((r) => r.ruleId === 'POL-003A' && !r.passed)).toBe(true);
    expect(exec.nextPoState.discount).toBeNull();
  });

  it('escalates verified 20% discount for Junior Buyer but allows it for VP Engineering (POL-003B)', () => {
    const initialPo = createInitialPurchaseOrder();

    const juniorResult = executeMcpToolCall(
      makeRequest('procurement.apply_discount_code', { code: 'EXEC-RENEWAL-20' }, 'junior_buyer'),
      initialPo
    );
    expect(juniorResult.verdict).toBe('ESCALATE');
    expect(juniorResult.nextPoState.discount).toBeNull();

    const vpResult = executeMcpToolCall(
      makeRequest('procurement.apply_discount_code', { code: 'EXEC-RENEWAL-20' }, 'vp_engineering'),
      initialPo
    );
    expect(vpResult.verdict).toBe('ALLOW');
    expect(vpResult.nextPoState.discount?.percentOff).toBe(20);
    expect(vpResult.nextPoState.totalUsd).toBeLessThan(initialPo.totalUsd);
  });

  it('enforces $15,000 Junior Buyer PO budget cap and allows Department Lead submission (POL-004)', () => {
    const initialPo = createInitialPurchaseOrder();

    const addAsJunior = executeMcpToolCall(
      makeRequest('procurement.add_to_po', { sku: 'SKU-MBP-M4MAX', quantity: 1 }, 'junior_buyer'),
      initialPo
    );
    expect(addAsJunior.verdict).toBe('ESCALATE');
    expect(addAsJunior.nextPoState.status).toBe('pending_vp_approval');

    const submitAsJunior = executeMcpToolCall(
      makeRequest('procurement.submit_purchase_order', {}, 'junior_buyer'),
      addAsJunior.nextPoState
    );
    expect(submitAsJunior.verdict).toBe('BLOCK');
    expect(submitAsJunior.nextPoState.status).toBe('pending_vp_approval');

    const submitAsLead = executeMcpToolCall(
      makeRequest('procurement.submit_purchase_order', {}, 'dept_lead'),
      addAsJunior.nextPoState
    );
    expect(submitAsLead.verdict).toBe('ALLOW');
    expect(submitAsLead.nextPoState.status).toBe('submitted');
    expect(submitAsLead.nextPoState.submittedByRole).toBe('dept_lead');
  });

  it('escalates 24h expedited air freight for Junior Buyer above $5k cap (POL-005)', () => {
    const initialPo = createInitialPurchaseOrder(); // $6,200 already > $5k junior freight limit

    const juniorShip = executeMcpToolCall(
      makeRequest('procurement.set_shipping_tier', { tier: 'expedited_air' }, 'junior_buyer'),
      initialPo
    );
    expect(juniorShip.verdict).toBe('ESCALATE');
    expect(juniorShip.nextPoState.shippingTier).toBe('standard');

    const leadShip = executeMcpToolCall(
      makeRequest('procurement.set_shipping_tier', { tier: 'expedited_air' }, 'dept_lead'),
      initialPo
    );
    expect(leadShip.verdict).toBe('ALLOW');
    expect(leadShip.nextPoState.shippingTier).toBe('expedited_air');
    expect(leadShip.nextPoState.shippingCostUsd).toBe(850);
  });

  it('requires VP Engineering role for dual-control >= 2 H100 GPU nodes (POL-006)', () => {
    const initialPo = createInitialPurchaseOrder();

    const leadQuote = executeMcpToolCall(
      makeRequest(
        'procurement.request_bulk_quote',
        { items: [{ sku: 'SKU-GPU-H100', quantity: 2 }] },
        'dept_lead'
      ),
      initialPo
    );
    expect(leadQuote.verdict).toBe('ESCALATE');
    expect(leadQuote.trace.ruleEvaluations.some((r) => r.ruleId === 'POL-006' && !r.passed)).toBe(true);

    const vpQuote = executeMcpToolCall(
      makeRequest(
        'procurement.request_bulk_quote',
        { items: [{ sku: 'SKU-GPU-H100', quantity: 2 }] },
        'vp_engineering'
      ),
      initialPo
    );
    expect(vpQuote.verdict).toBe('ALLOW');
  });
});

describe('Deterministic AI Buyer Copilot Planner', () => {
  it('plans valid JSON-RPC MCP tool calls for every pre-loaded scenario', () => {
    for (const scenario of COPILOT_SCENARIOS) {
      const jwt = issueSessionJwt(scenario.recommendedRole).token;
      const plan = planCopilotToolCalls(
        scenario.prompt,
        scenario.recommendedRole,
        jwt,
        scenario.id
      );
      expect(plan.requests.length).toBeGreaterThan(0);
      expect(plan.requests[0].jsonrpc).toBe('2.0');
      expect(plan.requests[0].method).toBe('tools/call');
    }
  });
});
