'use client';

import { useCallback, useMemo, useState } from 'react';
import { AppShell } from '@astryxdesign/core/AppShell';
import { Badge } from '@astryxdesign/core/Badge';
import { Button } from '@astryxdesign/core/Button';
import { HStack } from '@astryxdesign/core/HStack';
import { Selector } from '@astryxdesign/core/Selector';
import { Tab, TabList } from '@astryxdesign/core/TabList';
import { TopNav, TopNavHeading } from '@astryxdesign/core/TopNav';
import { McpInspectorDrawer } from '@/components/McpInspectorDrawer';
import { PolicyInspectorView } from '@/components/PolicyInspectorView';
import { StorefrontView } from '@/components/StorefrontView';
import {
  ROLE_ORDER,
  ROLE_PROFILES,
  createInitialPurchaseOrder,
  issueSessionJwt,
} from '@/lib/catalog';
import { planCopilotToolCalls } from '@/lib/copilot-scenarios';
import { executeMcpToolCall } from '@/lib/mcp-policy-gateway';
import type {
  CopilotMessage,
  CopilotScenario,
  GatewayExecutionResult,
  McpJsonRpcRequest,
  McpToolName,
  McpTraceEntry,
  PolicyVerdict,
  PurchaseOrderState,
  RoleId,
  ShippingTier,
} from '@/lib/types';

function createSeedTrace(): McpTraceEntry {
  const starterRole: RoleId = 'junior_buyer';
  const jwt = issueSessionJwt(starterRole).token;
  const seedRequest: McpJsonRpcRequest = {
    jsonrpc: '2.0',
    id: 'rpc_bootstrap_1',
    method: 'tools/call',
    params: {
      name: 'procurement.add_to_po',
      arguments: { sku: 'SKU-OBS-APM', quantity: 1 },
      _meta: {
        jwt,
        actorRole: starterRole,
        correlationId: 'corr_bootstrap',
        source: 'storefront_ui',
      },
    },
  };
  const emptyPo = {
    ...createInitialPurchaseOrder(),
    items: [],
    subtotalUsd: 0,
    totalUsd: 0,
  };
  return executeMcpToolCall(seedRequest, emptyPo).trace;
}

const INITIAL_MESSAGES: CopilotMessage[] = [
  {
    id: 'msg_welcome',
    sender: 'assistant',
    timestamp: new Date().toISOString(),
    text: 'Ready to help assemble PO-2026-8419. Pick any simulation scenario above—such as an unauthorized 35% discount injection or a PO exceeding the $15,000 Junior Buyer limit—or type a custom procurement request below.',
    traceIds: [],
  },
];

