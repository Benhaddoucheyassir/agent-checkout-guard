'use client';

import { AppShell } from '@astryxdesign/core/AppShell';
import { Heading } from '@astryxdesign/core/Heading';
import { Section } from '@astryxdesign/core/Section';
import { Text } from '@astryxdesign/core/Text';
import { VStack } from '@astryxdesign/core/VStack';

export default function HomePage() {
  return (
    <AppShell>
      <Section padding={6} maxWidth={960}>
        <VStack gap={2}>
          <Heading level={1}>Agent Checkout Guard</Heading>
          <Text color="secondary">
            B2B Procurement Storefront &amp; MCP Policy Guardrail workspace.
          </Text>
        </VStack>
      </Section>
    </AppShell>
  );
}
