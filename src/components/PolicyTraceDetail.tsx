'use client';

import { Badge } from '@astryxdesign/core/Badge';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { Code } from '@astryxdesign/core/Code';
import { CodeBlock } from '@astryxdesign/core/CodeBlock';
import { Divider } from '@astryxdesign/core/Divider';
import { Heading } from '@astryxdesign/core/Heading';
import { HStack } from '@astryxdesign/core/HStack';
import { List, ListItem } from '@astryxdesign/core/List';
import { StatusDot } from '@astryxdesign/core/StatusDot';
import { Table } from '@astryxdesign/core/Table';
import { Text } from '@astryxdesign/core/Text';
import { VStack } from '@astryxdesign/core/VStack';
import { ROLE_PROFILES, formatUsd } from '@/lib/catalog';
import type { McpTraceEntry, PolicyRuleEvaluation, RoleId } from '@/lib/types';

interface PolicyTraceDetailProps {
  trace: McpTraceEntry;
  activeRole: RoleId;
  onSwitchRole: (role: RoleId) => void;
}

function verdictToBannerStatus(
  verdict: McpTraceEntry['verdict']
): 'success' | 'warning' | 'error' {
  if (verdict === 'ALLOW') return 'success';
  if (verdict === 'ESCALATE') return 'warning';
  return 'error';
}

function verdictToBadgeVariant(
  verdict: McpTraceEntry['verdict']
): 'success' | 'warning' | 'error' {
  if (verdict === 'ALLOW') return 'success';
  if (verdict === 'ESCALATE') return 'warning';
  return 'error';
}

export function PolicyTraceDetail({
  trace,
  activeRole,
  onSwitchRole,
}: PolicyTraceDetailProps) {
  const canSuggestRoleUpgrade =
    trace.verdict !== 'ALLOW' &&
    activeRole !== 'vp_engineering' &&
    trace.ruleEvaluations.some(
      (r) =>
        !r.passed &&
        (r.ruleId === 'POL-004' ||
          r.ruleId === 'POL-005' ||
          r.ruleId === 'POL-006' ||
          r.ruleId === 'POL-003B')
    );

  const ruleColumns = [
    {
      key: 'ruleId',
      header: 'Rule',
      renderCell: (rule: PolicyRuleEvaluation) => (
        <VStack gap={0.5}>
          <Code>{rule.ruleId}</Code>
          <Text type="supporting" color="secondary">
            {rule.ruleName}
          </Text>
        </VStack>
      ),
    },
    {
      key: 'passed',
      header: 'Result',
      renderCell: (rule: PolicyRuleEvaluation) => (
        <HStack gap={1.5} align="center">
          <StatusDot
            variant={
              rule.passed
                ? 'success'
                : rule.severity === 'hard_block'
                  ? 'error'
                  : 'warning'
            }
            label={rule.passed ? 'Passed' : 'Failed'}
          />
          <Text weight="medium">
            {rule.passed
              ? 'Pass'
              : rule.severity === 'hard_block'
                ? 'Block'
                : 'Escalate'}
          </Text>
        </HStack>
      ),
    },
    {
      key: 'actualValue',
      header: 'Observed vs Limit',
      renderCell: (rule: PolicyRuleEvaluation) => (
        <VStack gap={0.5}>
          <Text weight="medium">{rule.actualValue}</Text>
          <Text type="supporting" color="secondary">
            Limit: {rule.threshold}
          </Text>
        </VStack>
      ),
    },
  ];

  const requestJson = JSON.stringify(trace.request, null, 2);
  const responseJson = JSON.stringify(trace.response, null, 2);
  const claims = trace.decodedClaims;

  return (
    <VStack gap={5}>
      <HStack justify="between" align="center" wrap="wrap" gap={2}>
        <VStack gap={0.5}>
          <HStack gap={2} align="center">
            <Code>{trace.toolName}</Code>
            <Badge
              label={trace.verdict}
              variant={verdictToBadgeVariant(trace.verdict)}
            />
          </HStack>
          <Text type="supporting" color="secondary">
            Trace {trace.traceId} · {trace.latencyMs}ms ·{' '}
            {ROLE_PROFILES[trace.actorRole].actorName} (
            {ROLE_PROFILES[trace.actorRole].label})
          </Text>
        </VStack>
      </HStack>

      <Banner
        status={verdictToBannerStatus(trace.verdict)}
        title={`Policy Verdict: ${trace.verdict}`}
        description={trace.summary}
        endContent={
          canSuggestRoleUpgrade ? (
            <Button
              label="Switch to VP Engineering"
              variant="secondary"
              size="sm"
              onClick={() => onSwitchRole('vp_engineering')}
            />
          ) : undefined
        }
      >
        {trace.remediation ? (
          <Text type="supporting" color="secondary">
            Remediation: {trace.remediation}
          </Text>
        ) : undefined}
      </Banner>

      <VStack gap={2}>
        <Heading level={4}>Policy Rules Evaluated</Heading>
        <Table
          data={trace.ruleEvaluations}
          columns={ruleColumns}
          idKey="ruleId"
          density="compact"
          dividers="rows"
        />
      </VStack>

      <Divider />

      <VStack gap={2}>
        <Heading level={4}>Decoded JWT Role Context</Heading>
        {claims ? (
          <List hasDividers density="compact">
            <ListItem
              label="Principal & Role"
              description={
                <Text type="supporting" color="secondary">
                  {claims.name} ({claims.email}) · {claims.department}
                </Text>
              }
              endContent={<Code>{claims.role}</Code>}
            />
            <ListItem
              label="Department PO Budget Cap"
              description={
                <Text type="supporting" color="secondary">
                  Cost Center {claims.cost_center} · Issuer {claims.iss}
                </Text>
              }
              endContent={
                <Text weight="semibold" hasTabularNumbers>
                  {formatUsd(claims.po_cap_usd)}
                </Text>
              }
            />
            <ListItem
              label="Discount & Freight Bounds"
              description={
                <Text type="supporting" color="secondary">
                  Token ID {claims.jti}
                </Text>
              }
              endContent={
                <Text hasTabularNumbers>
                  Max {claims.max_discount_pct}% · Air{' '}
                  {formatUsd(claims.expedited_cap_usd)}
                </Text>
              }
            />
          </List>
        ) : (
          <Text color="secondary">
            JWT signature invalid or malformed; no trusted claims decoded.
          </Text>
        )}
      </VStack>

      <Divider />

      <VStack gap={3}>
        <Heading level={4}>MCP JSON-RPC 2.0 Trace</Heading>
        <CodeBlock
          title="Request · tools/call"
          language="json"
          code={requestJson}
          size="sm"
          width="100%"
          maxHeight={240}
          hasCopyButton
        />
        <CodeBlock
          title="Gateway Response"
          language="json"
          code={responseJson}
          size="sm"
          width="100%"
          maxHeight={240}
          hasCopyButton
        />
      </VStack>
    </VStack>
  );
}
