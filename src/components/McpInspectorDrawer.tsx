'use client';

import { Button } from '@astryxdesign/core/Button';
import { Drawer } from '@astryxdesign/core/Drawer';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { Heading } from '@astryxdesign/core/Heading';
import { HStack } from '@astryxdesign/core/HStack';
import { Selector } from '@astryxdesign/core/Selector';
import { Text } from '@astryxdesign/core/Text';
import { VStack } from '@astryxdesign/core/VStack';
import { PolicyTraceDetail } from '@/components/PolicyTraceDetail';
import type { McpTraceEntry, RoleId } from '@/lib/types';

interface McpInspectorDrawerProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  traces: McpTraceEntry[];
  selectedTraceId: string | null;
  onSelectTrace: (traceId: string) => void;
  activeRole: RoleId;
  onSwitchRole: (role: RoleId) => void;
}

export function McpInspectorDrawer({
  isOpen,
  onOpenChange,
  traces,
  selectedTraceId,
  onSelectTrace,
  activeRole,
  onSwitchRole,
}: McpInspectorDrawerProps) {
  const activeTrace =
    traces.find((t) => t.traceId === selectedTraceId) ?? traces[0] ?? null;

  const traceOptions = traces.map((trace) => ({
    value: trace.traceId,
    label: `${trace.traceId} · ${trace.toolName} (${trace.verdict})`,
    description: `${trace.actorName} · ${trace.latencyMs}ms`,
  }));

  return (
    <Drawer
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      label="MCP Protocol & Policy Inspector"
      side="end"
      width={600}
      padding={5}
    >
      <VStack gap={4}>
        <HStack justify="between" align="center" gap={2}>
          <VStack gap={0.5}>
            <Heading level={2}>MCP Policy Inspector</Heading>
            <Text type="supporting" color="secondary">
              Intercepted JSON-RPC 2.0 tool execution trace &amp; JWT role policy evaluation
            </Text>
          </VStack>
          <Button
            label="Close"
            variant="ghost"
            size="sm"
            onClick={() => onOpenChange(false)}
          />
        </HStack>

        {traces.length > 1 && activeTrace ? (
          <Selector
            label="Select captured MCP trace"
            value={activeTrace.traceId}
            options={traceOptions}
            onChange={(val) => {
              if (val) onSelectTrace(val);
            }}
            size="sm"
            width="100%"
          />
        ) : null}

        {activeTrace ? (
          <PolicyTraceDetail
            trace={activeTrace}
            activeRole={activeRole}
            onSwitchRole={onSwitchRole}
          />
        ) : (
          <EmptyState
            title="No MCP traces recorded yet"
            description="Run an AI Copilot scenario or add an item to your Purchase Order to inspect the JSON-RPC policy evaluation."
            isCompact
          />
        )}
      </VStack>
    </Drawer>
  );
}
