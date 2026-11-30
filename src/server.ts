import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { InvoiceNinjaClient } from "./client.js";
import { registerClientTools } from "./tools/clients.js";
import { registerInvoiceTools } from "./tools/invoices.js";
import { registerPaymentTools } from "./tools/payments.js";
import { registerProductTools } from "./tools/products.js";

export function createInvoicingServer(client: InvoiceNinjaClient): McpServer {
  const server = new McpServer({
    name: "invoiceninja-invoicing-mcp",
    version: "0.1.0",
  });

  registerClientTools(server, client);
  registerInvoiceTools(server, client);
  registerPaymentTools(server, client);
  registerProductTools(server, client);

  return server;
}
