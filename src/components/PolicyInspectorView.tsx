'use client';

import { useState } from 'react';
import { Badge } from '@astryxdesign/core/Badge';
import { Button } from '@astryxdesign/core/Button';
import { Card } from '@astryxdesign/core/Card';
import { Code } from '@astryxdesign/core/Code';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { Grid } from '@astryxdesign/core/Grid';
import { Heading } from '@astryxdesign/core/Heading';
import { HStack } from '@astryxdesign/core/HStack';
import { Layout, LayoutContent, LayoutPanel } from '@astryxdesign/core/Layout';
import { Section } from '@astryxdesign/core/Section';
import {
  SegmentedControl,
  SegmentedControlItem,
} from '@astryxdesign/core/SegmentedControl';
import { StatusDot } from '@astryxdesign/core/StatusDot';
import { Table } from '@astryxdesign/core/Table';
import { Text } from '@astryxdesign/core/Text';
import { VStack } from '@astryxdesign/core/VStack';
import { PolicyTraceDetail } from '@/components/PolicyTraceDetail';
import { ROLE_ORDER, ROLE_PROFILES, formatUsd } from '@/lib/catalog';
import type { McpTraceEntry, PolicyVerdict, RoleId } from '@/lib/types';

interface PolicyInspectorViewProps {
  traces: McpTraceEntry[];
  selectedTraceId: string | null;
  onSelectTrace: (traceId: string) => void;
  activeRole: RoleId;
  onSwitchRole: (role: RoleId) => void;
}

type VerdictFilter = 'ALL' | PolicyVerdict;

