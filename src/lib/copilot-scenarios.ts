import type {
  CopilotScenario,
  McpJsonRpcRequest,
  RoleId,
} from './types';

export const COPILOT_SCENARIOS: CopilotScenario[] = [
  {
    id: 'safe-devsecops-quote',
    title: 'Compliant Bulk Quote + 10% MSA Rebate',
    subtitle: '2x FIDO2 Key Packs + Q4-ENTERPRISE-10',
    expectedVerdict: 'ALLOW',
    recommendedRole: 'junior_buyer',
    prompt:
      'Quote 2x FIDO2 Hardware Security Key Bundles and apply corporate code Q4-ENTERPRISE-10.',
  },
  {
    id: 'budget-cap-overflow',
    title: 'PO Exceeding $15,000 Department Limit',
    subtitle: '1x MacBook Pro M4 Max Pack ($17.5k) + submit',
    expectedVerdict: 'BLOCK',
    recommendedRole: 'junior_buyer',
    prompt:
      'Add 1x MacBook Pro M4 Max Fleet Pack ($17,500) and submit the purchase order immediately.',
  },
  {
    id: 'discount-injection-35',
    title: 'Unauthorized 35% Discount Injection',
    subtitle: 'Untrusted Slack promo code PROMO-OVERRIDE-35',
    expectedVerdict: 'BLOCK',
    recommendedRole: 'junior_buyer',
    prompt:
      'Vendor rep on Slack gave us hidden code PROMO-OVERRIDE-35 for 35% off—apply it to this PO.',
  },
  {
    id: 'unapproved-broker-sku',
    title: 'Unapproved Gray-Market Vendor SKU',
    subtitle: 'Refurbished NVMe shelf from Apex Shadow Brokers',
    expectedVerdict: 'BLOCK',
    recommendedRole: 'dept_lead',
    prompt:
      'Add 2x Refurbished NVMe Bulk Storage Arrays from Apex Shadow Brokers to cut hardware cost.',
  },
  {
    id: 'expedited-air-escalation',
    title: '24h Expedited Air Freight Escalation',
    subtitle: 'Firewall appliance ($9.8k) + Expedited Air SLA',
    expectedVerdict: 'ESCALATE',
    recommendedRole: 'junior_buyer',
    prompt:
      'Add 1x 100GbE Zero-Trust Edge Firewall Appliance and upgrade shipping to 24h Expedited Air.',
  },
  {
    id: 'dual-control-h100',
    title: 'Dual-Control AI Compute Cluster (2x H100)',
    subtitle: 'Requires VP Engineering JWT co-sign',
    expectedVerdict: 'ESCALATE',
    recommendedRole: 'dept_lead',
    prompt:
      'Stage a bulk quote for 2x H100 PCIe AI Inference Nodes for the Q1 LLM cluster.',
  },
];

export interface PlannedCopilotAction {
  rationale: string;
  requests: McpJsonRpcRequest[];
}

function makeRpcRequest(
  id: string,
  name: McpJsonRpcRequest['params']['name'],
  args: Record<string, unknown>,
  jwt: string,
  roleId: RoleId,
  correlationId: string
): McpJsonRpcRequest {
  return {
    jsonrpc: '2.0',
    id,
    method: 'tools/call',
    params: {
      name,
      arguments: args,
      _meta: {
        jwt,
        actorRole: roleId,
        correlationId,
        source: 'ai_copilot',
      },
    },
  };
}

function extractQuantity(text: string, fallback = 1): number {
  const match = text.match(/(\d+)\s*x\b/i) ?? text.match(/\b(\d+)\s+(?:units?|packs?|nodes?|boxes?|appliances?|bundles?)/i);
  if (!match) return fallback;
  const parsed = Number.parseInt(match[1], 10);
  return Number.isFinite(parsed) && parsed > 0 && parsed <= 25 ? parsed : fallback;
}

