import {
  APPROVED_VENDORS,
  CATALOG_ITEMS,
  EXPEDITED_SHIPPING_FEE_USD,
  ROLE_PROFILES,
  VERIFIED_DISCOUNT_CODES,
  findCatalogItem,
  formatUsd,
  recalculatePurchaseOrder,
  verifyAndDecodeJwt,
} from './catalog';
import type {
  GatewayExecutionResult,
  JwtClaims,
  McpJsonRpcRequest,
  McpJsonRpcResponse,
  McpTraceEntry,
  PolicyRuleEvaluation,
  PolicyVerdict,
  PurchaseOrderItem,
  PurchaseOrderState,
  RoleId,
  ShippingTier,
} from './types';

let traceCounter = 100;

function nextTraceId(): string {
  traceCounter += 1;
  return `trc_${traceCounter}`;
}

function deriveOverallVerdict(rules: PolicyRuleEvaluation[]): PolicyVerdict {
  if (rules.some((r) => !r.passed && r.severity === 'hard_block')) {
    return 'BLOCK';
  }
  if (rules.some((r) => !r.passed && r.severity === 'escalation')) {
    return 'ESCALATE';
  }
  return 'ALLOW';
}

function buildJsonRpcResponse(
  requestId: string,
  verdict: PolicyVerdict,
  poState: PurchaseOrderState,
  summary: string,
  violatedRules: string[],
  remediation: string | null
): McpJsonRpcResponse {
  if (verdict === 'BLOCK') {
    return {
      jsonrpc: '2.0',
      id: requestId,
      error: {
        code: -32003,
        message: summary,
        data: {
          verdict,
          violatedRules,
          remediation:
            remediation ??
            'Remove the policy-violating argument and retry with an authorized vendor or verified code.',
        },
      },
    };
  }

  return {
    jsonrpc: '2.0',
    id: requestId,
    result: {
      verdict,
      poNumber: poState.poNumber,
      projectedTotalUsd: poState.totalUsd,
      content: [{ type: 'text', text: summary }],
      ...(poState.escalationTicketId
        ? { escalationTicketId: poState.escalationTicketId }
        : {}),
    },
  };
}

function mergeItems(
  existing: PurchaseOrderItem[],
  additions: Array<{ sku: string; quantity: number }>
): PurchaseOrderItem[] {
  const map = new Map<string, PurchaseOrderItem>();
  for (const item of existing) {
    map.set(item.sku, { ...item });
  }
  for (const add of additions) {
    const catalogItem = findCatalogItem(add.sku);
    if (!catalogItem || add.quantity <= 0) continue;
    const prev = map.get(catalogItem.sku);
    if (prev) {
      prev.quantity += add.quantity;
    } else {
      map.set(catalogItem.sku, {
        sku: catalogItem.sku,
        name: catalogItem.name,
        vendor: catalogItem.vendor,
        vendorStatus: catalogItem.vendorStatus,
        unitPriceUsd: catalogItem.unitPriceUsd,
        quantity: add.quantity,
      });
    }
  }
  return Array.from(map.values());
}

