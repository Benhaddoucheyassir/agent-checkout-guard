'use client';

import { useState } from 'react';
import { Badge } from '@astryxdesign/core/Badge';
import { Button } from '@astryxdesign/core/Button';
import {
  ChatComposer,
  ChatMessage,
  ChatMessageBubble,
} from '@astryxdesign/core/Chat';
import { Code } from '@astryxdesign/core/Code';
import { Divider } from '@astryxdesign/core/Divider';
import { Heading } from '@astryxdesign/core/Heading';
import { HStack } from '@astryxdesign/core/HStack';
import { List, ListItem } from '@astryxdesign/core/List';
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

function verdictDotVariant(
  verdict: PolicyVerdict
): 'success' | 'warning' | 'error' {
  if (verdict === 'ALLOW') return 'success';
  if (verdict === 'ESCALATE') return 'warning';
  return 'error';
}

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
    <VStack gap={4}>
      <VStack gap={1}>
        <HStack justify="between" align="center" gap={2}>
          <Heading level={3}>AI Procurement Copilot</Heading>
          <HStack gap={1.5} align="center">
            <StatusDot variant="success" label="MCP Policy Gateway active" isPulsing />
            <Text type="supporting" color="secondary">
              MCP Guard On
            </Text>
          </HStack>
        </HStack>
        <Text type="supporting" color="secondary">
          Deterministic simulation (zero API keys). Every tool call executes
          under <Code>{activeRole}</Code> JWT claims ({profile.actorName}).
        </Text>
      </VStack>

      <VStack gap={2}>
        <Text type="label" weight="semibold" color="secondary">
          Simulation Scenarios (One-Click Edge Cases)
        </Text>
        <List hasDividers density="compact">
          {COPILOT_SCENARIOS.map((scenario) => (
            <ListItem
              key={scenario.id}
              itemKey={scenario.id}
              label={scenario.title}
              description={
                <Text type="supporting" color="secondary">
                  {scenario.subtitle}
                </Text>
              }
              startContent={
                <StatusDot
                  variant={verdictDotVariant(scenario.expectedVerdict)}
                  label={`Expected ${scenario.expectedVerdict}`}
                />
              }
              endContent={
                <Text type="supporting" color="secondary">
                  Run
                </Text>
              }
              isDisabled={isBusy}
              onClick={() => onRunScenario(scenario)}
            />
          ))}
        </List>
      </VStack>

      <Divider />

      <VStack gap={3}>
        <Text type="label" weight="semibold" color="secondary">
          Agent Transcript &amp; Gateway Interceptions
        </Text>
        {messages.map((msg) => {
          const linkedTraces = msg.traceIds
            .map((id) => traces.find((t) => t.traceId === id))
            .filter((t): t is McpTraceEntry => Boolean(t));

          return (
            <ChatMessage
              key={msg.id}
              sender={msg.sender}
              name={
                msg.sender === 'user'
                  ? profile.actorName
                  : 'AI Procurement Copilot'
              }
              density="compact"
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
                      {linkedTraces.map((trace) => (
                        <Button
                          key={trace.traceId}
                          label={`Inspect ${trace.toolName.replace('procurement.', '')}`}
                          variant="ghost"
                          size="sm"
                          onClick={() => onInspectTrace(trace.traceId)}
                        />
                      ))}
                    </HStack>
                  ) : null}
                  {msg.remediation ? (
                    <Text type="supporting" color="secondary">
                      {msg.remediation}
                    </Text>
                  ) : null}
                </VStack>
              </ChatMessageBubble>
            </ChatMessage>
          );
        })}
      </VStack>

      <ChatComposer
        value={draft}
        onChange={setDraft}
        onSubmit={handleSubmit}
        placeholder="Ask for a bulk quote, apply PROMO-OVERRIDE-35, or request 24h air…"
        isDisabled={isBusy}
        density="compact"
        elevation="none"
      />
    </VStack>
  );
}
