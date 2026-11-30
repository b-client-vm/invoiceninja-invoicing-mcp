import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { InvoiceNinjaClient } from "../client.js";
import { compactObject, errorResult, jsonResult } from "../format.js";

export function registerProductTools(server: McpServer, client: InvoiceNinjaClient): void {
  server.registerTool(
    "list_products",
    {
      title: "List Products",
      description: "List or search products/services in the catalog.",
      inputSchema: {
        filter: z.string().optional().describe("Filter by product name"),
        product_key: z.string().optional().describe("Filter by exact product key"),
        status: z
          .string()
          .optional()
          .describe("Comma-separated status filter: active, archived, deleted"),
        sort: z.string().optional().describe("Sort column and direction, e.g. 'product_key|asc'"),
        page: z.number().int().min(1).optional().describe("Page number (default 1)"),
        per_page: z
          .number()
          .int()
          .min(1)
          .max(100)
          .optional()
          .describe("Results per page (default 20)"),
      },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async (args) => {
      try {
        const res = await client.get("/api/v1/products", compactObject(args));
        return jsonResult(res);
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  server.registerTool(
    "create_product",
    {
      title: "Create Product",
      description: "Create a reusable product or service item for invoices.",
      inputSchema: {
        product_key: z.string().min(1).describe("Product key / name"),
        notes: z.string().optional().describe("Default line item description"),
        price: z.number().optional().describe("Unit sale price"),
        cost: z.number().optional().describe("Unit cost"),
        quantity: z.number().optional().describe("Default quantity"),
        tax_name1: z.string().optional().describe("Default tax 1 name"),
        tax_rate1: z.number().optional().describe("Default tax 1 rate percentage"),
      },
      annotations: { destructiveHint: false, openWorldHint: true },
    },
    async (args) => {
      try {
        const res = await client.post("/api/v1/products", compactObject(args));
        return jsonResult(res);
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  server.registerTool(
    "update_product",
    {
      title: "Update Product",
      description: "Update an existing product or service by hashed ID.",
      inputSchema: {
        product_id: z.string().min(1).describe("Product hashed ID"),
        product_key: z.string().optional().describe("Product key / name"),
        notes: z.string().optional().describe("Default line item description"),
        price: z.number().optional().describe("Unit sale price"),
        cost: z.number().optional().describe("Unit cost"),
        quantity: z.number().optional().describe("Default quantity"),
        tax_name1: z.string().optional().describe("Default tax 1 name"),
        tax_rate1: z.number().optional().describe("Default tax 1 rate percentage"),
      },
      annotations: { idempotentHint: true, openWorldHint: true },
    },
    async ({ product_id, ...fields }) => {
      try {
        const res = await client.put(
          `/api/v1/products/${encodeURIComponent(product_id)}`,
          compactObject(fields)
        );
        return jsonResult(res);
      } catch (err) {
        return errorResult(err);
      }
    }
  );
}