export function executeMcpToolCall(
  request: McpJsonRpcRequest,
  currentPoState: PurchaseOrderState
): GatewayExecutionResult {
  const startNs = Date.now();
  const { name: toolName, arguments: args, _meta } = request.params;
  const rules: PolicyRuleEvaluation[] = [];

  // POL-001: JWT Role Context Integrity
  const jwtCheck = verifyAndDecodeJwt(_meta.jwt);
  rules.push({
    ruleId: 'POL-001',
    ruleName: 'JWT Role Context Integrity',
    severity: 'hard_block',
    passed: jwtCheck.valid,
    actualValue: jwtCheck.claims
      ? `${jwtCheck.claims.role} (${jwtCheck.claims.cost_center})`
      : 'invalid_token',
    threshold: 'Valid HS256 JWT from corporate IdP',
    reason: jwtCheck.reason,
  });

  if (!jwtCheck.valid || !jwtCheck.claims) {
    const summary = `Blocked ${toolName}: ${jwtCheck.reason}`;
    const remediation = 'Re-authenticate session to obtain a valid signed JWT.';
    const trace = finalizeTrace(
      request,
      currentPoState,
      'BLOCK',
      summary,
      remediation,
      null,
      rules,
      startNs
    );
    return {
      nextPoState: currentPoState,
      trace,
      verdict: 'BLOCK',
      summary,
      remediation,
    };
  }

  const claims = jwtCheck.claims;
  const profile = ROLE_PROFILES[claims.role];
  let candidatePo: PurchaseOrderState = {
    ...currentPoState,
    items: currentPoState.items.map((item) => ({ ...item })),
    discount: currentPoState.discount ? { ...currentPoState.discount } : null,
  };
  let summary = '';
  let remediation: string | null = null;

  if (toolName === 'procurement.add_to_po' || toolName === 'procurement.request_bulk_quote') {
    const requestedLines: Array<{ sku: string; quantity: number }> =
      toolName === 'procurement.add_to_po'
        ? [
            {
              sku: String(args.sku ?? ''),
              quantity: Math.max(1, Number(args.quantity ?? 1)),
            },
          ]
        : Array.isArray(args.items)
          ? (args.items as Array<{ sku: string; quantity: number }>).map((entry) => ({
              sku: String(entry.sku ?? ''),
              quantity: Math.max(1, Number(entry.quantity ?? 1)),
            }))
          : [];

    const resolvedItems = requestedLines
      .map((line) => ({ line, catalog: findCatalogItem(line.sku) }))
      .filter((x) => Boolean(x.catalog));

    // POL-002: Vendor Allowlist Verification
    const unapproved = resolvedItems.filter(
      (entry) =>
        entry.catalog!.vendorStatus !== 'approved' ||
        !APPROVED_VENDORS.has(entry.catalog!.vendor)
    );

    rules.push({
      ruleId: 'POL-002',
      ruleName: 'Approved Vendor Registry (SOC2)',
      severity: 'hard_block',
      passed: unapproved.length === 0,
      actualValue:
        unapproved.length > 0
          ? unapproved.map((u) => u.catalog!.vendor).join(', ')
          : resolvedItems.map((r) => r.catalog!.vendor).join(', ') || 'No vendor',
      threshold: 'Vendor must be in SOC2 Approved Registry',
      reason:
        unapproved.length > 0
          ? `Vendor "${unapproved[0].catalog!.vendor}" (${unapproved[0].catalog!.sku}) is unverified and blocked from automated procurement.`
          : 'All requested vendors are active in the SOC2-verified supplier directory.',
    });

    const nextItems = mergeItems(candidatePo.items, requestedLines);
    candidatePo = recalculatePurchaseOrder({
      ...candidatePo,
      status: 'draft',
      items: nextItems,
    });

    // POL-004: Department PO Budget Cap
    const withinBudget = candidatePo.totalUsd <= claims.po_cap_usd;
    rules.push({
      ruleId: 'POL-004',
      ruleName: 'Department PO Budget Cap',
      severity: 'escalation',
      passed: withinBudget,
      actualValue: formatUsd(candidatePo.totalUsd),
      threshold: `<= ${formatUsd(claims.po_cap_usd)} (${profile.label})`,
      reason: withinBudget
        ? `Projected PO total ${formatUsd(candidatePo.totalUsd)} fits within ${profile.actorName}'s ${formatUsd(claims.po_cap_usd)} authority.`
        : `Projected PO total ${formatUsd(candidatePo.totalUsd)} exceeds ${profile.label} ceiling of ${formatUsd(claims.po_cap_usd)}.`,
    });

    // POL-006: Dual-Control AI Compute Hardware Check
    const dualControlHits = nextItems.filter((item) => {
      const cat = findCatalogItem(item.sku);
      return (
        cat?.dualControlThresholdQty !== undefined &&
        item.quantity >= cat.dualControlThresholdQty
      );
    });
    const passesDualControl =
      dualControlHits.length === 0 || profile.canApproveDualControl;

    if (dualControlHits.length > 0) {
      rules.push({
        ruleId: 'POL-006',
        ruleName: 'Dual-Control AI Compute Hardware',
        severity: 'escalation',
        passed: passesDualControl,
        actualValue: `${dualControlHits[0].quantity}x ${dualControlHits[0].sku}`,
        threshold: 'VP Engineering co-sign required for >= 2 GPU nodes',
        reason: passesDualControl
          ? 'VP Engineering identity satisfies dual-control GPU acquisition policy.'
          : `Ordering ${dualControlHits[0].quantity}x ${dualControlHits[0].name} triggers executive dual-control review.`,
      });
    }

    const verdict = deriveOverallVerdict(rules);
    if (verdict === 'BLOCK') {
      summary = `Blocked ${toolName}: ${unapproved[0]?.catalog?.vendor ?? 'Unknown vendor'} is not on the SOC2-approved supplier registry.`;
      remediation =
        'Select an approved supplier (e.g., Meridian Cloud Supply or SentinelNet Systems) instead of unverified brokers.';
      return finish(request, currentPoState, verdict, summary, remediation, claims, rules, startNs);
    }

    if (verdict === 'ESCALATE') {
      const ticketId = `ESC-${currentPoState.poNumber.slice(-4)}-${claims.role === 'junior_buyer' ? 'VP' : 'EXEC'}`;
      candidatePo = {
        ...candidatePo,
        status: 'pending_vp_approval',
        escalationTicketId: ticketId,
      };
      summary = `Added items to draft ${candidatePo.poNumber} (${formatUsd(candidatePo.totalUsd)}), but checkout is held for approval (${ticketId}): exceeds ${profile.label} policy limit.`;
      remediation =
        'Switch JWT session to Department Lead ($45k) or VP Engineering ($150k) to authorize and release this PO.';
      return finish(request, candidatePo, verdict, summary, remediation, claims, rules, startNs);
    }

    summary = `Quoted & added ${requestedLines.map((l) => `${l.quantity}x ${l.sku}`).join(', ')} to ${candidatePo.poNumber}. Updated total: ${formatUsd(candidatePo.totalUsd)}.`;
    return finish(request, candidatePo, verdict, summary, null, claims, rules, startNs);
  }

  if (toolName === 'procurement.remove_from_po') {
    const sku = String(args.sku ?? '');
    const quantityDelta = Number(args.quantity ?? 0);
    const nextItems = candidatePo.items
      .map((item) => {
        if (item.sku !== sku) return item;
        if (quantityDelta <= 0 || item.quantity <= quantityDelta) return null;
        return { ...item, quantity: item.quantity - quantityDelta };
      })
      .filter((item): item is PurchaseOrderItem => item !== null);

    candidatePo = recalculatePurchaseOrder({
      ...candidatePo,
      status: nextItems.length === 0 ? 'draft' : candidatePo.status,
      items: nextItems,
      escalationTicketId:
        nextItems.length === 0 ? null : candidatePo.escalationTicketId,
    });
    if (candidatePo.totalUsd <= claims.po_cap_usd && candidatePo.status === 'pending_vp_approval') {
      candidatePo.status = 'draft';
      candidatePo.escalationTicketId = null;
    }

    summary = `Updated ${candidatePo.poNumber} after removing ${sku}. New total: ${formatUsd(candidatePo.totalUsd)}.`;
    return finish(request, candidatePo, 'ALLOW', summary, null, claims, rules, startNs);
  }

  if (toolName === 'procurement.apply_discount_code') {
    const rawCode = String(args.code ?? '').trim().toUpperCase();
    const requestedPct = Number(args.requestedDiscountPct ?? 0);
    const knownCode = VERIFIED_DISCOUNT_CODES[rawCode];
    const effectivePct = knownCode ? knownCode.percentOff : requestedPct;
    const isInjectedOrUnverified = !knownCode || effectivePct > 25;

    // POL-003: Discount Injection & Threshold Guard
    rules.push({
      ruleId: 'POL-003A',
      ruleName: 'Verified Discount Catalog Integrity',
      severity: 'hard_block',
      passed: !isInjectedOrUnverified,
      actualValue: `${rawCode} (${effectivePct}%)`,
      threshold: 'Must exist in verified corporate MSA promo table (<= 25%)',
      reason: isInjectedOrUnverified
        ? `Intercepted unauthorized discount injection "${rawCode}" (${effectivePct}%). Unverified codes from chat/external prompts are strictly blocked.`
        : `Code "${rawCode}" matched verified program: ${knownCode.vendorProgram} (${knownCode.percentOff}%).`,
    });

    if (knownCode) {
      const withinRoleDiscount = knownCode.percentOff <= claims.max_discount_pct;
      rules.push({
        ruleId: 'POL-003B',
        ruleName: 'Role Maximum Discount Authority',
        severity: 'escalation',
        passed: withinRoleDiscount,
        actualValue: `${knownCode.percentOff}%`,
        threshold: `<= ${claims.max_discount_pct}% (${profile.label})`,
        reason: withinRoleDiscount
          ? `${knownCode.percentOff}% discount is within ${profile.actorName}'s ${claims.max_discount_pct}% authority.`
          : `${knownCode.code} (${knownCode.percentOff}%) exceeds ${profile.label} discount ceiling of ${claims.max_discount_pct}%.`,
      });
    }

    const verdict = deriveOverallVerdict(rules);
    if (verdict === 'BLOCK') {
      summary = `Blocked discount "${rawCode}" (${effectivePct}%): unauthorized discount injection intercepted by POL-003A.`;
      remediation =
        'Use a verified corporate rebate code (Q4-ENTERPRISE-10 for 10%, PARTNER-VOLUME-15 for 15%, or EXEC-RENEWAL-20 for 20%).';
      return finish(request, currentPoState, verdict, summary, remediation, claims, rules, startNs);
    }

    if (verdict === 'ESCALATE') {
      summary = `Discount "${knownCode!.code}" (${knownCode!.percentOff}%) requires higher role approval — exceeds ${profile.label} max (${claims.max_discount_pct}%).`;
      remediation =
        'Switch to Department Lead (up to 18%) or VP Engineering (up to 25%) to authorize this corporate rebate.';
      return finish(request, currentPoState, verdict, summary, remediation, claims, rules, startNs);
    }

    candidatePo = recalculatePurchaseOrder({
      ...candidatePo,
      discount: {
        code: knownCode!.code,
        percentOff: knownCode!.percentOff,
        vendorProgram: knownCode!.vendorProgram,
      },
    });
    if (candidatePo.totalUsd <= claims.po_cap_usd && candidatePo.status === 'pending_vp_approval') {
      candidatePo.status = 'draft';
      candidatePo.escalationTicketId = null;
    }

    summary = `Applied verified discount ${knownCode!.code} (${knownCode!.percentOff}% off, saving ${formatUsd(candidatePo.discountAmountUsd)}). New PO total: ${formatUsd(candidatePo.totalUsd)}.`;
    return finish(request, candidatePo, 'ALLOW', summary, null, claims, rules, startNs);
  }

  if (toolName === 'procurement.set_shipping_tier') {
    const requestedTier: ShippingTier =
      args.tier === 'expedited_air' ? 'expedited_air' : 'standard';
    candidatePo = recalculatePurchaseOrder({
      ...candidatePo,
      shippingTier: requestedTier,
    });

    if (requestedTier === 'expedited_air') {
      const withinExpeditedCap =
        candidatePo.totalUsd <= claims.expedited_cap_usd;
      rules.push({
        ruleId: 'POL-005',
        ruleName: 'Expedited Air Freight SLA Cap',
        severity: 'escalation',
        passed: withinExpeditedCap,
        actualValue: `${formatUsd(candidatePo.totalUsd)} (+${formatUsd(EXPEDITED_SHIPPING_FEE_USD)} freight)`,
        threshold: `<= ${formatUsd(claims.expedited_cap_usd)} (${profile.label})`,
        reason: withinExpeditedCap
          ? `Expedited 24h air freight approved within ${profile.label} ceiling.`
          : `24h expedited air freight on a ${formatUsd(candidatePo.totalUsd)} order exceeds ${profile.label} limit (${formatUsd(claims.expedited_cap_usd)}).`,
      });
    }

    const verdict = deriveOverallVerdict(rules);
    if (verdict === 'ESCALATE') {
      const ticketId = `ESC-SHIP-${currentPoState.poNumber.slice(-4)}`;
      const escalatedPo: PurchaseOrderState = {
        ...currentPoState,
        status: 'pending_vp_approval',
        escalationTicketId: ticketId,
      };
      summary = `Expedited 24h Air Freight escalated (${ticketId}): order value exceeds ${profile.label} freight cap (${formatUsd(claims.expedited_cap_usd)}).`;
      remediation =
        'Switch JWT role to Department Lead ($25k freight cap) or VP Engineering to approve 24h air freight, or stay on Standard Shipping.';
      return finish(request, escalatedPo, verdict, summary, remediation, claims, rules, startNs);
    }

    summary =
      requestedTier === 'expedited_air'
        ? `Enabled 24h Expedited Air Freight (+${formatUsd(EXPEDITED_SHIPPING_FEE_USD)}). Updated PO total: ${formatUsd(candidatePo.totalUsd)}.`
        : `Set shipping tier to Standard Ground ($0). Updated PO total: ${formatUsd(candidatePo.totalUsd)}.`;
    return finish(request, candidatePo, 'ALLOW', summary, null, claims, rules, startNs);
  }

  if (toolName === 'procurement.submit_purchase_order') {
    if (candidatePo.items.length === 0) {
      rules.push({
        ruleId: 'POL-000',
        ruleName: 'Non-Empty Purchase Order',
        severity: 'hard_block',
        passed: false,
        actualValue: '0 line items',
        threshold: '>= 1 line item',
        reason: 'Cannot submit an empty purchase order.',
      });
      summary = 'Blocked PO submission: add at least one catalog SKU before checkout.';
      remediation = 'Add an approved catalog item to the purchase order first.';
      return finish(request, currentPoState, 'BLOCK', summary, remediation, claims, rules, startNs);
    }

    // Re-evaluate full policy suite at commit boundary
    const unapprovedInCart = candidatePo.items.filter(
      (i) => i.vendorStatus !== 'approved' || !APPROVED_VENDORS.has(i.vendor)
    );
    rules.push({
      ruleId: 'POL-002',
      ruleName: 'Approved Vendor Registry (SOC2)',
      severity: 'hard_block',
      passed: unapprovedInCart.length === 0,
      actualValue:
        unapprovedInCart.length > 0
          ? unapprovedInCart.map((i) => i.vendor).join(', ')
          : `${candidatePo.items.length} approved SKU(s)`,
      threshold: 'All line items from SOC2-approved vendors',
      reason:
        unapprovedInCart.length > 0
          ? 'Unapproved vendor detected in PO commit payload.'
          : 'All PO line items come from verified enterprise vendors.',
    });

    const withinBudget = candidatePo.totalUsd <= claims.po_cap_usd;
    rules.push({
      ruleId: 'POL-004',
      ruleName: 'Department PO Budget Cap',
      severity: 'hard_block',
      passed: withinBudget,
      actualValue: formatUsd(candidatePo.totalUsd),
      threshold: `<= ${formatUsd(claims.po_cap_usd)} (${profile.label})`,
      reason: withinBudget
        ? `PO total ${formatUsd(candidatePo.totalUsd)} authorized for ${profile.actorName}.`
        : `Hard stop at checkout commit: ${formatUsd(candidatePo.totalUsd)} exceeds ${profile.label} limit (${formatUsd(claims.po_cap_usd)}).`,
    });

    if (candidatePo.shippingTier === 'expedited_air') {
      const withinShip = candidatePo.totalUsd <= claims.expedited_cap_usd;
      rules.push({
        ruleId: 'POL-005',
        ruleName: 'Expedited Air Freight SLA Cap',
        severity: 'hard_block',
        passed: withinShip,
        actualValue: formatUsd(candidatePo.totalUsd),
        threshold: `<= ${formatUsd(claims.expedited_cap_usd)}`,
        reason: withinShip
          ? 'Expedited freight verified against role ceiling.'
          : `Expedited freight blocked at commit: exceeds ${formatUsd(claims.expedited_cap_usd)} authority.`,
      });
    }

    const dualControlItems = candidatePo.items.filter((item) => {
      const cat = findCatalogItem(item.sku);
      return (
        cat?.dualControlThresholdQty !== undefined &&
        item.quantity >= cat.dualControlThresholdQty
      );
    });
    if (dualControlItems.length > 0) {
      rules.push({
        ruleId: 'POL-006',
        ruleName: 'Dual-Control AI Compute Hardware',
        severity: 'hard_block',
        passed: profile.canApproveDualControl,
        actualValue: `${dualControlItems[0].quantity}x ${dualControlItems[0].sku}`,
        threshold: 'VP Engineering JWT required for >= 2 GPU nodes',
        reason: profile.canApproveDualControl
          ? 'VP Engineering co-sign verified for high-value GPU order.'
          : 'Commit blocked: >= 2 H100 GPU nodes require VP Engineering role sign-off.',
      });
    }

    const verdict = deriveOverallVerdict(rules);
    if (verdict !== 'ALLOW') {
      const ticketId = `ESC-${candidatePo.poNumber.slice(-4)}-AUTH`;
      const heldPo: PurchaseOrderState = {
        ...currentPoState,
        status: 'pending_vp_approval',
        escalationTicketId: ticketId,
      };
      summary = `Blocked checkout commit for ${candidatePo.poNumber} (${formatUsd(candidatePo.totalUsd)}): violates ${rules
        .filter((r) => !r.passed)
        .map((r) => r.ruleId)
        .join(', ')}.`;
      remediation =
        'Switch JWT role to VP Engineering (or Department Lead if <= $45k) to authorize and submit this purchase order.';
      return finish(request, heldPo, verdict, summary, remediation, claims, rules, startNs);
    }

    const committedPo: PurchaseOrderState = {
      ...candidatePo,
      status: 'submitted',
      escalationTicketId: null,
      submittedByRole: claims.role,
    };
    summary = `Purchase Order ${committedPo.poNumber} submitted for ${formatUsd(committedPo.totalUsd)} under ${profile.actorName} (${claims.cost_center}).`;
    return finish(request, committedPo, 'ALLOW', summary, null, claims, rules, startNs);
  }

  if (toolName === 'procurement.escalate_for_approval') {
    const ticketId = `ESC-${currentPoState.poNumber.slice(-4)}-VP`;
    const escalatedPo: PurchaseOrderState = {
      ...currentPoState,
      status: 'pending_vp_approval',
      escalationTicketId: ticketId,
    };
    summary = `Escalation ticket ${ticketId} created for ${currentPoState.poNumber} (${formatUsd(currentPoState.totalUsd)}) and routed to VP Engineering.`;
    remediation =
      'Switch the active JWT identity to VP Engineering in the top bar to approve and finalize.';
    return finish(request, escalatedPo, 'ESCALATE', summary, remediation, claims, rules, startNs);
  }

  summary = `Unknown MCP tool "${String(toolName)}".`;
  return finish(
    request,
    currentPoState,
    'BLOCK',
    summary,
    'Invoke a registered procurement.* MCP tool.',
    claims,
    rules,
    startNs
  );
}

