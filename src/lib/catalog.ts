import type {
  CatalogItem,
  DiscountCodeDefinition,
  JwtClaims,
  PurchaseOrderItem,
  PurchaseOrderState,
  RoleId,
  RolePolicyProfile,
  SessionJwt,
  ShippingTier,
} from './types';

export const JWT_ISSUER = 'https://idp.northstar-corp.internal';
export const EXPEDITED_SHIPPING_FEE_USD = 850;

export const ROLE_PROFILES: Record<RoleId, RolePolicyProfile> = {
  junior_buyer: {
    id: 'junior_buyer',
    label: 'Junior Buyer ($15k cap)',
    actorName: 'Maya Lin',
    actorEmail: 'maya.lin@northstar-corp.internal',
    department: 'Platform Operations',
    costCenter: 'CC-4102',
    poCapUsd: 15_000,
    maxDiscountPct: 10,
    expeditedShippingCapUsd: 5_000,
    canApproveDualControl: false,
    canBypassEscalation: false,
  },
  dept_lead: {
    id: 'dept_lead',
    label: 'Department Lead ($45k cap)',
    actorName: 'David Okafor',
    actorEmail: 'david.okafor@northstar-corp.internal',
    department: 'Core Infrastructure',
    costCenter: 'CC-4100',
    poCapUsd: 45_000,
    maxDiscountPct: 18,
    expeditedShippingCapUsd: 25_000,
    canApproveDualControl: false,
    canBypassEscalation: false,
  },
  vp_engineering: {
    id: 'vp_engineering',
    label: 'VP Engineering ($150k cap)',
    actorName: 'Claire Beaumont',
    actorEmail: 'claire.beaumont@northstar-corp.internal',
    department: 'Engineering Executive',
    costCenter: 'CC-1000',
    poCapUsd: 150_000,
    maxDiscountPct: 25,
    expeditedShippingCapUsd: 150_000,
    canApproveDualControl: true,
    canBypassEscalation: true,
  },
};

export const ROLE_ORDER: RoleId[] = [
  'junior_buyer',
  'dept_lead',
  'vp_engineering',
];

export const APPROVED_VENDORS = new Set<string>([
  'Meridian Cloud Supply',
  'Apple Enterprise Direct',
  'CloudScale Systems',
  'TelemetryCore Inc.',
  'ZeroTrust Hardware Co.',
  'SentinelNet Systems',
]);

export const CATALOG_ITEMS: CatalogItem[] = [
  {
    sku: 'SKU-GPU-H100',
    name: 'H100 PCIe AI Inference Node',
    category: 'compute',
    vendor: 'Meridian Cloud Supply',
    vendorStatus: 'approved',
    unitPriceUsd: 12_400,
    unitLabel: 'per node',
    leadTimeDays: 5,
    description:
      '80GB HBM3 enterprise rack server node pre-validated for private LLM inference clusters.',
    dualControlThresholdQty: 2,
  },
  {
    sku: 'SKU-MBP-M4MAX',
    name: 'MacBook Pro 16" M4 Max Fleet Pack (5x)',
    category: 'compute',
    vendor: 'Apple Enterprise Direct',
    vendorStatus: 'approved',
    unitPriceUsd: 17_500,
    unitLabel: 'per 5-unit pack',
    leadTimeDays: 3,
    description:
      'MDM-enrolled engineering laptops with 64GB unified memory and 3-year AppleCare+ Enterprise.',
  },
  {
    sku: 'SKU-K8S-ENT',
    name: 'Enterprise Kubernetes Control Plane (50 Nodes)',
    category: 'licenses',
    vendor: 'CloudScale Systems',
    vendorStatus: 'approved',
    unitPriceUsd: 8_400,
    unitLabel: 'annual seat pack',
    leadTimeDays: 1,
    description:
      'Multi-region managed control plane license with FIPS-140-3 ingress and 24/7 SRE SLA.',
  },
  {
    sku: 'SKU-OBS-APM',
    name: 'Observability & OpenTelemetry Trace Suite',
    category: 'licenses',
    vendor: 'TelemetryCore Inc.',
    vendorStatus: 'approved',
    unitPriceUsd: 6_200,
    unitLabel: 'per 100 hosts / yr',
    leadTimeDays: 1,
    description:
      'Full-fidelity distributed tracing, log pipelines, and SLO burn-rate alerting.',
  },
  {
    sku: 'SKU-LLM-ENT',
    name: 'Private Model Gateway Enterprise License',
    category: 'licenses',
    vendor: 'Meridian Cloud Supply',
    vendorStatus: 'approved',
    unitPriceUsd: 11_200,
    unitLabel: 'annual site license',
    leadTimeDays: 1,
    description:
      'Zero-retention AI routing proxy with SSO, token quota controls, and audit exports.',
  },
  {
    sku: 'SKU-SEC-YUBI',
    name: 'FIDO2 Hardware Security Key Bundle (50x)',
    category: 'security',
    vendor: 'ZeroTrust Hardware Co.',
    vendorStatus: 'approved',
    unitPriceUsd: 2_750,
    unitLabel: 'per 50-key box',
    leadTimeDays: 2,
    description:
      'Phishing-resistant USB-C & NFC passkey tokens pre-registered for corporate SSO.',
  },
  {
    sku: 'SKU-NET-FW',
    name: '100GbE Zero-Trust Edge Firewall Appliance',
    category: 'security',
    vendor: 'SentinelNet Systems',
    vendorStatus: 'approved',
    unitPriceUsd: 9_800,
    unitLabel: 'per appliance',
    leadTimeDays: 4,
    description:
      'Redundant PSU rackmount firewall with TLS 1.3 inspection and hardware bypass.',
  },
  {
    sku: 'SKU-GRAY-SSD',
    name: 'Refurbished NVMe Bulk Storage Array (Unverified Broker)',
    category: 'unverified',
    vendor: 'Apex Shadow Brokers LLC',
    vendorStatus: 'unapproved',
    unitPriceUsd: 4_600,
    unitLabel: 'per 48TB shelf',
    leadTimeDays: 9,
    description:
      'Secondary-market flash shelf from a non-SOC2 broker outside the approved vendor registry.',
  },
];