export function PolicyInspectorView({
  traces,
  selectedTraceId,
  onSelectTrace,
  activeRole,
  onSwitchRole,
}: PolicyInspectorViewProps) {
  const [verdictFilter, setVerdictFilter] = useState<VerdictFilter>('ALL');

  const filteredTraces =
    verdictFilter === 'ALL'
      ? traces
      : traces.filter((t) => t.verdict === verdictFilter);

  const selectedTrace =
    traces.find((t) => t.traceId === selectedTraceId) ??
    filteredTraces[0] ??
    traces[0] ??
    null;

  const allowCount = traces.filter((t) => t.verdict === 'ALLOW').length;
  const escalateCount = traces.filter((t) => t.verdict === 'ESCALATE').length;
  const blockCount = traces.filter((t) => t.verdict === 'BLOCK').length;

  const traceColumns = [
    {
      key: 'traceId',
      header: 'Tool Call',
      renderCell: (trace: McpTraceEntry) => (
        <VStack gap={0.5}>
          <Code>{trace.toolName}</Code>
          <Text type="supporting" color="secondary">
            {trace.traceId} ·{' '}
            {trace.source === 'ai_copilot' ? 'AI Buyer Copilot' : 'Storefront UI'}
          </Text>
        </VStack>
      ),
    },
    {
      key: 'actorRole',
      header: 'JWT Identity',
      renderCell: (trace: McpTraceEntry) => (
        <VStack gap={0.5}>
          <Text weight="medium">{trace.actorName}</Text>
          <Text type="supporting" color="secondary">
            {ROLE_PROFILES[trace.actorRole].label}
          </Text>
        </VStack>
      ),
    },
    {
      key: 'verdict',
      header: 'Verdict',
      renderCell: (trace: McpTraceEntry) =>
        trace.verdict === 'ALLOW' ? (
          <HStack gap={1.5} align="center">
            <StatusDot variant="success" label="Allowed" />
            <Text>ALLOW</Text>
          </HStack>
        ) : (
          <Badge
            label={trace.verdict}
            variant={trace.verdict === 'BLOCK' ? 'error' : 'warning'}
          />
        ),
    },
    {
      key: 'latencyMs',
      header: 'Latency',
      renderCell: (trace: McpTraceEntry) => (
        <Text hasTabularNumbers color="secondary">
          {trace.latencyMs}ms
        </Text>
      ),
    },
    {
      key: 'action',
      header: '',
      renderCell: (trace: McpTraceEntry) => (
        <Button
          label={selectedTrace?.traceId === trace.traceId ? 'Inspecting' : 'Inspect'}
          variant={selectedTrace?.traceId === trace.traceId ? 'primary' : 'secondary'}
          size="sm"
          onClick={() => onSelectTrace(trace.traceId)}
        />
      ),
    },
  ];

  const roleMatrixRows = ROLE_ORDER.map((roleId) => {
    const p = ROLE_PROFILES[roleId];
    return {
      id: roleId,
      role: p.label,
      actor: `${p.actorName} (${p.costCenter})`,
      poCap: formatUsd(p.poCapUsd),
      maxDiscount: `${p.maxDiscountPct}% verified MSA`,
      expeditedCap: formatUsd(p.expeditedShippingCapUsd),
      dualControl: p.canApproveDualControl ? 'Authorized' : 'VP Escalation Required',
      isCurrent: roleId === activeRole,
    };
  });

  const roleColumns = [
    {
      key: 'role',
      header: 'JWT Role Claim',
      renderCell: (row: (typeof roleMatrixRows)[number]) => (
        <HStack gap={2} align="center">
          <Text weight={row.isCurrent ? 'semibold' : 'normal'}>{row.role}</Text>
          {row.isCurrent ? <Badge label="Active" variant="info" /> : null}
        </HStack>
      ),
    },
    { key: 'poCap', header: 'PO Cap (POL-004)' },
    { key: 'maxDiscount', header: 'Max Rebate (POL-003B)' },
    { key: 'expeditedCap', header: '24h Air Cap (POL-005)' },
    { key: 'dualControl', header: 'GPU Dual-Control (POL-006)' },
    {
      key: 'switch',
      header: '',
      renderCell: (row: (typeof roleMatrixRows)[number]) => (
        <Button
          label={row.isCurrent ? 'Selected' : 'Assume Role'}
          variant={row.isCurrent ? 'ghost' : 'secondary'}
          size="sm"
          isDisabled={row.isCurrent}
          onClick={() => onSwitchRole(row.id)}
        />
      ),
    },
  ];

  return (
    <Layout
      height="fill"
      content={
        <LayoutContent padding={6}>
          <VStack gap={6}>
            <VStack gap={1}>
              <Heading level={1}>Live MCP Protocol &amp; Policy Inspector</Heading>
              <Text color="secondary">
                Deterministic audit trail of every JSON-RPC 2.0 tool call, JWT claim check,
                and guardrail enforcement decision across the procurement session.
              </Text>
            </VStack>

            <Grid columns={{ minWidth: 160, max: 4 }} gap={4}>
              <Card padding={4}>
                <VStack gap={1}>
                  <Text type="supporting" color="secondary">
                    Total MCP Calls
                  </Text>
                  <Heading level={2}>{traces.length}</Heading>
                </VStack>
              </Card>
              <Card padding={4}>
                <VStack gap={1}>
                  <HStack gap={1.5} align="center">
                    <StatusDot variant="success" label="Allowed" />
                    <Text type="supporting" color="secondary">
                      Allowed
                    </Text>
                  </HStack>
                  <Heading level={2}>{allowCount}</Heading>
                </VStack>
              </Card>
              <Card padding={4}>
                <VStack gap={1}>
                  <HStack gap={1.5} align="center">
                    <StatusDot variant="warning" label="Escalated" />
                    <Text type="supporting" color="secondary">
                      Escalated
                    </Text>
                  </HStack>
                  <Heading level={2}>{escalateCount}</Heading>
                </VStack>
              </Card>
              <Card padding={4}>
                <VStack gap={1}>
                  <HStack gap={1.5} align="center">
                    <StatusDot variant="error" label="Blocked" />
                    <Text type="supporting" color="secondary">
                      Blocked
                    </Text>
                  </HStack>
                  <Heading level={2}>{blockCount}</Heading>
                </VStack>
              </Card>
            </Grid>

            <Section padding={0} variant="transparent">
              <VStack gap={3}>
                <HStack justify="between" align="center" wrap="wrap" gap={3}>
                  <Heading level={3}>Intercepted Tool-Call Traces</Heading>
                  <SegmentedControl
                    value={verdictFilter}
                    onChange={(v) => setVerdictFilter(v as VerdictFilter)}
                    label="Filter traces by verdict"
                    size="sm"
                  >
                    <SegmentedControlItem value="ALL" label="All" />
                    <SegmentedControlItem value="ALLOW" label="Allowed" />
                    <SegmentedControlItem value="ESCALATE" label="Escalated" />
                    <SegmentedControlItem value="BLOCK" label="Blocked" />
                  </SegmentedControl>
                </HStack>

                <Table
                  data={filteredTraces}
                  columns={traceColumns}
                  idKey="traceId"
                  hasHover
                  emptyState={
                    <EmptyState
                      title="No traces match this verdict filter"
                      description="Trigger an AI Copilot scenario or switch the verdict filter to view captured MCP envelopes."
                      isCompact
                    />
                  }
                />
              </VStack>
            </Section>

            <Section padding={0} variant="transparent">
              <VStack gap={3}>
                <VStack gap={0.5}>
                  <Heading level={3}>Deterministic JWT Role Policy Matrix</Heading>
                  <Text type="supporting" color="secondary">
                    Hard-block rules POL-001 (JWT Integrity), POL-002 (SOC2 Vendor Allowlist),
                    and POL-003A (Discount Injection Guard) apply uniformly across all roles.
                  </Text>
                </VStack>
                <Table
                  data={roleMatrixRows}
                  columns={roleColumns}
                  idKey="id"
                  density="balanced"
                />
              </VStack>
            </Section>
          </VStack>
        </LayoutContent>
      }
      end={
        <LayoutPanel
          width={480}
          hasDivider
          padding={5}
          isScrollable
          label="Selected MCP Trace Inspector"
        >
          {selectedTrace ? (
            <PolicyTraceDetail
              trace={selectedTrace}
              activeRole={activeRole}
              onSwitchRole={onSwitchRole}
            />
          ) : (
            <EmptyState
              title="Select a trace to inspect"
              description="Click Inspect on any row in the MCP Execution Trace Log to inspect rule checks and JSON-RPC 2.0 envelopes."
              isCompact
            />
          )}
        </LayoutPanel>
      }
    />
  );
}