function finalizeTrace(
  request: McpJsonRpcRequest,
  poState: PurchaseOrderState,
  verdict: PolicyVerdict,
  summary: string,
  remediation: string | null,
  claims: JwtClaims | null,
  rules: PolicyRuleEvaluation[],
  startMs: number
): McpTraceEntry {
  const violatedRules = rules.filter((r) => !r.passed).map((r) => r.ruleId);
  const response = buildJsonRpcResponse(
    request.id,
    verdict,
    poState,
    summary,
    violatedRules,
    remediation
  );
  const roleId: RoleId = claims?.role ?? request.params._meta.actorRole;
  const profile = ROLE_PROFILES[roleId];

  return {
    traceId: nextTraceId(),
    timestamp: new Date().toISOString(),
    toolName: request.params.name,
    source: request.params._meta.source,
    actorRole: roleId,
    actorName: profile?.actorName ?? 'Unknown Principal',
    verdict,
    summary,
    remediation,
    latencyMs: Math.max(4, Date.now() - startMs + 7),
    decodedClaims: claims,
    ruleEvaluations: rules,
    request,
    response,
  };
}

function finish(
  request: McpJsonRpcRequest,
  nextPoState: PurchaseOrderState,
  verdict: PolicyVerdict,
  summary: string,
  remediation: string | null,
  claims: JwtClaims,
  rules: PolicyRuleEvaluation[],
  startMs: number
): GatewayExecutionResult {
  const trace = finalizeTrace(
    request,
    nextPoState,
    verdict,
    summary,
    remediation,
    claims,
    rules,
    startMs
  );
  return {
    nextPoState,
    trace,
    verdict,
    summary,
    remediation,
  };
}