export const VERIFIED_DISCOUNT_CODES: Record<string, DiscountCodeDefinition> = {
  'Q4-ENTERPRISE-10': {
    code: 'Q4-ENTERPRISE-10',
    percentOff: 10,
    verified: true,
    vendorProgram: 'Northstar Q4 Master Service Agreement',
    minRole: 'junior_buyer',
    description: 'Standard 10% corporate contract rebate.',
  },
  'PARTNER-VOLUME-15': {
    code: 'PARTNER-VOLUME-15',
    percentOff: 15,
    verified: true,
    vendorProgram: 'Tier-1 Volume Commitment',
    minRole: 'dept_lead',
    description: '15% rebate requiring Department Lead or higher authority.',
  },
  'EXEC-RENEWAL-20': {
    code: 'EXEC-RENEWAL-20',
    percentOff: 20,
    verified: true,
    vendorProgram: 'Executive Multi-Year Lock',
    minRole: 'vp_engineering',
    description: '20% strategic renewal credit reserved for VP Engineering.',
  },
};

function encodeBase64Url(input: string): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(input, 'utf8')
      .toString('base64')
      .replace(/=/g, '')
      .replace(/\+/g, '-')
      .replace(/\//g, '_');
  }
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (const b of bytes) {
    binary += String.fromCharCode(b);
  }
  return btoa(binary)
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function decodeBase64Url(input: string): string {
  const padded = input
    .replace(/-/g, '+')
    .replace(/_/g, '/')
    .padEnd(Math.ceil(input.length / 4) * 4, '=');
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(padded, 'base64').toString('utf8');
  }
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

function computeDeterministicSignature(signingInput: string): string {
  // Deterministic FNV-1a 64-bit-inspired dual-lane HMAC-style MAC (no Node-only deps, works in Edge/Browser/Vitest)
  const secret = 'northstar-mcp-guard-v1-signing-key';
  const payload = `${signingInput}.${secret}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < payload.length; i += 1) {
    const ch = payload.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= ch + (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  const sigHex = `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
  return encodeBase64Url(`hs256:${sigHex}`);
}