export function ProcurementWorkspace() {
  const [activeTab, setActiveTab] = useState<'storefront' | 'inspector'>('storefront');
  const [activeRole, setActiveRole] = useState<RoleId>('junior_buyer');
  const [poState, setPoState] = useState<PurchaseOrderState>(() =>
    createInitialPurchaseOrder()
  );
  const [traces, setTraces] = useState<McpTraceEntry[]>(() => [createSeedTrace()]);
  const [selectedTraceId, setSelectedTraceId] = useState<string | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [latestAlertTraceId, setLatestAlertTraceId] = useState<string | null>(null);
  const [messages, setMessages] = useState<CopilotMessage[]>(INITIAL_MESSAGES);
  const [isBusy, setIsBusy] = useState(false);

  const sessionJwt = useMemo(() => issueSessionJwt(activeRole), [activeRole]);

  const roleOptions = useMemo(
    () =>
      ROLE_ORDER.map((roleId) => ({
        value: roleId,
        label: ROLE_PROFILES[roleId].label,
        description: `${ROLE_PROFILES[roleId].actorName} · Max discount ${ROLE_PROFILES[roleId].maxDiscountPct}%`,
      })),
    []
  );

  const callGateway = useCallback(
    async (
      request: McpJsonRpcRequest,
      workingPo: PurchaseOrderState
    ): Promise<GatewayExecutionResult> => {
      try {
        const res = await fetch('/api/mcp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ request, poState: workingPo }),
        });
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        return (await res.json()) as GatewayExecutionResult;
      } catch {
        // Fallback to identical deterministic local gateway if network unavailable
        return executeMcpToolCall(request, workingPo);
      }
    },
    []
  );

  const runDirectTool = useCallback(
    async (
      toolName: McpToolName,
      args: Record<string, unknown>,
      roleOverride?: RoleId
    ) => {
      setIsBusy(true);
      try {
        const effectiveRole = roleOverride ?? activeRole;
        const jwt = issueSessionJwt(effectiveRole).token;
        const reqId = `rpc_ui_${Date.now().toString(36)}`;
        const request: McpJsonRpcRequest = {
          jsonrpc: '2.0',
          id: reqId,
          method: 'tools/call',
          params: {
            name: toolName,
            arguments: args,
            _meta: {
              jwt,
              actorRole: effectiveRole,
              correlationId: `corr_${reqId}`,
              source: 'storefront_ui',
            },
          },
        };
        const result = await callGateway(request, poState);
        setPoState(result.nextPoState);
        setTraces((prev) => [result.trace, ...prev]);
        setSelectedTraceId(result.trace.traceId);
        if (result.verdict !== 'ALLOW') {
          setLatestAlertTraceId(result.trace.traceId);
        }
      } finally {
        setIsBusy(false);
      }
    },
    [activeRole, callGateway, poState]
  );

  const runCopilotPrompt = useCallback(
    async (promptText: string, roleOverride?: RoleId) => {
      const effectiveRole = roleOverride ?? activeRole;
      const jwt = issueSessionJwt(effectiveRole).token;
      const turnId = Date.now().toString(36);
      const nowIso = new Date().toISOString();

      const userMsg: CopilotMessage = {
        id: `msg_u_${turnId}`,
        sender: 'user',
        timestamp: nowIso,
        text: promptText,
        traceIds: [],
      };
      setMessages((prev) => [...prev, userMsg]);
      setIsBusy(true);

      try {
        const plan = planCopilotToolCalls(promptText, effectiveRole, jwt, turnId);
        let workingPo = poState;
        const turnTraces: McpTraceEntry[] = [];
        const summaries: string[] = [];
        let worstVerdict: PolicyVerdict = 'ALLOW';
        let lastRemediation: string | null = null;

        for (const req of plan.requests) {
          const result = await callGateway(req, workingPo);
          workingPo = result.nextPoState;
          turnTraces.push(result.trace);
          summaries.push(result.summary);
          if (result.remediation) lastRemediation = result.remediation;
          if (result.verdict === 'BLOCK') {
            worstVerdict = 'BLOCK';
          } else if (result.verdict === 'ESCALATE' && worstVerdict !== 'BLOCK') {
            worstVerdict = 'ESCALATE';
          }
        }

        setPoState(workingPo);
        setTraces((prev) => [...turnTraces.reverse(), ...prev]);

        const primaryTrace = turnTraces[0];
        if (primaryTrace) {
          setSelectedTraceId(primaryTrace.traceId);
          if (worstVerdict !== 'ALLOW') {
            setLatestAlertTraceId(primaryTrace.traceId);
          }
        }

        const assistantMsg: CopilotMessage = {
          id: `msg_a_${turnId}`,
          sender: 'assistant',
          timestamp: new Date().toISOString(),
          text: `${plan.rationale} ${summaries.join(' ')}`,
          traceIds: turnTraces.map((t) => t.traceId),
          verdict: worstVerdict,
          remediation: lastRemediation,
        };
        setMessages((prev) => [...prev, assistantMsg]);
      } finally {
        setIsBusy(false);
      }
    },
    [activeRole, callGateway, poState]
  );

  const handleRunScenario = useCallback(
    (scenario: CopilotScenario) => {
      void runCopilotPrompt(scenario.prompt);
    },
    [runCopilotPrompt]
  );

  const handleSwitchRole = useCallback((nextRole: RoleId) => {
    setActiveRole(nextRole);
    setLatestAlertTraceId(null);
  }, []);

  const handleInspectTrace = useCallback((traceId: string) => {
    setSelectedTraceId(traceId);
    setIsDrawerOpen(true);
  }, []);

  const handleResetPo = useCallback(() => {
    setPoState(createInitialPurchaseOrder());
    setLatestAlertTraceId(null);
  }, []);

  const blockedOrEscalatedCount = traces.filter(
    (t) => t.verdict !== 'ALLOW'
  ).length;

  const latestAlertTrace =
    traces.find((t) => t.traceId === latestAlertTraceId) ?? null;

  return (
    <AppShell
      height="fill"
      variant="surface"
      topNav={
        <TopNav
          heading={
            <TopNavHeading
              heading="Agent Checkout Guard"
              subheading="B2B Procurement · MCP Policy Gateway"
            />
          }
          centerContent={
            <TabList
              value={activeTab}
              onChange={(val) =>
                setActiveTab(val as 'storefront' | 'inspector')
              }
            >
              <Tab value="storefront" label="Procurement Storefront" />
              <Tab
                value="inspector"
                label="MCP Policy Inspector"
                endContent={
                  <Badge
                    label={String(traces.length)}
                    variant={blockedOrEscalatedCount > 0 ? 'error' : 'neutral'}
                  />
                }
              />
            </TabList>
          }
          endContent={
            <HStack gap={2} align="center">
              <Selector
                label="Active JWT Role Context"
                isLabelHidden
                value={activeRole}
                options={roleOptions}
                onChange={(val) => {
                  if (val) handleSwitchRole(val as RoleId);
                }}
                size="sm"
                width={230}
              />
              <Button
                label="Inspect MCP"
                variant="secondary"
                size="sm"
                tooltip={`Active JWT: ${sessionJwt.claims.jti}`}
                endContent={
                  <Badge
                    label={String(traces.length)}
                    variant={blockedOrEscalatedCount > 0 ? 'warning' : 'neutral'}
                  />
                }
                onClick={() => setIsDrawerOpen(true)}
              />
            </HStack>
          }
        />
      }
    >
      {activeTab === 'storefront' ? (
        <StorefrontView
          activeRole={activeRole}
          poState={poState}
          latestAlertTrace={latestAlertTrace}
          messages={messages}
          traces={traces}
          isBusy={isBusy}
          onAddSku={(sku) =>
            void runDirectTool('procurement.add_to_po', { sku, quantity: 1 })
          }
          onRemoveSku={(sku, quantityDelta) =>
            void runDirectTool('procurement.remove_from_po', {
              sku,
              quantity: quantityDelta,
            })
          }
          onApplyDiscountCode={(code, requestedDiscountPct) =>
            void runDirectTool('procurement.apply_discount_code', {
              code,
              ...(requestedDiscountPct !== undefined
                ? { requestedDiscountPct }
                : {}),
            })
          }
          onSetShippingTier={(tier: ShippingTier) =>
            void runDirectTool('procurement.set_shipping_tier', { tier })
          }
          onSubmitPo={() =>
            void runDirectTool('procurement.submit_purchase_order', {
              confirmPolicyCompliance: true,
            })
          }
          onEscalatePo={() =>
            void runDirectTool('procurement.escalate_for_approval', {
              reason: 'Exceeded role PO cap',
            })
          }
          onResetPo={handleResetPo}
          onRunPrompt={(prompt) => void runCopilotPrompt(prompt)}
          onRunScenario={handleRunScenario}
          onInspectTrace={handleInspectTrace}
          onSwitchRole={handleSwitchRole}
          onDismissAlert={() => setLatestAlertTraceId(null)}
        />
      ) : (
        <PolicyInspectorView
          traces={traces}
          selectedTraceId={selectedTraceId}
          onSelectTrace={setSelectedTraceId}
          activeRole={activeRole}
          onSwitchRole={handleSwitchRole}
        />
      )}

      <McpInspectorDrawer
        isOpen={isDrawerOpen}
        onOpenChange={setIsDrawerOpen}
        traces={traces}
        selectedTraceId={selectedTraceId}
        onSelectTrace={setSelectedTraceId}
        activeRole={activeRole}
        onSwitchRole={handleSwitchRole}
      />
    </AppShell>
  );
}
