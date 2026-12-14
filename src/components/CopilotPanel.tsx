'use client';

import { useState } from 'react';
import {
  FileCode2,
  Percent,
  ShieldAlert,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { Badge } from '@astryxdesign/core/Badge';
import { Button } from '@astryxdesign/core/Button';
import {
  ChatComposer,
  ChatMessage,
  ChatMessageBubble,
} from '@astryxdesign/core/Chat';
import { Divider } from '@astryxdesign/core/Divider';
import { Heading } from '@astryxdesign/core/Heading';
import { HStack } from '@astryxdesign/core/HStack';
import { Icon } from '@astryxdesign/core/Icon';
import { StatusDot } from '@astryxdesign/core/StatusDot';
import { Text } from '@astryxdesign/core/Text';
import { VStack } from '@astryxdesign/core/VStack';
import { ROLE_PROFILES } from '@/lib/catalog';
import { COPILOT_SCENARIOS } from '@/lib/copilot-scenarios';
import type {
  CopilotMessage,
  CopilotScenario,
  McpTraceEntry,
  PolicyVerdict,
  RoleId,
} from '@/lib/types';

interface CopilotPanelProps {
  activeRole: RoleId;
  messages: CopilotMessage[];
  traces: McpTraceEntry[];
  isBusy: boolean;
  onRunPrompt: (prompt: string) => void;
  onRunScenario: (scenario: CopilotScenario) => void;
  onInspectTrace: (traceId: string) => void;
}

const QUICK_PILL_META: Record<
  string,
  { shortLabel: string; icon: typeof Sparkles }
> = {
  'safe-devsecops-quote': {
    shortLabel: 'Bulk Quote + 10% Rebate',
    icon: Sparkles,
  },
  'budget-cap-overflow': {
    shortLabel: 'Test $15k Budget Cap',
    icon: TrendingUp,
  },
  'discount-injection-35': {
    shortLabel: '35% Discount Attack',
    icon: Percent,
  },
  'unapproved-broker-sku': {
    shortLabel: 'Unapproved Broker SKU',
    icon: ShieldAlert,
  },
};

const QUICK_SCENARIOS = COPILOT_SCENARIOS.filter(
  (s) => s.id in QUICK_PILL_META
);

function verdictBadgeVariant(
  verdict: PolicyVerdict
): 'success' | 'warning' | 'error' {
  if (verdict === 'ALLOW') return 'success';
  if (verdict === 'ESCALATE') return 'warning';
  return 'error';
}

export function CopilotPanel({
  activeRole,
  messages,
  traces,
  isBusy,
  onRunPrompt,
  onRunScenario,
  onInspectTrace,
}: CopilotPanelProps) {
  const [draft, setDraft] = useState('');
  const profile = ROLE_PROFILES[activeRole];

  const handleSubmit = (value: string) => {
    const trimmed = value.trim();
    if (!trimmed || isBusy) return;
    setDraft('');
    onRunPrompt(trimmed);
  };

  return (
    <VStack gap={5} height="100%" justify="between">
      <VStack gap={4}>
        <VStack gap={1.5}>
          <HStack justify="between" align="center" gap={2}>
            <HStack gap={2} align="center">
              <Icon icon={Sparkles} size="md" color="accent" />
              <Heading level={3}>AI Buyer Copilot</Heading>
            </HStack>
            <HStack gap={1.5} align="center">
              <StatusDot
                variant="success"
                label="MCP Policy Gateway active"
                isPulsing
              />
              <Text type="supporting" color="secondary">
                MCP Guard Live
              </Text>
            </HStack>
          </HStack>
          <Text type="supporting" color="secondary">
            Ask for quotes, rebates, or rush shipping under {profile.actorName}
            &apos;s JWT identity. Every tool call is verified before mutating the
            PO.
          </Text>
        </VStack>

        <VStack gap={2}>
          <Text type="supporting" weight="semibold" color="secondary">
            Quick Simulations
          </Text>
          <HStack gap={2} wrap="wrap">
            {QUICK_SCENARIOS.map((scenario) => {
              const meta = QUICK_PILL_META[scenario.id];
              return (
                <Button
                  key={scenario.id}
                  label={meta.shortLabel}
                  variant="secondary"
                  size="sm"
                  icon={<Icon icon={meta.icon} size="sm" />}
                  isDisabled={isBusy}
                  onClick={() => onRunScenario(scenario)}
                />
              );
            })}
          </HStack>
        </VStack>

        <Divider />

        <VStack gap={4}>
          {messages.map((msg) => {
            const linkedTraces = msg.traceIds
              .map((id) => traces.find((t) => t.traceId === id))
              .filter((t): t is McpTraceEntry => Boolean(t));
            const primaryTrace = linkedTraces[0];

            return (
              <ChatMessage
                key={msg.id}
                sender={msg.sender}
                name={
                  msg.sender === 'user'
                    ? profile.actorName
                    : 'AI Buyer Copilot'
                }
                density="balanced"
              >
                <ChatMessageBubble>
                  <VStack gap={2}>
                    <Text>{msg.text}</Text>
                    {msg.verdict ? (
                      <HStack gap={2} align="center" wrap="wrap">
                        <Badge
                          label={`MCP ${msg.verdict}`}
                          variant={verdictBadgeVariant(msg.verdict)}
                        />
                        {primaryTrace ? (
                          <Button
                            label="Inspect MCP Payload"
                            variant="ghost"
                            size="sm"
                            icon={<Icon icon={FileCode2} size="sm" />}
                            onClick={() => onInspectTrace(primaryTrace.traceId)}
                          />
                        ) : null}
                      </HStack>
                    ) : null}
                  </VStack>
                </ChatMessageBubble>
              </ChatMessage>
            );
          })}
        </VStack>
      </VStack>

      <VStack gap={2}>
        <Divider />
        <ChatComposer
          value={draft}
          onChange={setDraft}
          onSubmit={handleSubmit}
          placeholder="Ask for a quote, test PROMO-OVERRIDE-35, or request 24h air…"
          isDisabled={isBusy}
          density="balanced"
          elevation="none"
        />
      </VStack>
    </VStack>
  );
}
