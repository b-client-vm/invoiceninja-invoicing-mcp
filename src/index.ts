#!/usr/bin/env node

import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { InvoiceNinjaClient } from "./client.js";
import { createInvoicingServer } from "./server.js";

async function main(): Promise<void> {
  let client: InvoiceNinjaClient;
  try {
    client = InvoiceNinjaClient.fromEnv();
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[invoiceninja-invoicing-mcp] Configuration error: ${message}`);
    console.error(
      "[invoiceninja-invoicing-mcp] Set INVOICING_API_TOKEN (and optionally INVOICING_BASE_URL, defaults to https://invoicing.co)."
    );
    process.exit(1);
  }

  const server = createInvoicingServer(client);
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error("[invoiceninja-invoicing-mcp] Fatal error:", err);
  process.exit(1);
});
