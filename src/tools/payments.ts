import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { InvoiceNinjaClient } from "../client.js";
import { compactObject, errorResult, jsonResult } from "../format.js";

const invoicePaymentSchema = z.object({
  invoice_id: z.string().min(1).describe("Invoice hashed ID"),
  amount: z.number().positive().describe("Amount to apply to this invoice"),
});

export function registerPaymentTools(server: McpServer, client: InvoiceNinjaClient): void {
  server.registerTool(
    "list_payments",
    {
      title: "List Payments",
      description: "List or filter recorded payments by client, payment number, or status.",
      inputSchema: {
        client_id: z.string().optional().describe("Filter by client hashed ID"),
        number: z.string().optional().describe("Filter by payment number"),
        filter: z.string().optional().describe("Search across amount, date, and custom values"),
        status: z
          .string()
          .optional()
          .describe("Comma-separated status filter: active, archived, deleted"),
        sort: z
          .string()
          .optional()
          .describe("Sort column and direction, e.g. 'date|desc'"),
        include: z
          .string()
          .optional()
          .describe("Comma-separated child relations, e.g. 'client,invoices'"),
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
        const res = await client.get("/api/v1/payments", compactObject(args));
        return jsonResult(res);
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  server.registerTool(
    "get_payment",
    {
      title: "Get Payment",
      description: "Fetch a single payment by hashed ID.",
      inputSchema: {
        payment_id: z.string().min(1).describe("The payment hashed ID"),
        include: z
          .string()
          .optional()
          .describe("Comma-separated child relations (defaults to 'client,invoices')"),
      },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async ({ payment_id, include }) => {
      try {
        const res = await client.get(
          `/api/v1/payments/${encodeURIComponent(payment_id)}`,
          { include: include ?? "client,invoices" }
        );
        return jsonResult(res);
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  server.registerTool(
    "record_payment",
    {
      title: "Record Payment",
      description:
        "Record a full or partial payment against one or more invoices (or a client). If invoice_id is given without client_id or amount, the invoice is looked up automatically to apply its remaining balance.",
      inputSchema: {
        client_id: z
          .string()
          .optional()
          .describe("Client hashed ID (auto-resolved if invoice_id is provided)"),
        invoice_id: z
          .string()
          .optional()
          .describe("Single invoice hashed ID to apply the payment to"),
        invoices: z
          .array(invoicePaymentSchema)
          .optional()
          .describe("Multiple invoice allocations [{ invoice_id, amount }]"),
        amount: z
          .number()
          .positive()
          .optional()
          .describe("Payment amount (defaults to invoice balance when invoice_id is provided)"),
        date: z.string().optional().describe("Payment date (YYYY-MM-DD)"),
        type_id: z
          .string()
          .optional()
          .describe(
            "Payment type ID: 1=Bank Transfer, 2=Cash, 3=Debit, 4=ACH, 5=Visa, 6=MasterCard, 7=Amex, 13=PayPal, 15=Check, 25=Venmo, 31=Crypto, 33=Zelle"
          ),
        transaction_reference: z
          .string()
          .optional()
          .describe("Gateway or bank transaction reference"),
        private_notes: z.string().optional().describe("Internal payment notes"),
        number: z.string().optional().describe("Custom payment number"),
        email_receipt: z
          .boolean()
          .optional()
          .describe("If true, email payment receipt to the client"),
      },
      annotations: { destructiveHint: false, openWorldHint: true },
    },
    async ({
      client_id,
      invoice_id,
      invoices,
      amount,
      date,
      type_id,
      transaction_reference,
      private_notes,
      number,
      email_receipt,
    }) => {
      try {
        let resolvedClientId = client_id;
        let resolvedAmount = amount;
        let resolvedInvoices = invoices;

        if (invoice_id) {
          if (!resolvedClientId || resolvedAmount === undefined) {
            const invRes = await client.get<{
              data?: { client_id?: string; balance?: number; amount?: number };
            }>(`/api/v1/invoices/${encodeURIComponent(invoice_id)}`);
            const inv = invRes?.data;
            if (!resolvedClientId) {
              resolvedClientId = inv?.client_id;
            }
            if (resolvedAmount === undefined) {
              const balance = inv?.balance ?? inv?.amount;
              if (typeof balance === "number" && balance > 0) {
                resolvedAmount = balance;
              }
            }
          }
          if (!resolvedInvoices && resolvedAmount !== undefined) {
            resolvedInvoices = [{ invoice_id, amount: resolvedAmount }];
          }
        }

        if (!resolvedClientId) {
          return errorResult(
            new Error("client_id is required (or pass invoice_id so client_id can be resolved)")
          );
        }
        if (resolvedAmount === undefined) {
          if (resolvedInvoices && resolvedInvoices.length > 0) {
            resolvedAmount = resolvedInvoices.reduce((sum, item) => sum + item.amount, 0);
          } else {
            return errorResult(
              new Error("amount is required (or pass invoice_id with an open balance)")
            );
          }
        }

        const query =
          email_receipt !== undefined
            ? { email_receipt: email_receipt ? "true" : "false" }
            : undefined;

        const res = await client.post(
          "/api/v1/payments",
          compactObject({
            client_id: resolvedClientId,
            amount: resolvedAmount,
            invoices: resolvedInvoices,
            date,
            type_id,
            transaction_reference,
            private_notes,
            number,
          }),
          query
        );
        return jsonResult(res);
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  server.registerTool(
    "delete_payment",
    {
      title: "Delete Payment",
      description: "Delete a payment by hashed ID.",
      inputSchema: {
        payment_id: z.string().min(1).describe("The payment hashed ID to delete"),
      },
      annotations: { destructiveHint: true, openWorldHint: true },
    },
    async ({ payment_id }) => {
      try {
        const res = await client.delete(`/api/v1/payments/${encodeURIComponent(payment_id)}`);
        return jsonResult(res);
      } catch (err) {
        return errorResult(err);
      }
    }
  );
}
