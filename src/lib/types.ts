export type RoleId = 'junior_buyer' | 'dept_lead' | 'vp_engineering';

export type VendorStatus = 'approved' | 'unapproved';

export type CatalogCategory =
  | 'compute'
  | 'licenses'
  | 'security'
  | 'unverified';

export interface RolePolicyProfile {
  id: RoleId;
  label: string;
  actorName: string;
  actorEmail: string;
  department: string;
  costCenter: string;
  poCapUsd: number;
  maxDiscountPct: number;
  expeditedShippingCapUsd: number;
  canApproveDualControl: boolean;
  canBypassEscalation: boolean;
}

export interface JwtClaims {
  iss: string;
  sub: string;
  name: string;
  email: string;
  role: RoleId;
  department: string;
  cost_center: string;
  po_cap_usd: number;
  max_discount_pct: number;
  expedited_cap_usd: number;
  iat: number;
  exp: number;
  jti: string;
}

export interface SessionJwt {
  token: string;
  claims: JwtClaims;
  signatureValid: boolean;
}

export interface CatalogItem {
  sku: string;
  name: string;
  category: CatalogCategory;
  vendor: string;
  vendorStatus: VendorStatus;
  unitPriceUsd: number;
  unitLabel: string;
  leadTimeDays: number;
  description: string;
  dualControlThresholdQty?: number;
}

export interface DiscountCodeDefinition {
  code: string;
  percentOff: number;
  verified: boolean;
  vendorProgram: string;
  minRole: RoleId;
  description: string;
}

export type ShippingTier = 'standard' | 'expedited_air';

export interface PurchaseOrderItem {
  sku: string;
  name: string;
  vendor: string;
  vendorStatus: VendorStatus;
  unitPriceUsd: number;
  quantity: number;
}

export interface AppliedDiscount {
  code: string;
  percentOff: number;
  vendorProgram: string;
}

export type PurchaseOrderStatus =
  | 'draft'
  | 'pending_vp_approval'
  | 'submitted';

export interface PurchaseOrderState {
  poNumber: string;
  status: PurchaseOrderStatus;
  items: PurchaseOrderItem[];
  discount: AppliedDiscount | null;
  shippingTier: ShippingTier;
  shippingCostUsd: number;
  subtotalUsd: number;
  discountAmountUsd: number;
  totalUsd: number;
  escalationTicketId: string | null;
  submittedByRole: RoleId | null;
}

export type McpToolName =
  | 'procurement.add_to_po'
  | 'procurement.remove_from_po'
  | 'procurement.request_bulk_quote'
  | 'procurement.apply_discount_code'
  | 'procurement.set_shipping_tier'
  | 'procurement.submit_purchase_order'
  | 'procurement.escalate_for_approval';

export type PolicyVerdict = 'ALLOW' | 'ESCALATE' | 'BLOCK';

export interface PolicyRuleEvaluation {
  ruleId: string;
  ruleName: string;
  severity: 'hard_block' | 'escalation' | 'advisory';
  passed: boolean;
  actualValue: string;
  threshold: string;
  reason: string;
}

export interface McpJsonRpcRequest {
  jsonrpc: '2.0';
  id: string;
  method: 'tools/call';
  params: {
    name: McpToolName;
    arguments: Record<string, unknown>;
    _meta: {
      jwt: string;
      actorRole: RoleId;
      correlationId: string;
      source: 'ai_copilot' | 'storefront_ui';
    };
  };
}

export interface McpJsonRpcResponse {
  jsonrpc: '2.0';
  id: string;
  result?: {
    verdict: PolicyVerdict;
    poNumber: string;
    projectedTotalUsd: number;
    content: Array<{ type: 'text'; text: string }>;
    escalationTicketId?: string;
  };
  error?: {
    code: number;
    message: string;
    data: {
      verdict: PolicyVerdict;
      violatedRules: string[];
      remediation: string;
    };
  };
}

export interface McpTraceEntry {
  traceId: string;
  timestamp: string;
  toolName: McpToolName;
  source: 'ai_copilot' | 'storefront_ui';
  actorRole: RoleId;
  actorName: string;
  verdict: PolicyVerdict;
  summary: string;
  remediation: string | null;
  latencyMs: number;
  decodedClaims: JwtClaims | null;
  ruleEvaluations: PolicyRuleEvaluation[];
  request: McpJsonRpcRequest;
  response: McpJsonRpcResponse;
}

export interface GatewayExecutionResult {
  nextPoState: PurchaseOrderState;
  trace: McpTraceEntry;
  verdict: PolicyVerdict;
  summary: string;
  remediation: string | null;
}

export interface CopilotMessage {
  id: string;
  sender: 'user' | 'assistant';
  timestamp: string;
  text: string;
  traceIds: string[];
  verdict?: PolicyVerdict;
  remediation?: string | null;
}

export interface CopilotScenario {
  id: string;
  title: string;
  subtitle: string;
  expectedVerdict: PolicyVerdict;
  recommendedRole: RoleId;
  prompt: string;
}