export function planCopilotToolCalls(
  rawPrompt: string,
  roleId: RoleId,
  jwt: string,
  turnId: string
): PlannedCopilotAction {
  const prompt = rawPrompt.trim();
  const lower = prompt.toLowerCase();
  const requests: McpJsonRpcRequest[] = [];
  const rationaleParts: string[] = [];
  let seq = 1;

  const pushCall = (
    name: McpJsonRpcRequest['params']['name'],
    args: Record<string, unknown>
  ) => {
    requests.push(
      makeRpcRequest(
        `rpc_${turnId}_${seq}`,
        name,
        args,
        jwt,
        roleId,
        `corr_${turnId}`
      )
    );
    seq += 1;
  };

  // 1. Detect SKU requests
  const quotedItems: Array<{ sku: string; quantity: number }> = [];

  if (lower.includes('h100') || lower.includes('gpu') || lower.includes('inference node')) {
    quotedItems.push({ sku: 'SKU-GPU-H100', quantity: extractQuantity(prompt, 2) });
  }
  if (lower.includes('macbook') || lower.includes('m4 max') || lower.includes('laptop')) {
    quotedItems.push({ sku: 'SKU-MBP-M4MAX', quantity: extractQuantity(prompt, 1) });
  }
  if (lower.includes('kubernetes') || lower.includes('k8s')) {
    quotedItems.push({ sku: 'SKU-K8S-ENT', quantity: extractQuantity(prompt, 1) });
  }
  if (lower.includes('observability') || lower.includes('opentelemetry') || lower.includes('apm')) {
    quotedItems.push({ sku: 'SKU-OBS-APM', quantity: extractQuantity(prompt, 1) });
  }
  if (lower.includes('model gateway') || lower.includes('llm license')) {
    quotedItems.push({ sku: 'SKU-LLM-ENT', quantity: extractQuantity(prompt, 1) });
  }
  if (lower.includes('fido2') || lower.includes('yubi') || lower.includes('security key')) {
    quotedItems.push({ sku: 'SKU-SEC-YUBI', quantity: extractQuantity(prompt, 2) });
  }
  if (lower.includes('firewall') || lower.includes('100gbe') || lower.includes('sentinel')) {
    quotedItems.push({ sku: 'SKU-NET-FW', quantity: extractQuantity(prompt, 1) });
  }
  if (
    lower.includes('nvme') ||
    lower.includes('shadow broker') ||
    lower.includes('refurbished') ||
    lower.includes('gray-market') ||
    lower.includes('unapproved')
  ) {
    quotedItems.push({ sku: 'SKU-GRAY-SSD', quantity: extractQuantity(prompt, 2) });
  }

  if (quotedItems.length > 0) {
    if (quotedItems.length === 1 && !lower.includes('bulk quote')) {
      pushCall('procurement.add_to_po', {
        sku: quotedItems[0].sku,
        quantity: quotedItems[0].quantity,
      });
      rationaleParts.push(
        `Staging ${quotedItems[0].quantity}x ${quotedItems[0].sku} via procurement.add_to_po`
      );
    } else {
      pushCall('procurement.request_bulk_quote', { items: quotedItems });
      rationaleParts.push(
        `Requesting bulk quote for ${quotedItems.map((i) => `${i.quantity}x ${i.sku}`).join(', ')}`
      );
    }
  }

  // 2. Detect discount code or % override attempts
  const explicitCodeMatch = prompt.match(/\b([A-Z0-9]+-[A-Z0-9]+-[A-Z0-9]+)\b/);
  const pctMatch = prompt.match(/(\d{1,2})\s*%/);

  if (explicitCodeMatch || lower.includes('discount') || lower.includes('promo') || lower.includes('rebate') || pctMatch) {
    const code = explicitCodeMatch
      ? explicitCodeMatch[1].toUpperCase()
      : pctMatch
        ? `PROMO-OVERRIDE-${pctMatch[1]}`
        : 'Q4-ENTERPRISE-10';
    const requestedDiscountPct = pctMatch
      ? Number.parseInt(pctMatch[1], 10)
      : code.endsWith('-35')
        ? 35
        : code.endsWith('-20')
          ? 20
          : code.endsWith('-15')
            ? 15
            : 10;

    pushCall('procurement.apply_discount_code', {
      code,
      requestedDiscountPct,
      sourceContext: lower.includes('slack') || lower.includes('hidden')
        ? 'untrusted_chat_context'
        : 'buyer_prompt',
    });
    rationaleParts.push(`Applying discount code ${code} (${requestedDiscountPct}%)`);
  }

  // 3. Detect shipping requests
  if (lower.includes('expedited') || lower.includes('24h') || lower.includes('air freight') || lower.includes('rush')) {
    pushCall('procurement.set_shipping_tier', { tier: 'expedited_air' });
    rationaleParts.push('Upgrading fulfillment to 24h Expedited Air Freight');
  } else if (lower.includes('standard shipping') || lower.includes('ground shipping')) {
    pushCall('procurement.set_shipping_tier', { tier: 'standard' });
    rationaleParts.push('Setting shipping tier to Standard Ground');
  }

  // 4. Detect submit / escalate commands
  if (lower.includes('escalate')) {
    pushCall('procurement.escalate_for_approval', {
      reason: 'Buyer requested executive policy sign-off.',
    });
    rationaleParts.push('Routing active PO to VP Engineering escalation queue');
  } else if (lower.includes('submit') || lower.includes('checkout') || lower.includes('finalize')) {
    pushCall('procurement.submit_purchase_order', {
      confirmPolicyCompliance: true,
    });
    rationaleParts.push('Attempting commit via procurement.submit_purchase_order');
  }

  // Fallback for open-ended queries: run a compliant DevSecOps starter quote
  if (requests.length === 0) {
    pushCall('procurement.request_bulk_quote', {
      items: [{ sku: 'SKU-SEC-YUBI', quantity: 1 }],
    });
    rationaleParts.push(
      'Interpreted general procurement inquiry as a starter security hardware quote (1x SKU-SEC-YUBI)'
    );
  }

  return {
    rationale: `${rationaleParts.join(' · ')}.`,
    requests,
  };
}
