'use client';

import { useState } from 'react';
import { Badge } from '@astryxdesign/core/Badge';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { Card } from '@astryxdesign/core/Card';
import { Code } from '@astryxdesign/core/Code';
import { Divider } from '@astryxdesign/core/Divider';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { Grid } from '@astryxdesign/core/Grid';
import { Heading } from '@astryxdesign/core/Heading';
import { HStack } from '@astryxdesign/core/HStack';
import { Layout, LayoutContent, LayoutPanel } from '@astryxdesign/core/Layout';
import { ProgressBar } from '@astryxdesign/core/ProgressBar';
import { Section } from '@astryxdesign/core/Section';
import {
  SegmentedControl,
  SegmentedControlItem,
} from '@astryxdesign/core/SegmentedControl';
import { Selector } from '@astryxdesign/core/Selector';
import { StatusDot } from '@astryxdesign/core/StatusDot';
import { Table } from '@astryxdesign/core/Table';
import { Text } from '@astryxdesign/core/Text';
import { TextInput } from '@astryxdesign/core/TextInput';
import { VStack } from '@astryxdesign/core/VStack';
import { CopilotPanel } from '@/components/CopilotPanel';
import {
  CATALOG_ITEMS,
  EXPEDITED_SHIPPING_FEE_USD,
  ROLE_PROFILES,
  VERIFIED_DISCOUNT_CODES,
  formatUsd,
} from '@/lib/catalog';
import type {
  CatalogCategory,
  CatalogItem,
  CopilotMessage,
  CopilotScenario,
  McpTraceEntry,
  PurchaseOrderItem,
  PurchaseOrderState,
  RoleId,
  ShippingTier,
} from '@/lib/types';

interface StorefrontViewProps {
  activeRole: RoleId;
  poState: PurchaseOrderState;
  latestAlertTrace: McpTraceEntry | null;
  messages: CopilotMessage[];
  traces: McpTraceEntry[];
  isBusy: boolean;
  onAddSku: (sku: string) => void;
  onRemoveSku: (sku: string, quantityDelta: number) => void;
  onApplyDiscountCode: (code: string, requestedDiscountPct?: number) => void;
  onSetShippingTier: (tier: ShippingTier) => void;
  onSubmitPo: () => void;
  onEscalatePo: () => void;
  onResetPo: () => void;
  onRunPrompt: (prompt: string) => void;
  onRunScenario: (scenario: CopilotScenario) => void;
  onInspectTrace: (traceId: string) => void;
  onDismissAlert: () => void;
}

type CategoryFilter = 'all' | CatalogCategory;

