import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { InvoiceNinjaClient } from "../client.js";
import { compactObject, errorResult, jsonResult } from "../format.js";

const lineItemSchema = z.object({
  product_key: z.string().optional().describe("Product or service name/code"),
  notes: z.string().optional().describe("Line item description"),
  cost: z.number().describe("Unit price"),
  quantity: z.number().positive().default(1).describe("Quantity (default 1)"),
  discount: z.number().optional().describe("Line-level discount"),
  is_amount_discount: z
    .boolean()
    .optional()
    .describe("True for fixed discount amount, false for percentage"),
  tax_name1: z.string().optional().describe("First tax name"),
  tax_rate1: z.number().optional().describe("First tax rate percentage"),
  tax_name2: z.string().optional().describe("Second tax name"),
  tax_rate2: z.number().optional().describe("Second tax rate percentage"),
  type_id: z
    .string()
    .optional()
    .describe("1=product, 2=service, 3=unpaid gateway fee, 4=paid gateway fee, 5=late fee, 6=expense"),
});

const emailTemplateEnum = z.enum([
  "email_template_invoice",
  "email_template_quote",
  "email_template_credit",
  "email_template_payment",
  "email_template_payment_partial",
  "email_template_statement",
  "email_template_reminder1",
  "email_template_reminder2",
  "email_template_reminder3",
  "email_template_reminder_endless",
  "email_template_custom1",
  "email_template_custom2",
  "email_template_custom3",
]);