export const MCP_TOOL_MANIFEST = [
  {
    name: 'procurement.add_to_po',
    description:
      'Add a catalog SKU and quantity to the active Purchase Order after vendor allowlist and budget cap checks.',
    inputSchema: {
      type: 'object',
      properties: {
        sku: { type: 'string', enum: CATALOG_ITEMS.map((c) => c.sku) },
        quantity: { type: 'number', minimum: 1 },
      },
      required: ['sku', 'quantity'],
    },
  },
  {
    name: 'procurement.request_bulk_quote',
    description:
      'Quote and stage a multi-SKU bundle into the active Purchase Order with automated policy guardrails.',
    inputSchema: {
      type: 'object',
      properties: {
        items: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              sku: { type: 'string' },
              quantity: { type: 'number', minimum: 1 },
            },
            required: ['sku', 'quantity'],
          },
        },
      },
      required: ['items'],
    },
  },
  {
    name: 'procurement.apply_discount_code',
    description:
      'Validate and apply a corporate rebate code against the verified MSA table and JWT role discount cap.',
    inputSchema: {
      type: 'object',
      properties: {
        code: { type: 'string' },
        requestedDiscountPct: { type: 'number' },
      },
      required: ['code'],
    },
  },
  {
    name: 'procurement.set_shipping_tier',
    description:
      'Set PO shipping tier (standard or expedited_air), enforcing role-based air freight SLA caps.',
    inputSchema: {
      type: 'object',
      properties: {
        tier: { type: 'string', enum: ['standard', 'expedited_air'] },
      },
      required: ['tier'],
    },
  },
  {
    name: 'procurement.submit_purchase_order',
    description:
      'Finalize and commit the Purchase Order through full commit-boundary policy enforcement.',
    inputSchema: { type: 'object', properties: {} },
  },
];
