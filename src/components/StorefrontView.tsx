'use client';

import { useState } from 'react';
import { ReceiptText, ShieldCheck, Truck } from 'lucide-react';
import { Badge } from '@astryxdesign/core/Badge';
import { Button } from '@astryxdesign/core/Button';
import { Card } from '@astryxdesign/core/Card';
import { Divider } from '@astryxdesign/core/Divider';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { Grid } from '@astryxdesign/core/Grid';
import { Heading } from '@astryxdesign/core/Heading';
import { HStack } from '@astryxdesign/core/HStack';
import { Icon } from '@astryxdesign/core/Icon';
import { Layout, LayoutContent, LayoutPanel } from '@astryxdesign/core/Layout';
import { List, ListItem } from '@astryxdesign/core/List';
import { ProgressBar } from '@astryxdesign/core/ProgressBar';
import { Section } from '@astryxdesign/core/Section';
import {
  SegmentedControl,
  SegmentedControlItem,
} from '@astryxdesign/core/SegmentedControl';
import { Selector } from '@astryxdesign/core/Selector';
import { Text } from '@astryxdesign/core/Text';
import { TextInput } from '@astryxdesign/core/TextInput';
import { Token } from '@astryxdesign/core/Token';
import { VStack } from '@astryxdesign/core/VStack';
import { CopilotPanel } from '@/components/CopilotPanel';
import { PolicyGateCard } from '@/components/PolicyGateCard';
import { ProductCatalogGrid } from '@/components/ProductCatalogGrid';
import {
  CATALOG_ITEMS,
  EXPEDITED_SHIPPING_FEE_USD,
  ROLE_PROFILES,
  VERIFIED_DISCOUNT_CODES,
  formatUsd,
} from '@/lib/catalog';
import type {
  CatalogCategory,
  CopilotMessage,
  CopilotScenario,
  McpTraceEntry,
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
  onSwitchRole: (role: RoleId) => void;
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
  onSwitchRole,
  onDismissAlert,
}: StorefrontViewProps) {
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [promoCodeInput, setPromoCodeInput] = useState('Q4-ENTERPRISE-10');

  const profile = ROLE_PROFILES[activeRole];
  const budgetRatio =
    profile.poCapUsd > 0 ? poState.totalUsd / profile.poCapUsd : 0;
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

  const promoPresetOptions = [
    ...Object.values(VERIFIED_DISCOUNT_CODES).map((d) => ({
      value: d.code,
      label: `${d.code} (${d.percentOff}% verified MSA)`,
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
            <Card padding={5} elevation="low">
              <VStack gap={4}>
                <HStack justify="between" align="start" wrap="wrap" gap={3}>
                  <VStack gap={1}>
                    <HStack gap={2} align="center" wrap="wrap">
                      <Heading level={1}>Enterprise IT &amp; Cloud Storefront</Heading>
                      <Token
                        label="MCP Spend Guard Active"
                        color="green"
                        size="sm"
                        icon={<Icon icon={ShieldCheck} size="xsm" />}
                      />
                    </HStack>
                    <Text color="secondary">
                      Signed in as {profile.actorName} · {profile.department} (
                      {profile.costCenter}) · Max Rebate {profile.maxDiscountPct}%
                      · 24h Air Cap {formatUsd(profile.expeditedShippingCapUsd)}
                    </Text>
                  </VStack>
                  <Badge label={poState.poNumber} variant="neutral" />
                </HStack>

                <ProgressBar
                  label={`Active Purchase Order Spend (${profile.label})`}
                  value={Math.min(poState.totalUsd, profile.poCapUsd)}
                  max={profile.poCapUsd}
                  variant={budgetVariant}
                  hasValueLabel
                  formatValueLabel={() =>
                    `${formatUsd(poState.totalUsd)} of ${formatUsd(profile.poCapUsd)} department limit`
                  }
                />
              </VStack>
            </Card>

            {latestAlertTrace && latestAlertTrace.verdict !== 'ALLOW' ? (
              <PolicyGateCard
                trace={latestAlertTrace}
                activeRole={activeRole}
                onInspectTrace={onInspectTrace}
                onSwitchRole={onSwitchRole}
                onDismiss={onDismissAlert}
              />
            ) : null}

            <Section padding={0} variant="transparent">
              <VStack gap={4}>
                <HStack justify="between" align="center" wrap="wrap" gap={3}>
                  <VStack gap={0.5}>
                    <Heading level={2}>Hardware &amp; Software Catalog</Heading>
                    <Text type="supporting" color="secondary">
                      SOC2-verified enterprise suppliers with real-time policy
                      validation at checkout.
                    </Text>
                  </VStack>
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
                      <SegmentedControlItem
                        value="unverified"
                        label="Unverified"
                      />
                    </SegmentedControl>
                    <TextInput
                      label="Search catalog"
                      isLabelHidden
                      placeholder="Search hardware or vendors…"
                      value={searchQuery}
                      onChange={setSearchQuery}
                      startIcon="search"
                      size="sm"
                      width={220}
                      hasClear
                    />
                  </HStack>
                </HStack>

                <ProductCatalogGrid
                  items={filteredCatalog}
                  poItems={poState.items}
                  isBusy={isBusy}
                  onAddSku={onAddSku}
                />
              </VStack>
            </Section>

            <Card padding={5} elevation="low">
              <VStack gap={5}>
                <HStack justify="between" align="center" wrap="wrap" gap={2}>
                  <HStack gap={2} align="center">
                    <Icon icon={ReceiptText} size="md" color="accent" />
                    <Heading level={2}>
                      Purchase Order Summary ({poState.poNumber})
                    </Heading>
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

                {poState.items.length > 0 ? (
                  <List hasDividers density="balanced">
                    {poState.items.map((item) => (
                      <ListItem
                        key={item.sku}
                        itemKey={item.sku}
                        label={item.name}
                        description={
                          <Text type="supporting" color="secondary">
                            {item.vendor} · {formatUsd(item.unitPriceUsd)} each
                          </Text>
                        }
                        endContent={
                          <HStack gap={3} align="center">
                            <HStack gap={1} align="center">
                              <Button
                                label={`Decrease ${item.name}`}
                                variant="secondary"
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
                                label={`Increase ${item.name}`}
                                variant="secondary"
                                size="sm"
                                isDisabled={isBusy}
                                onClick={() => onAddSku(item.sku)}
                              >
                                +
                              </Button>
                            </HStack>
                            <Text weight="semibold" hasTabularNumbers>
                              {formatUsd(item.unitPriceUsd * item.quantity)}
                            </Text>
                          </HStack>
                        }
                      />
                    ))}
                  </List>
                ) : (
                  <EmptyState
                    title="Your Purchase Order is empty"
                    description="Select any hardware or cloud license card above, or run an AI Buyer Copilot simulation on the right."
                    isCompact
                  />
                )}

                <Divider />

                <Grid columns={{ minWidth: 260, max: 2 }} gap={5}>
                  <VStack gap={4}>
                    <VStack gap={2}>
                      <Text type="label" weight="semibold">
                        Corporate Rebate &amp; Promo Guardrail
                      </Text>
                      <Selector
                        label="Choose a rebate preset"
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
                          label="Discount code"
                          isLabelHidden
                          value={promoCodeInput}
                          onChange={setPromoCodeInput}
                          size="sm"
                          width="100%"
                        />
                        <Button
                          label="Apply Code"
                          variant="secondary"
                          size="sm"
                          isDisabled={
                            isBusy || promoCodeInput.trim().length === 0
                          }
                          onClick={() => {
                            const pct = promoCodeInput.includes('35')
                              ? 35
                              : undefined;
                            onApplyDiscountCode(promoCodeInput, pct);
                          }}
                        />
                      </HStack>
                    </VStack>

                    <VStack gap={2}>
                      <HStack gap={1.5} align="center">
                        <Icon icon={Truck} size="sm" color="secondary" />
                        <Text type="label" weight="semibold">
                          Fulfillment SLA
                        </Text>
                      </HStack>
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
                          label="Standard ($0)"
                        />
                        <SegmentedControlItem
                          value="expedited_air"
                          label={`24h Air (+${formatUsd(EXPEDITED_SHIPPING_FEE_USD)})`}
                        />
                      </SegmentedControl>
                    </VStack>
                  </VStack>

                  <Card padding={4} variant="muted">
                    <VStack gap={3}>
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
                          Order Total
                        </Text>
                        <Heading level={2}>
                          {formatUsd(poState.totalUsd)}
                        </Heading>
                      </HStack>

                      {poState.escalationTicketId ? (
                        <Token
                          label={`Held under ${poState.escalationTicketId}`}
                          color="orange"
                          size="sm"
                        />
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
            </Card>
          </VStack>
        </LayoutContent>
      }
      end={
        <LayoutPanel
          width={400}
          hasDivider
          padding={5}
          isScrollable
          label="AI Buyer Copilot"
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
