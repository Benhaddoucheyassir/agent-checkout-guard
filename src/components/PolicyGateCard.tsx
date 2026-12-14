'use client';

import { FileCode2, ShieldAlert, ShieldCheck, ShieldEllipsis, UserCheck } from 'lucide-react';
import { Badge } from '@astryxdesign/core/Badge';
import { Button } from '@astryxdesign/core/Button';
import { Card } from '@astryxdesign/core/Card';
import { Divider } from '@astryxdesign/core/Divider';
import { Grid } from '@astryxdesign/core/Grid';
import { Heading } from '@astryxdesign/core/Heading';
import { HStack } from '@astryxdesign/core/HStack';
import { Icon } from '@astryxdesign/core/Icon';
import { Text } from '@astryxdesign/core/Text';
import { Token } from '@astryxdesign/core/Token';
import { VStack } from '@astryxdesign/core/VStack';
import { ROLE_PROFILES, formatUsd } from '@/lib/catalog';
import type { McpTraceEntry, RoleId } from '@/lib/types';

interface PolicyGateCardProps {
  trace: McpTraceEntry;
  activeRole: RoleId;
  onInspectTrace: (traceId: string) => void;
  onSwitchRole: (role: RoleId) => void;
  onDismiss: () => void;
}

export function PolicyGateCard({
  trace,
  activeRole,
  onInspectTrace,
  onSwitchRole,
  onDismiss,
}: PolicyGateCardProps) {
  const violatedRule =
    trace.ruleEvaluations.find((rule) => !rule.passed) ??
    trace.ruleEvaluations[0];

  const isHardBlock = trace.verdict === 'BLOCK';
  const currentProfile = ROLE_PROFILES[activeRole];
  const vpProfile = ROLE_PROFILES.vp_engineering;

  const isRoleUpgradeable =
    activeRole !== 'vp_engineering' &&
    trace.ruleEvaluations.some(
      (r) =>
        !r.passed &&
        (r.ruleId === 'POL-004' ||
          r.ruleId === 'POL-005' ||
          r.ruleId === 'POL-006' ||
          r.ruleId === 'POL-003B')
    );

  return (
    <Card
      padding={5}
      elevation="med"
      variant={isHardBlock ? 'red' : 'yellow'}
    >
      <VStack gap={4}>
        <HStack justify="between" align="start" gap={3}>
          <HStack gap={3} align="start">
            <Icon
              icon={isHardBlock ? ShieldAlert : ShieldEllipsis}
              size="lg"
              color={isHardBlock ? 'error' : 'warning'}
            />
            <VStack gap={1}>
              <HStack gap={2} align="center" wrap="wrap">
                <Badge
                  label={
                    isHardBlock
                      ? 'MCP Policy Gate · Blocked'
                      : 'MCP Policy Gate · Approval Required'
                  }
                  variant={isHardBlock ? 'error' : 'warning'}
                />
                {violatedRule ? (
                  <Token
                    label={`${violatedRule.ruleId} · ${violatedRule.ruleName}`}
                    color={isHardBlock ? 'red' : 'orange'}
                    size="sm"
                  />
                ) : null}
              </HStack>
              <Heading level={3}>{trace.summary}</Heading>
              {trace.remediation ? (
                <Text type="supporting" color="secondary">
                  {trace.remediation}
                </Text>
              ) : null}
            </VStack>
          </HStack>

          <Button
            label="Dismiss"
            variant="ghost"
            size="sm"
            onClick={onDismiss}
          />
        </HStack>

        <Grid columns={{ minWidth: 230, max: 2 }} gap={3}>
          <Card padding={4} variant="default">
            <VStack gap={2}>
              <HStack justify="between" align="center">
                <Text type="label" weight="semibold">
                  Active JWT Role
                </Text>
                <Badge label={currentProfile.actorName} variant="neutral" />
              </HStack>
              <Text weight="semibold">{currentProfile.label}</Text>
              <VStack gap={0.5}>
                <Text type="supporting" color="secondary">
                  PO Cap: {formatUsd(currentProfile.poCapUsd)} · Max Rebate:{' '}
                  {currentProfile.maxDiscountPct}%
                </Text>
                <Text type="supporting" color="secondary">
                  24h Air Cap: {formatUsd(currentProfile.expeditedShippingCapUsd)}
                </Text>
                {violatedRule ? (
                  <Text type="supporting" weight="semibold">
                    Triggered: {violatedRule.actualValue} vs{' '}
                    {violatedRule.threshold}
                  </Text>
                ) : null}
              </VStack>
            </VStack>
          </Card>

          <Card padding={4} variant="default">
            <VStack gap={2}>
              <HStack justify="between" align="center">
                <Text type="label" weight="semibold">
                  {isRoleUpgradeable
                    ? 'Escalation Authority'
                    : 'Zero-Trust Enforcement'}
                </Text>
                <Icon
                  icon={isRoleUpgradeable ? ShieldCheck : ShieldAlert}
                  size="sm"
                  color={isRoleUpgradeable ? 'success' : 'error'}
                />
              </HStack>
              {isRoleUpgradeable ? (
                <>
                  <Text weight="semibold">{vpProfile.label}</Text>
                  <VStack gap={0.5}>
                    <Text type="supporting" color="secondary">
                      PO Cap: {formatUsd(vpProfile.poCapUsd)} · Max Rebate:{' '}
                      {vpProfile.maxDiscountPct}%
                    </Text>
                    <Text type="supporting" color="secondary">
                      24h Air Cap: {formatUsd(vpProfile.expeditedShippingCapUsd)}{' '}
                      · Dual-Control Approved
                    </Text>
                    <Text type="supporting" weight="semibold">
                      Switch session JWT to approve and submit this PO.
                    </Text>
                  </VStack>
                </>
              ) : (
                <>
                  <Text weight="semibold">Hard Block Across All Roles</Text>
                  <VStack gap={0.5}>
                    <Text type="supporting" color="secondary">
                      Even VP Engineering cannot bypass unverified suppliers or
                      prompt-injected discount overrides.
                    </Text>
                    <Text type="supporting" weight="semibold">
                      PO state rolled back with zero mutation.
                    </Text>
                  </VStack>
                </>
              )}
            </VStack>
          </Card>
        </Grid>

        <Divider />

        <HStack justify="between" align="center" wrap="wrap" gap={2}>
          <HStack gap={2} wrap="wrap">
            <Button
              label="Inspect Raw MCP Payload"
              variant="primary"
              size="sm"
              icon={<Icon icon={FileCode2} size="sm" />}
              onClick={() => onInspectTrace(trace.traceId)}
            />
            {isRoleUpgradeable ? (
              <Button
                label="Switch to VP Engineering ($150k)"
                variant="secondary"
                size="sm"
                icon={<Icon icon={UserCheck} size="sm" />}
                onClick={() => onSwitchRole('vp_engineering')}
              />
            ) : null}
          </HStack>
          <Text type="supporting" color="secondary">
            Trace {trace.traceId} · {trace.latencyMs}ms gateway check
          </Text>
        </HStack>
      </VStack>
    </Card>
  );
}
