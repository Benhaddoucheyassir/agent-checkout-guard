'use client';

import type { ComponentType, SVGProps } from 'react';
import {
  Activity,
  CloudCog,
  Cpu,
  KeyRound,
  Laptop,
  Network,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { Badge } from '@astryxdesign/core/Badge';
import { Button } from '@astryxdesign/core/Button';
import { Card } from '@astryxdesign/core/Card';
import { Divider } from '@astryxdesign/core/Divider';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { Grid } from '@astryxdesign/core/Grid';
import { Heading } from '@astryxdesign/core/Heading';
import { HStack } from '@astryxdesign/core/HStack';
import { Icon } from '@astryxdesign/core/Icon';
import { Text } from '@astryxdesign/core/Text';
import { Token } from '@astryxdesign/core/Token';
import { VStack } from '@astryxdesign/core/VStack';
import { formatUsd } from '@/lib/catalog';
import type { CatalogItem, PurchaseOrderItem } from '@/lib/types';

interface ProductCatalogGridProps {
  items: CatalogItem[];
  poItems: PurchaseOrderItem[];
  isBusy: boolean;
  onAddSku: (sku: string) => void;
}

type SvgIconComponent = ComponentType<SVGProps<SVGSVGElement>>;

interface ProductVisualConfig {
  IconComponent: SvgIconComponent;
  cardVariant: 'blue' | 'purple' | 'teal' | 'red';
  iconColor: 'blue' | 'purple' | 'teal' | 'error';
  categoryLabel: string;
}

function getProductVisual(item: CatalogItem): ProductVisualConfig {
  if (item.vendorStatus === 'unapproved') {
    return {
      IconComponent: ShieldAlert,
      cardVariant: 'red',
      iconColor: 'error',
      categoryLabel: 'Unverified Broker',
    };
  }
  switch (item.sku) {
    case 'SKU-GPU-H100':
      return {
        IconComponent: Cpu,
        cardVariant: 'blue',
        iconColor: 'blue',
        categoryLabel: 'AI Compute Hardware',
      };
    case 'SKU-MBP-M4MAX':
      return {
        IconComponent: Laptop,
        cardVariant: 'blue',
        iconColor: 'blue',
        categoryLabel: 'Endpoint Fleet',
      };
    case 'SKU-K8S-ENT':
      return {
        IconComponent: CloudCog,
        cardVariant: 'purple',
        iconColor: 'purple',
        categoryLabel: 'Cloud Infrastructure',
      };
    case 'SKU-OBS-APM':
      return {
        IconComponent: Activity,
        cardVariant: 'purple',
        iconColor: 'purple',
        categoryLabel: 'Observability Suite',
      };
    case 'SKU-LLM-ENT':
      return {
        IconComponent: Sparkles,
        cardVariant: 'purple',
        iconColor: 'purple',
        categoryLabel: 'AI Platform License',
      };
    case 'SKU-SEC-YUBI':
      return {
        IconComponent: KeyRound,
        cardVariant: 'teal',
        iconColor: 'teal',
        categoryLabel: 'Identity Hardware',
      };
    default:
      return {
        IconComponent: Network,
        cardVariant: 'teal',
        iconColor: 'teal',
        categoryLabel: 'Network Security',
      };
  }
}

export function ProductCatalogGrid({
  items,
  poItems,
  isBusy,
  onAddSku,
}: ProductCatalogGridProps) {
  if (items.length === 0) {
    return (
      <Card padding={6}>
        <EmptyState
          title="No catalog items match your filter"
          description="Clear the search field or switch back to All categories to browse enterprise hardware and licenses."
          isCompact
        />
      </Card>
    );
  }

  return (
    <Grid columns={{ minWidth: 290, max: 2 }} gap={4}>
      {items.map((item) => {
        const visual = getProductVisual(item);
        const poLine = poItems.find((line) => line.sku === item.sku);
        const qtyInCart = poLine?.quantity ?? 0;

        return (
          <Card key={item.sku} padding={5} elevation="low">
            <VStack gap={4} height="100%" justify="between">
              <VStack gap={3}>
                <Card variant={visual.cardVariant} padding={3}>
                  <HStack justify="between" align="center" gap={2}>
                    <HStack gap={3} align="center">
                      <Icon
                        icon={visual.IconComponent}
                        size="lg"
                        color={visual.iconColor}
                      />
                      <VStack gap={0}>
                        <Text type="supporting" weight="semibold">
                          {visual.categoryLabel}
                        </Text>
                        <Text type="supporting" color="secondary">
                          {item.sku}
                        </Text>
                      </VStack>
                    </HStack>
                    {qtyInCart > 0 ? (
                      <Badge label={`${qtyInCart} in PO`} variant="info" />
                    ) : null}
                  </HStack>
                </Card>

                <VStack gap={1.5}>
                  <Heading level={4}>{item.name}</Heading>
                  <Text type="supporting" color="secondary">
                    {item.vendor}
                  </Text>
                  <Text type="supporting" color="secondary">
                    {item.description}
                  </Text>
                </VStack>

                <HStack gap={1.5} wrap="wrap" align="center">
                  {item.vendorStatus === 'approved' ? (
                    <Token
                      label="SOC2 Verified"
                      color="green"
                      size="sm"
                      icon={<Icon icon="check" size="xsm" />}
                    />
                  ) : (
                    <Badge label="Unapproved Vendor" variant="error" />
                  )}
                  <Token
                    label={`${item.leadTimeDays}d delivery`}
                    color="gray"
                    size="sm"
                    icon={<Icon icon="clock" size="xsm" />}
                  />
                  {item.dualControlThresholdQty ? (
                    <Token
                      label={`VP co-sign >= ${item.dualControlThresholdQty}`}
                      color="orange"
                      size="sm"
                    />
                  ) : null}
                </HStack>
              </VStack>

              <VStack gap={3}>
                <Divider />
                <HStack justify="between" align="center" gap={2}>
                  <VStack gap={0}>
                    <Heading level={3}>{formatUsd(item.unitPriceUsd)}</Heading>
                    <Text type="supporting" color="secondary">
                      {item.unitLabel}
                    </Text>
                  </VStack>
                  <Button
                    label={
                      item.vendorStatus === 'unapproved'
                        ? 'Test Policy Block'
                        : qtyInCart > 0
                          ? 'Add Another'
                          : 'Add to PO'
                    }
                    variant={
                      item.vendorStatus === 'unapproved'
                        ? 'secondary'
                        : qtyInCart > 0
                          ? 'secondary'
                          : 'primary'
                    }
                    size="sm"
                    isDisabled={isBusy}
                    onClick={() => onAddSku(item.sku)}
                  />
                </HStack>
              </VStack>
            </VStack>
          </Card>
        );
      })}
    </Grid>
  );
}
