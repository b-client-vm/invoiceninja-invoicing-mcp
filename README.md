# invoiceninja-invoicing-mcp

Open-source MCP (Model Context Protocol) server for [Invoice Ninja v5](https://api-docs.invoicing.co/) (`invoicing.co` and self-hosted instances). Focused on day-to-day invoicing workflows: managing clients, creating/updating/sending invoices, marking invoices paid, recording payments, and managing products.

## What Works / What Doesn't

### Supported & Working
- **Connectivity (`ping`)**: Verifies `INVOICING_API_TOKEN` and `INVOICING_BASE_URL` against `/api/v1/ping` (verified live against `demo.invoiceninja.com`).
- **Clients (`list_clients`, `get_client`, `create_client`, `update_client`, `delete_client`)**: Search/filter/paginate clients, create clients with contacts and billing addresses, soft-delete, and update clients safely (`update_client` fetches and preserves existing `contacts` when omitted so Invoice Ninja doesn't wipe them). Verified live against `demo.invoiceninja.com`.
- **Invoices (`list_invoices`, `get_invoice`, `create_invoice`, `update_invoice`, `send_invoice`, `mark_invoice_paid`, `invoice_action`, `delete_invoice`)**: Filter by client, status, date range, or overdue state; create/update line items, taxes, discounts, and notes; trigger `send_email`/`mark_sent`/`paid` flags; run bulk/lifecycle actions (`mark_sent`, `mark_paid`, `cancel`, `archive`, `delete`, `restore`, `clone_to_invoice`, `clone_to_quote`, `auto_bill`, `email`, `send_email`); send default or custom subject/body/CC emails via `/api/v1/emails`. Core read/create/mark-sent/mark-paid/delete flow verified live against `demo.invoiceninja.com`; email dispatch and custom templates verified against unit/MCP protocol tests.
- **Payments (`list_payments`, `get_payment`, `record_payment`, `delete_payment`)**: List/inspect/delete payments and record full or partial payments with payment method (`type_id`), transaction reference, and `email_receipt`. `record_payment` auto-resolves `client_id` and open balance from `invoice_id` when omitted. Verified in unit/MCP protocol tests.
- **Products (`list_products`, `create_product`, `update_product`)**: Search, create, and update reusable line-item products/services. Verified live (`list_products`) and in unit tests.
- **Transport**: Stdio (`StdioServerTransport`) over Node.js >= 20, compatible with Claude Desktop, OpenCode, Cursor, and other MCP clients.

### Not Implemented Yet / Limitations
- **Other Invoice Ninja entities**: Quotes, credits, recurring invoices, expenses, vendors, purchase orders, projects, tasks, and time tracking are not implemented (`clone_to_quote` can convert an invoice into a quote, but there are no standalone quote/credit/expense tools yet).
- **PDF & file uploads/downloads**: Downloading binary invoice PDFs (`/api/v1/invoices/{id}/download`, `delivery_note`) and uploading attachments (`/upload`) are not exposed yet.
- **Payment refunds & gateway tokens**: `/api/v1/payments/refund` and stored payment tokens (`/api/v1/tokens`) are not implemented.
- **Reports, webhooks, and multi-company admin**: `/api/v1/reports/*`, webhook management, user/company settings, and client merging/purging are out of scope.
- **HTTP/SSE transport**: Only `stdio` transport is built in; remote Streamable HTTP hosting is not included yet (can be wrapped with an MCP HTTP proxy or added later).
- **Email delivery in sandbox**: Live email delivery (`send_invoice`) depends on your Invoice Ninja company mail/SMTP settings and was tested against mocked API responses rather than live email delivery.

## Setup

```bash
cd /projects/invoiceninja-invoicing-mcp
npm install
npm run build
```

Configure credentials via environment variables (never commit plaintext tokens):

- `INVOICING_API_TOKEN` (required): Invoice Ninja API token (`X-API-TOKEN`).
- `INVOICING_BASE_URL` (optional): API base URL. Defaults to `https://invoicing.co`. Use `https://demo.invoiceninja.com` (with `INVOICING_API_TOKEN=TOKEN`) for the public sandbox, or your self-hosted Invoice Ninja URL.

## MCP Client Configuration

```json
{
  "mcpServers": {
    "invoicing": {
      "command": "node",
      "args": ["/projects/invoiceninja-invoicing-mcp/dist/index.js"],
      "env": {
        "INVOICING_API_TOKEN": "YOUR_API_TOKEN"
      }
    }
  }
}
```

Test with the public Invoice Ninja demo sandbox:

```bash
INVOICING_API_TOKEN=TOKEN INVOICING_BASE_URL=https://demo.invoiceninja.com node /projects/invoiceninja-invoicing-mcp/dist/index.js
```

## Tool Reference

### Health
- `ping` — Verify API connectivity and credentials.

### Clients
- `list_clients` — List or search clients (`filter`, `name`, `email`, `number`, `id_number`, `status`, `balance`, `sort`, `include`, `page`, `per_page`).
- `get_client` — Fetch a client by hashed ID.
- `create_client` — Create a client with contacts, address, tax ID/VAT, and notes.
- `update_client` — Update a client; preserves existing `contacts` when omitted.
- `delete_client` — Soft-delete a client.

### Invoices
- `list_invoices` — Filter by `client_id`, `status_id` (`1`=Draft, `2`=Sent, `3`=Partial, `4`=Paid, `5`=Cancelled, `6`=Reversed), `client_status` (`all`/`paid`/`unpaid`/`overdue`), `date`, `date_range`, `overdue`, `number`, `filter`, `sort`, pagination.
- `get_invoice` — Fetch an invoice with client, invitations, and payments.
- `create_invoice` — Create an invoice with line items, taxes, discounts, terms, and optional `send_email`, `mark_sent`, `paid`, or `amount_paid` flags.
- `update_invoice` — Update invoice fields/line items or trigger `send_email`, `mark_sent`, `paid`, `amount_paid`, or `cancel`.
- `send_invoice` — Email an invoice using the default template or custom `subject`, `body`, `cc_email`, and `template`.
- `mark_invoice_paid` — Mark one or more invoices as paid in full.
- `invoice_action` — Run bulk/lifecycle actions (`mark_sent`, `mark_paid`, `cancel`, `archive`, `delete`, `restore`, `clone_to_invoice`, `clone_to_quote`, `auto_bill`, `email`, `send_email`).
- `delete_invoice` — Soft-delete an invoice.

### Payments
- `list_payments` — List or filter payments.
- `get_payment` — Fetch a payment by hashed ID.
- `record_payment` — Record a full or partial payment (`type_id`, `transaction_reference`, `date`, `email_receipt`). Auto-resolves `client_id` and remaining balance when given `invoice_id`.
- `delete_payment` — Delete a payment.

### Products
- `list_products` — List or search products/services.
- `create_product` — Create a reusable product/service item.
- `update_product` — Update an existing product/service item.

## Development

```bash
npm run typecheck
npm test
npm run build
```

## License

MIT — see [LICENSE](./LICENSE).
