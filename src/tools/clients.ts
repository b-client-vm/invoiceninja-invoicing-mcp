import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { InvoiceNinjaClient } from "../client.js";
import { compactObject, errorResult, jsonResult } from "../format.js";

const contactSchema = z.object({
  id: z.string().optional().describe("Existing contact hashed ID (when updating)"),
  first_name: z.string().optional().describe("Contact first name"),
  last_name: z.string().optional().describe("Contact last name"),
  email: z.string().email().optional().describe("Contact email address"),
  phone: z.string().optional().describe("Contact phone number"),
  send_email: z
    .boolean()
    .optional()
    .describe("Whether this contact should receive invoice/payment emails"),
});

export function registerClientTools(server: McpServer, client: InvoiceNinjaClient): void {
  server.registerTool(
    "ping",
    {
      title: "Ping Invoice Ninja API",
      description: "Verify API connectivity and authentication credentials.",
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async () => {
      try {
        const res = await client.get("/api/v1/ping");
        return jsonResult(res);
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  server.registerTool(
    "list_clients",
    {
      title: "List Clients",
      description:
        "List or search clients in Invoice Ninja with optional filtering, sorting, and pagination.",
      inputSchema: {
        filter: z
          .string()
          .optional()
          .describe("Broad search across client name, id_number, contact name, and email"),
        name: z.string().optional().describe("Filter by client name"),
        email: z.string().optional().describe("Filter by client contact email"),
        number: z.string().optional().describe("Filter by client number"),
        id_number: z.string().optional().describe("Filter by client ID / tax number"),
        status: z
          .string()
          .optional()
          .describe("Comma-separated status filter: active, archived, deleted"),
        balance: z
          .string()
          .optional()
          .describe("Filter by balance using operator:value, e.g. 'gt:0' or 'gte:100'"),
        sort: z
          .string()
          .optional()
          .describe("Sort column and direction, e.g. 'name|asc' or 'balance|desc'"),
        include: z
          .string()
          .optional()
          .describe("Comma-separated child relations, e.g. 'contacts,documents'"),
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
        const res = await client.get("/api/v1/clients", compactObject(args));
        return jsonResult(res);
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  server.registerTool(
    "get_client",
    {
      title: "Get Client",
      description: "Fetch a single client by its hashed ID.",
      inputSchema: {
        client_id: z.string().min(1).describe("The client hashed ID"),
        include: z
          .string()
          .optional()
          .describe("Comma-separated child relations, e.g. 'contacts,documents,system_logs'"),
      },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async ({ client_id, include }) => {
      try {
        const res = await client.get(
          `/api/v1/clients/${encodeURIComponent(client_id)}`,
          compactObject({ include })
        );
        return jsonResult(res);
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  server.registerTool(
    "create_client",
    {
      title: "Create Client",
      description:
        "Create a new client in Invoice Ninja with optional contacts and billing address.",
      inputSchema: {
        name: z.string().min(1).describe("Client company or full name"),
        contacts: z
          .array(contactSchema)
          .optional()
          .describe("Client contacts (first_name, last_name, email, phone, send_email)"),
        phone: z.string().optional().describe("Client primary phone number"),
        website: z.string().optional().describe("Client website URL"),
        address1: z.string().optional().describe("Billing street address line 1"),
        address2: z.string().optional().describe("Billing street address line 2"),
        city: z.string().optional().describe("Billing city"),
        state: z.string().optional().describe("Billing state / province"),
        postal_code: z.string().optional().describe("Billing postal / ZIP code"),
        country_id: z
          .number()
          .int()
          .optional()
          .describe("ISO numeric country ID (e.g. 840 for US). Alternative to country_code."),
        country_code: z
          .string()
          .optional()
          .describe("ISO 3166-2 or 3166-3 country code (e.g. 'US', 'GB')"),
        vat_number: z.string().optional().describe("Client VAT number"),
        id_number: z.string().optional().describe("Client tax ID or business registration number"),
        number: z.string().optional().describe("Custom client number"),
        private_notes: z.string().optional().describe("Internal notes not visible to client"),
        is_tax_exempt: z.boolean().optional().describe("Whether client is tax exempt"),
      },
      annotations: { destructiveHint: false, openWorldHint: true },
    },
    async (args) => {
      try {
        const payload = compactObject({
          ...args,
          contacts: args.contacts ?? [],
        });
        const res = await client.post("/api/v1/clients", payload);
        return jsonResult(res);
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  server.registerTool(
    "update_client",
    {
      title: "Update Client",
      description:
        "Update an existing client by hashed ID. If contacts is omitted, existing contacts are automatically fetched and preserved so they are not dropped.",
      inputSchema: {
        client_id: z.string().min(1).describe("The client hashed ID to update"),
        name: z.string().optional().describe("Client company or full name"),
        contacts: z
          .array(contactSchema)
          .optional()
          .describe("Full list of client contacts (replaces existing contacts when provided)"),
        phone: z.string().optional().describe("Client primary phone number"),
        website: z.string().optional().describe("Client website URL"),
        address1: z.string().optional().describe("Billing street address line 1"),
        address2: z.string().optional().describe("Billing street address line 2"),
        city: z.string().optional().describe("Billing city"),
        state: z.string().optional().describe("Billing state / province"),
        postal_code: z.string().optional().describe("Billing postal / ZIP code"),
        country_id: z.number().int().optional().describe("ISO numeric country ID"),
        country_code: z.string().optional().describe("ISO 3166-2 or 3166-3 country code"),
        vat_number: z.string().optional().describe("Client VAT number"),
        id_number: z.string().optional().describe("Client tax ID or registration number"),
        number: z.string().optional().describe("Client number"),
        private_notes: z.string().optional().describe("Internal notes"),
        is_tax_exempt: z.boolean().optional().describe("Whether client is tax exempt"),
      },
      annotations: { idempotentHint: true, openWorldHint: true },
    },
    async ({ client_id, contacts, ...fields }) => {
      try {
        let resolvedContacts = contacts;
        if (resolvedContacts === undefined) {
          const existing = await client.get<{ data?: { contacts?: unknown[] } }>(
            `/api/v1/clients/${encodeURIComponent(client_id)}`,
            { include: "contacts" }
          );
          if (Array.isArray(existing?.data?.contacts)) {
            resolvedContacts = existing.data.contacts as z.infer<typeof contactSchema>[];
          }
        }
        const payload = compactObject({
          ...fields,
          contacts: resolvedContacts,
        });
        const res = await client.put(
          `/api/v1/clients/${encodeURIComponent(client_id)}`,
          payload
        );
        return jsonResult(res);
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  server.registerTool(
    "delete_client",
    {
      title: "Delete Client",
      description:
        "Soft-delete a client by hashed ID (marks deleted without permanently purging).",
      inputSchema: {
        client_id: z.string().min(1).describe("The client hashed ID to delete"),
      },
      annotations: { destructiveHint: true, openWorldHint: true },
    },
    async ({ client_id }) => {
      try {
        const res = await client.delete(`/api/v1/clients/${encodeURIComponent(client_id)}`);
        return jsonResult(res);
      } catch (err) {
        return errorResult(err);
      }
    }
  );
}
