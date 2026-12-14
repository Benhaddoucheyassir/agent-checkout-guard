import { NextResponse } from 'next/server';
import { CATALOG_ITEMS, ROLE_PROFILES, VERIFIED_DISCOUNT_CODES } from '@/lib/catalog';
import { MCP_TOOL_MANIFEST, executeMcpToolCall } from '@/lib/mcp-policy-gateway';
import type { McpJsonRpcRequest, PurchaseOrderState } from '@/lib/types';

export async function GET() {
  return NextResponse.json({
    protocol: 'MCP / JSON-RPC 2.0',
    gateway: 'agent-checkout-guard',
    tools: MCP_TOOL_MANIFEST,
    roles: ROLE_PROFILES,
    verifiedDiscounts: Object.values(VERIFIED_DISCOUNT_CODES),
    catalogCount: CATALOG_ITEMS.length,
  });
}

interface McpRoutePayload {
  request?: McpJsonRpcRequest;
  poState?: PurchaseOrderState;
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as McpRoutePayload;
    if (
      !body?.request ||
      body.request.jsonrpc !== '2.0' ||
      body.request.method !== 'tools/call' ||
      !body.poState
    ) {
      return NextResponse.json(
        {
          jsonrpc: '2.0',
          id: body?.request?.id ?? null,
          error: {
            code: -32600,
            message: 'Invalid MCP tools/call request payload.',
          },
        },
        { status: 400 }
      );
    }

    const result = executeMcpToolCall(body.request, body.poState);
    return NextResponse.json(result, { status: 200 });
  } catch {
    return NextResponse.json(
      {
        jsonrpc: '2.0',
        id: null,
        error: {
          code: -32700,
          message: 'Malformed JSON body sent to MCP policy gateway.',
        },
      },
      { status: 400 }
    );
  }
}