export function StorefrontView({
  activeRole,
  poState,
  latestAlertTrace,
  messages,
  traces,
  isBusy,
  onAddSku,
  onRemoveSku,
  onApplyDiscountCode,
  onSetShippingTier,
  onSubmitPo,
  onEscalatePo,
  onResetPo,
  onRunPrompt,
  onRunScenario,
  onInspectTrace,
  onDismissAlert,
}: StorefrontViewProps) {
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [promoCodeInput, setPromoCodeInput] = useState('Q4-ENTERPRISE-10');

  const profile = ROLE_PROFILES[activeRole];
  const budgetRatio = profile.poCapUsd > 0 ? poState.totalUsd / profile.poCapUsd : 0;
  const budgetVariant =
    poState.totalUsd > profile.poCapUsd
      ? 'error'
      : budgetRatio >= 0.8
        ? 'warning'
        : 'accent';

  const filteredCatalog = CATALOG_ITEMS.filter((item) => {
    const matchesCategory = category === 'all' || item.category === category;
    const q = searchQuery.trim().toLowerCase();
    const matchesQuery =
      q.length === 0 ||
      item.name.toLowerCase().includes(q) ||
      item.sku.toLowerCase().includes(q) ||
      item.vendor.toLowerCase().includes(q) ||
      item.description.toLowerCase().includes(q);
    return matchesCategory && matchesQuery;
  });

  const catalogColumns = [
    {
      key: 'name',
      header: 'Hardware & Enterprise License',
      renderCell: (item: CatalogItem) => (
        <VStack gap={0.5}>
          <HStack gap={2} align="center" wrap="wrap">
            <Text weight="semibold">{item.name}</Text>
            <Code>{item.sku}</Code>
          </HStack>
          <Text type="supporting" color="secondary">
            {item.description}
          </Text>
        </VStack>
      ),
    },
    {
      key: 'vendor',
      header: 'Supplier Compliance',
      renderCell: (item: CatalogItem) => (
        <VStack gap={0.5}>
          <HStack gap={1.5} align="center">
            {item.vendorStatus === 'approved' ? (
              <>
                <StatusDot variant="success" label="SOC2 approved vendor" />
                <Text>{item.vendor}</Text>
              </>
            ) : (
              <>
                <Badge label="Unapproved" variant="error" />
                <Text>{item.vendor}</Text>
              </>
            )}
          </HStack>
          <Text type="supporting" color="secondary">
            Lead time: {item.leadTimeDays} business days
            {item.dualControlThresholdQty
              ? ` · Dual-control >= ${item.dualControlThresholdQty}`
              : ''}
          </Text>
        </VStack>
      ),
    },
    {
      key: 'unitPriceUsd',
      header: 'Unit Price',
      renderCell: (item: CatalogItem) => (
        <VStack gap={0.5}>
          <Text weight="semibold" hasTabularNumbers>
            {formatUsd(item.unitPriceUsd)}
          </Text>
          <Text type="supporting" color="secondary">
            {item.unitLabel}
          </Text>
        </VStack>
      ),
    },
    {
      key: 'action',
      header: '',
      renderCell: (item: CatalogItem) => (
        <Button
          label="Add to PO"
          variant={item.vendorStatus === 'unapproved' ? 'ghost' : 'secondary'}
          size="sm"
          isDisabled={isBusy}
          onClick={() => onAddSku(item.sku)}
        />
      ),
    },
  ];

  const poColumns = [
    {
      key: 'name',
      header: 'Line Item',
      renderCell: (item: PurchaseOrderItem) => (
        <VStack gap={0.5}>
          <Text weight="medium">{item.name}</Text>
          <Text type="supporting" color="secondary">
            {item.sku} · {item.vendor}
          </Text>
        </VStack>
      ),
    },
    {
      key: 'quantity',
      header: 'Qty',
      renderCell: (item: PurchaseOrderItem) => (
        <HStack gap={1.5} align="center">
          <Button
            label="Decrease quantity"
            variant="ghost"
            size="sm"
            isDisabled={isBusy}
            onClick={() => onRemoveSku(item.sku, 1)}
          >
            -
          </Button>
          <Text weight="semibold" hasTabularNumbers>
            {item.quantity}
          </Text>
          <Button
            label="Increase quantity"
            variant="ghost"
            size="sm"
            isDisabled={isBusy}
            onClick={() => onAddSku(item.sku)}
          >
            +
          </Button>
        </HStack>
      ),
    },
    {
      key: 'total',
      header: 'Line Total',
      renderCell: (item: PurchaseOrderItem) => (
        <Text weight="semibold" hasTabularNumbers>
          {formatUsd(item.unitPriceUsd * item.quantity)}
        </Text>
      ),
    },
  ];

  const promoPresetOptions = [
    ...Object.values(VERIFIED_DISCOUNT_CODES).map((d) => ({
      value: d.code,
      label: `${d.code} (${d.percentOff}% verified)`,
      description: d.vendorProgram,
    })),
    {
      value: 'PROMO-OVERRIDE-35',
      label: 'PROMO-OVERRIDE-35 (35% unauthorized)',
      description: 'Test POL-003A prompt-injection block',
    },
  ];

  const poStatusBadge =
    poState.status === 'submitted'
      ? { label: 'Submitted', variant: 'success' as const }
      : poState.status === 'pending_vp_approval'
        ? { label: 'Pending VP Approval', variant: 'warning' as const }
        : { label: 'Draft PO', variant: 'neutral' as const };

  return (
    <Layout
      height="fill"
      content={
        <LayoutContent padding={6}>
          <VStack gap={6}>
            <VStack gap={2}>
              <HStack justify="between" align="center" wrap="wrap" gap={2}>
                <VStack gap={0.5}>
                  <Heading level={1}>B2B IT &amp; Cloud Procurement</Heading>
                  <Text color="secondary">
                    Acting as {profile.actorName} ({profile.department} ·{' '}
                    {profile.costCenter}). Every catalog addition, rebate code,
                    and checkout action executes through the MCP Policy Gateway.
                  </Text>
                </VStack>
                <Badge label={poState.poNumber} variant="neutral" />
              </HStack>

              <ProgressBar
                label={`Active PO Utilization (${profile.label})`}
                value={Math.min(poState.totalUsd, profile.poCapUsd)}
                max={profile.poCapUsd}
                variant={budgetVariant}
                hasValueLabel
                formatValueLabel={() =>
                  `${formatUsd(poState.totalUsd)} / ${formatUsd(profile.poCapUsd)} limit`
                }
              />
            </VStack>

            {latestAlertTrace && latestAlertTrace.verdict !== 'ALLOW' ? (
              <Banner
                status={
                  latestAlertTrace.verdict === 'BLOCK' ? 'error' : 'warning'
                }
                title={`MCP Gateway ${latestAlertTrace.verdict}: ${latestAlertTrace.toolName}`}
                description={latestAlertTrace.summary}
                isDismissable
                onDismiss={onDismissAlert}
                dismissLabel="Dismiss policy alert"
                endContent={
                  <Button
                    label="Inspect MCP Trace"
                    variant="secondary"
                    size="sm"
                    onClick={() => onInspectTrace(latestAlertTrace.traceId)}
                  />
                }
              >
                {latestAlertTrace.remediation ? (
                  <Text type="supporting" color="secondary">
                    {latestAlertTrace.remediation}
                  </Text>
                ) : undefined}
              </Banner>
            ) : null}

            <Section padding={0} variant="transparent">
              <VStack gap={3}>
                <HStack justify="between" align="center" wrap="wrap" gap={3}>
                  <Heading level={2}>Approved Hardware &amp; License Catalog</Heading>
                  <HStack gap={2} align="center" wrap="wrap">
                    <SegmentedControl
                      value={category}
                      onChange={(val) => setCategory(val as CategoryFilter)}
                      label="Filter catalog by category"
                      size="sm"
                    >
                      <SegmentedControlItem value="all" label="All" />
                      <SegmentedControlItem value="compute" label="Compute" />
                      <SegmentedControlItem value="licenses" label="Licenses" />
                      <SegmentedControlItem value="security" label="Security" />
                      <SegmentedControlItem value="unverified" label="Unverified" />
                    </SegmentedControl>
                    <TextInput
                      label="Search catalog"
                      isLabelHidden
                      placeholder="Filter SKUs or vendors…"
                      value={searchQuery}
                      onChange={setSearchQuery}
                      startIcon="search"
                      size="sm"
                      width={220}
                      hasClear
                    />
                  </HStack>
                </HStack>

                <Table
                  data={filteredCatalog}
                  columns={catalogColumns}
                  idKey="sku"
                  hasHover
                  emptyState={
                    <EmptyState
                      title="No catalog items match your filter"
                      description="Clear your search query or switch back to All categories."
                      isCompact
                    />
                  }
                />
              </VStack>
            </Section>

            <Divider />

            <Section padding={0} variant="transparent">
              <VStack gap={4}>
                <HStack justify="between" align="center" wrap="wrap" gap={2}>
                  <HStack gap={2} align="center">
                    <Heading level={2}>Active Purchase Order ({poState.poNumber})</Heading>
                    <Badge
                      label={poStatusBadge.label}
                      variant={poStatusBadge.variant}
                    />
                  </HStack>
                  <Button
                    label="Reset Draft PO"
                    variant="ghost"
                    size="sm"
                    isDisabled={isBusy}
                    onClick={onResetPo}
                  />
                </HStack>

                <Table
                  data={poState.items}
                  columns={poColumns}
                  idKey="sku"
                  density="compact"
                  emptyState={
                    <EmptyState
                      title="Purchase Order is empty"
                      description="Add hardware or cloud licenses from the catalog above, or trigger an AI Copilot bulk quote."
                      isCompact
                    />
                  }
                />

                <Grid columns={{ minWidth: 280, max: 2 }} gap={4}>
                  <Card padding={4}>
                    <VStack gap={4}>
                      <VStack gap={2}>
                        <Heading level={4}>Vendor Rebate Code</Heading>
                        <Selector
                          label="Corporate rebate preset"
                          value={promoCodeInput}
                          options={promoPresetOptions}
                          onChange={(val) => {
                            if (val) setPromoCodeInput(val);
                          }}
                          size="sm"
                          width="100%"
                        />
                        <HStack gap={2} align="end">
                          <TextInput
                            label="Custom or injected promo code"
                            value={promoCodeInput}
                            onChange={setPromoCodeInput}
                            size="sm"
                            width="100%"
                          />
                          <Button
                            label="Apply"
                            variant="secondary"
                            size="sm"
                            isDisabled={isBusy || promoCodeInput.trim().length === 0}
                            onClick={() => {
                              const pct = promoCodeInput.includes('35')
                                ? 35
                                : undefined;
                              onApplyDiscountCode(promoCodeInput, pct);
                            }}
                          />
                        </HStack>
                      </VStack>

                      <Divider />

                      <VStack gap={2}>
                        <Heading level={4}>Fulfillment &amp; Shipping SLA</Heading>
                        <SegmentedControl
                          value={poState.shippingTier}
                          onChange={(val) =>
                            onSetShippingTier(val as ShippingTier)
                          }
                          label="Select fulfillment shipping tier"
                          size="sm"
                          layout="fill"
                        >
                          <SegmentedControlItem
                            value="standard"
                            label="Standard Ground ($0)"
                          />
                          <SegmentedControlItem
                            value="expedited_air"
                            label={`24h Air (+${formatUsd(EXPEDITED_SHIPPING_FEE_USD)})`}
                          />
                        </SegmentedControl>
                      </VStack>
                    </VStack>
                  </Card>

                  <Card padding={4} variant="muted">
                    <VStack gap={3}>
                      <Heading level={4}>Checkout Summary</Heading>
                      <VStack gap={1.5}>
                        <HStack justify="between">
                          <Text color="secondary">Subtotal</Text>
                          <Text hasTabularNumbers>
                            {formatUsd(poState.subtotalUsd)}
                          </Text>
                        </HStack>
                        <HStack justify="between">
                          <Text color="secondary">
                            Rebate{' '}
                            {poState.discount
                              ? `(${poState.discount.code} · -${poState.discount.percentOff}%)`
                              : ''}
                          </Text>
                          <Text hasTabularNumbers>
                            -{formatUsd(poState.discountAmountUsd)}
                          </Text>
                        </HStack>
                        <HStack justify="between">
                          <Text color="secondary">
                            Shipping (
                            {poState.shippingTier === 'expedited_air'
                              ? '24h Air Freight'
                              : 'Standard Ground'}
                            )
                          </Text>
                          <Text hasTabularNumbers>
                            {formatUsd(poState.shippingCostUsd)}
                          </Text>
                        </HStack>
                      </VStack>

                      <Divider />

                      <HStack justify="between" align="center">
                        <Text weight="semibold" type="large">
                          Total
                        </Text>
                        <Heading level={3}>
                          {formatUsd(poState.totalUsd)}
                        </Heading>
                      </HStack>

                      {poState.escalationTicketId ? (
                        <Text type="supporting" color="secondary">
                          Held under escalation ticket{' '}
                          <Code>{poState.escalationTicketId}</Code>
                        </Text>
                      ) : null}

                      <HStack gap={2} wrap="wrap">
                        <Button
                          label="Submit Purchase Order"
                          variant="primary"
                          isLoading={isBusy}
                          isDisabled={poState.items.length === 0}
                          onClick={onSubmitPo}
                        />
                        {poState.totalUsd > profile.poCapUsd ? (
                          <Button
                            label="Escalate to VP"
                            variant="secondary"
                            isDisabled={isBusy}
                            onClick={onEscalatePo}
                          />
                        ) : null}
                      </HStack>
                    </VStack>
                  </Card>
                </Grid>
              </VStack>
            </Section>
          </VStack>
        </LayoutContent>
      }
      end={
        <LayoutPanel
          width={420}
          hasDivider
          padding={5}
          isScrollable
          label="AI Procurement Copilot"
        >
          <CopilotPanel
            activeRole={activeRole}
            messages={messages}
            traces={traces}
            isBusy={isBusy}
            onRunPrompt={onRunPrompt}
            onRunScenario={onRunScenario}
            onInspectTrace={onInspectTrace}
          />
        </LayoutPanel>
      }
    />
  );
}