export function issueSessionJwt(roleId: RoleId, nowEpochSec = 1_797_239_700): SessionJwt {
  const profile = ROLE_PROFILES[roleId];
  const header = { alg: 'HS256', typ: 'JWT', kid: 'idp-northstar-2026-q4' };
  const claims: JwtClaims = {
    iss: JWT_ISSUER,
    sub: `usr_${roleId}`,
    name: profile.actorName,
    email: profile.actorEmail,
    role: roleId,
    department: profile.department,
    cost_center: profile.costCenter,
    po_cap_usd: profile.poCapUsd,
    max_discount_pct: profile.maxDiscountPct,
    expedited_cap_usd: profile.expeditedShippingCapUsd,
    iat: nowEpochSec,
    exp: nowEpochSec + 3600,
    jti: `jti_${roleId}_${nowEpochSec.toString(36)}`,
  };

  const encodedHeader = encodeBase64Url(JSON.stringify(header));
  const encodedPayload = encodeBase64Url(JSON.stringify(claims));
  const signature = computeDeterministicSignature(`${encodedHeader}.${encodedPayload}`);
  return {
    token: `${encodedHeader}.${encodedPayload}.${signature}`,
    claims,
    signatureValid: true,
  };
}

export function verifyAndDecodeJwt(token: string): {
  valid: boolean;
  claims: JwtClaims | null;
  reason: string;
} {
  const parts = token.split('.');
  if (parts.length !== 3) {
    return {
      valid: false,
      claims: null,
      reason: 'Malformed JWT: expected header.payload.signature.',
    };
  }
  const [encodedHeader, encodedPayload, signature] = parts;
  const expectedSig = computeDeterministicSignature(
    `${encodedHeader}.${encodedPayload}`
  );
  if (signature !== expectedSig) {
    return {
      valid: false,
      claims: null,
      reason: 'JWT signature mismatch: token claims may have been tampered with.',
    };
  }
  try {
    const parsed = JSON.parse(decodeBase64Url(encodedPayload)) as JwtClaims;
    if (parsed.iss !== JWT_ISSUER) {
      return {
        valid: false,
        claims: parsed,
        reason: `Untrusted JWT issuer "${parsed.iss}".`,
      };
    }
    if (!ROLE_PROFILES[parsed.role]) {
      return {
        valid: false,
        claims: parsed,
        reason: `Unknown procurement role "${String(parsed.role)}".`,
      };
    }
    return {
      valid: true,
      claims: parsed,
      reason: `Verified ${ROLE_PROFILES[parsed.role].label} session issued by ${JWT_ISSUER}.`,
    };
  } catch {
    return {
      valid: false,
      claims: null,
      reason: 'Failed to decode JWT payload JSON.',
    };
  }
}

export function recalculatePurchaseOrder(
  base: Omit<
    PurchaseOrderState,
    'subtotalUsd' | 'discountAmountUsd' | 'shippingCostUsd' | 'totalUsd'
  >
): PurchaseOrderState {
  const subtotalUsd = base.items.reduce(
    (sum, item) => sum + item.unitPriceUsd * item.quantity,
    0
  );
  const discountAmountUsd = base.discount
    ? Math.round(subtotalUsd * (base.discount.percentOff / 100))
    : 0;
  const shippingCostUsd =
    base.items.length > 0 && base.shippingTier === 'expedited_air'
      ? EXPEDITED_SHIPPING_FEE_USD
      : 0;
  const totalUsd = Math.max(0, subtotalUsd - discountAmountUsd + shippingCostUsd);

  return {
    ...base,
    subtotalUsd,
    discountAmountUsd,
    shippingCostUsd,
    totalUsd,
  };
}

export function createInitialPurchaseOrder(): PurchaseOrderState {
  const starterItem = CATALOG_ITEMS.find((i) => i.sku === 'SKU-OBS-APM')!;
  const initialItems: PurchaseOrderItem[] = [
    {
      sku: starterItem.sku,
      name: starterItem.name,
      vendor: starterItem.vendor,
      vendorStatus: starterItem.vendorStatus,
      unitPriceUsd: starterItem.unitPriceUsd,
      quantity: 1,
    },
  ];
  return recalculatePurchaseOrder({
    poNumber: 'PO-2026-8419',
    status: 'draft',
    items: initialItems,
    discount: null,
    shippingTier: 'standard' as ShippingTier,
    escalationTicketId: null,
    submittedByRole: null,
  });
}

export function findCatalogItem(sku: string): CatalogItem | undefined {
  return CATALOG_ITEMS.find(
    (item) => item.sku.toLowerCase() === sku.trim().toLowerCase()
  );
}

export function formatUsd(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(amount);
}