export function registerInvoiceTools(server: McpServer, client: InvoiceNinjaClient): void {
  server.registerTool(
    "list_invoices",
    {
      title: "List Invoices",
      description:
        "List or filter invoices by client, status, invoice number, date range, or overdue state.",
      inputSchema: {
        client_id: z.string().optional().describe("Filter by client hashed ID"),
        client_status: z
          .string()
          .optional()
          .describe("Comma-separated status strings: all, paid, unpaid, overdue"),
        status_id: z
          .enum(["1", "2", "3", "4", "5", "6"])
          .optional()
          .describe(
            "Numeric status ID: 1=Draft, 2=Sent, 3=Partial, 4=Paid, 5=Cancelled, 6=Reversed"
          ),
        status: z
          .string()
          .optional()
          .describe("Record lifecycle state: active, archived, deleted"),
        number: z.string().optional().describe("Filter by invoice number"),
        filter: z
          .string()
          .optional()
          .describe("Search across number, po_number, date, amount, balance, custom values"),
        date: z.string().optional().describe("Invoices on or after date (YYYY-MM-DD)"),
        date_range: z
          .string()
          .optional()
          .describe("Date range filter formatted as 'YYYY-MM-DD:YYYY-MM-DD'"),
        overdue: z.boolean().optional().describe("When true, filter to overdue invoices"),
        sort: z
          .string()
          .optional()
          .describe("Sort column and direction, e.g. 'date|desc' or 'number|asc'"),
        include: z
          .string()
          .optional()
          .describe("Comma-separated child relations, e.g. 'client,invitations,payments'"),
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
        const res = await client.get(
          "/api/v1/invoices",
          compactObject({
            ...args,
            overdue: args.overdue ? "true" : undefined,
          })
        );
        return jsonResult(res);
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  server.registerTool(
    "get_invoice",
    {
      title: "Get Invoice",
      description: "Fetch full details for a single invoice by hashed ID.",
      inputSchema: {
        invoice_id: z.string().min(1).describe("The invoice hashed ID"),
        include: z
          .string()
          .optional()
          .describe(
            "Comma-separated child relations (defaults to 'client,invitations,payments')"
          ),
      },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async ({ invoice_id, include }) => {
      try {
        const res = await client.get(
          `/api/v1/invoices/${encodeURIComponent(invoice_id)}`,
          { include: include ?? "client,invitations,payments" }
        );
        return jsonResult(res);
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  server.registerTool(
    "create_invoice",
    {
      title: "Create Invoice",
      description:
        "Create a new invoice for a client with line items, optional terms/notes/taxes, and optional immediate actions (send_email, mark_sent, paid).",
      inputSchema: {
        client_id: z.string().min(1).describe("The client hashed ID"),
        line_items: z.array(lineItemSchema).min(1).describe("Invoice line items"),
        number: z.string().optional().describe("Custom invoice number (auto-generated if omitted)"),
        po_number: z.string().optional().describe("Purchase order number"),
        date: z.string().optional().describe("Invoice date (YYYY-MM-DD)"),
        due_date: z.string().optional().describe("Due date (YYYY-MM-DD)"),
        partial: z.number().optional().describe("Required deposit / partial payment amount"),
        partial_due_date: z.string().optional().describe("Due date for partial/deposit amount"),
        discount: z.number().optional().describe("Invoice-level discount"),
        is_amount_discount: z
          .boolean()
          .optional()
          .describe("True for fixed discount amount, false for percentage"),
        uses_inclusive_taxes: z.boolean().optional().describe("Whether taxes are inclusive"),
        tax_name1: z.string().optional().describe("Invoice tax 1 name"),
        tax_rate1: z.number().optional().describe("Invoice tax 1 rate percentage"),
        tax_name2: z.string().optional().describe("Invoice tax 2 name"),
        tax_rate2: z.number().optional().describe("Invoice tax 2 rate percentage"),
        terms: z.string().optional().describe("Invoice terms shown to client"),
        public_notes: z.string().optional().describe("Public notes shown on invoice"),
        private_notes: z.string().optional().describe("Internal notes not shown to client"),
        footer: z.string().optional().describe("Invoice footer text"),
        send_email: z
          .boolean()
          .optional()
          .describe("If true, immediately email the invoice to the client"),
        mark_sent: z
          .boolean()
          .optional()
          .describe("If true, mark invoice status as Sent without emailing"),
        paid: z.boolean().optional().describe("If true, immediately mark the invoice as paid"),
        amount_paid: z
          .number()
          .optional()
          .describe("Immediately record this payment amount on creation"),
      },
      annotations: { destructiveHint: false, openWorldHint: true },
    },
    async ({ send_email, mark_sent, paid, amount_paid, ...body }) => {
      try {
        const query = compactObject({
          send_email: send_email ? "true" : undefined,
          mark_sent: mark_sent ? "true" : undefined,
          paid: paid ? "true" : undefined,
          amount_paid,
        });
        const res = await client.post("/api/v1/invoices", compactObject(body), query);
        return jsonResult(res);
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  server.registerTool(
    "update_invoice",
    {
      title: "Update Invoice",
      description:
        "Update an existing invoice's line items, dates, notes, terms, or trigger status actions.",
      inputSchema: {
        invoice_id: z.string().min(1).describe("The invoice hashed ID"),
        client_id: z.string().optional().describe("Client hashed ID"),
        line_items: z.array(lineItemSchema).optional().describe("Updated line items"),
        number: z.string().optional().describe("Invoice number"),
        po_number: z.string().optional().describe("Purchase order number"),
        date: z.string().optional().describe("Invoice date (YYYY-MM-DD)"),
        due_date: z.string().optional().describe("Due date (YYYY-MM-DD)"),
        partial: z.number().optional().describe("Deposit / partial amount"),
        partial_due_date: z.string().optional().describe("Deposit / partial due date"),
        discount: z.number().optional().describe("Invoice-level discount"),
        is_amount_discount: z.boolean().optional().describe("True for fixed amount discount"),
        uses_inclusive_taxes: z.boolean().optional().describe("Whether taxes are inclusive"),
        tax_name1: z.string().optional().describe("Invoice tax 1 name"),
        tax_rate1: z.number().optional().describe("Invoice tax 1 rate percentage"),
        tax_name2: z.string().optional().describe("Invoice tax 2 name"),
        tax_rate2: z.number().optional().describe("Invoice tax 2 rate percentage"),
        terms: z.string().optional().describe("Invoice terms"),
        public_notes: z.string().optional().describe("Public notes"),
        private_notes: z.string().optional().describe("Private notes"),
        footer: z.string().optional().describe("Invoice footer"),
        send_email: z.boolean().optional().describe("Save and send invoice via email"),
        mark_sent: z.boolean().optional().describe("Save and mark invoice as sent"),
        paid: z.boolean().optional().describe("Save and mark invoice as paid"),
        amount_paid: z.number().optional().describe("Save and record this paid amount"),
        cancel: z.boolean().optional().describe("Save and mark invoice as cancelled"),
      },
      annotations: { idempotentHint: true, openWorldHint: true },
    },
    async ({ invoice_id, send_email, mark_sent, paid, amount_paid, cancel, ...body }) => {
      try {
        const query = compactObject({
          send_email: send_email ? "true" : undefined,
          mark_sent: mark_sent ? "true" : undefined,
          paid: paid ? "true" : undefined,
          amount_paid,
          cancel: cancel ? "true" : undefined,
        });
        const res = await client.put(
          `/api/v1/invoices/${encodeURIComponent(invoice_id)}`,
          compactObject(body),
          query
        );
        return jsonResult(res);
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  server.registerTool(
    "send_invoice",
    {
      title: "Send Invoice",
      description:
        "Email an invoice to its client contacts. Supports default template sending or custom subject, body, CC email, and reminder templates.",
      inputSchema: {
        invoice_id: z.string().min(1).describe("The invoice hashed ID to email"),
        template: emailTemplateEnum
          .optional()
          .describe("Email template (default 'email_template_invoice')"),
        subject: z.string().optional().describe("Optional custom email subject"),
        body: z.string().optional().describe("Optional custom email body"),
        cc_email: z.string().email().optional().describe("Optional CC email address"),
      },
      annotations: { destructiveHint: false, openWorldHint: true },
    },
    async ({ invoice_id, template, subject, body, cc_email }) => {
      try {
        if (subject !== undefined || body !== undefined || cc_email !== undefined || template !== undefined) {
          const res = await client.post("/api/v1/emails", compactObject({
            entity: "invoice",
            entity_id: invoice_id,
            template: template ?? "email_template_invoice",
            subject,
            body,
            cc_email,
          }));
          return jsonResult(res);
        }

        const res = await client.post("/api/v1/invoices/bulk", {
          action: "email",
          ids: [invoice_id],
        });
        return jsonResult(res);
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  server.registerTool(
    "mark_invoice_paid",
    {
      title: "Mark Invoice Paid",
      description:
        "Mark one or more invoices as paid in full. For partial payments, payment methods, transaction references, or emailing payment receipts, use record_payment instead.",
      inputSchema: {
        invoice_ids: z
          .array(z.string().min(1))
          .min(1)
          .describe("One or more invoice hashed IDs to mark as paid"),
      },
      annotations: { idempotentHint: true, openWorldHint: true },
    },
    async ({ invoice_ids }) => {
      try {
        const res = await client.post("/api/v1/invoices/bulk", {
          action: "mark_paid",
          ids: invoice_ids,
        });
        return jsonResult(res);
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  server.registerTool(
    "invoice_action",
    {
      title: "Invoice Bulk / Lifecycle Action",
      description:
        "Run a lifecycle action on one or more invoices: mark_sent, mark_paid, cancel, archive, delete, restore, clone_to_invoice, clone_to_quote, auto_bill, email, or send_email.",
      inputSchema: {
        action: z
          .enum([
            "mark_sent",
            "mark_paid",
            "cancel",
            "archive",
            "delete",
            "restore",
            "clone_to_invoice",
            "clone_to_quote",
            "auto_bill",
            "email",
            "send_email",
          ])
          .describe("Action to execute on the invoice IDs"),
        invoice_ids: z
          .array(z.string().min(1))
          .min(1)
          .describe("One or more invoice hashed IDs"),
        email_type: z
          .enum([
            "invoice",
            "quote",
            "credit",
            "payment",
            "payment_partial",
            "statement",
            "reminder1",
            "reminder2",
            "reminder3",
            "reminder_endless",
            "custom1",
            "custom2",
            "custom3",
          ])
          .optional()
          .describe("Email template type when action is 'send_email'"),
      },
      annotations: { openWorldHint: true },
    },
    async ({ action, invoice_ids, email_type }) => {
      try {
        const res = await client.post(
          "/api/v1/invoices/bulk",
          compactObject({
            action,
            ids: invoice_ids,
            email_type,
          })
        );
        return jsonResult(res);
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  server.registerTool(
    "delete_invoice",
    {
      title: "Delete Invoice",
      description: "Delete (soft-delete) an invoice by hashed ID.",
      inputSchema: {
        invoice_id: z.string().min(1).describe("The invoice hashed ID to delete"),
      },
      annotations: { destructiveHint: true, openWorldHint: true },
    },
    async ({ invoice_id }) => {
      try {
        const res = await client.delete(`/api/v1/invoices/${encodeURIComponent(invoice_id)}`);
        return jsonResult(res);
      } catch (err) {
        return errorResult(err);
      }
    }
  );
}
