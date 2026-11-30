# Changelog

## [Unreleased]

## [0.1.0] - 2026-11-30
- Initial open-source release of `invoiceninja-invoicing-mcp` for Invoice Ninja v5 (`invoicing.co`).
- Added 21 MCP tools across connectivity (`ping`), clients (`list_clients`, `get_client`, `create_client`, `update_client`, `delete_client`), invoices (`list_invoices`, `get_invoice`, `create_invoice`, `update_invoice`, `send_invoice`, `mark_invoice_paid`, `invoice_action`, `delete_invoice`), payments (`list_payments`, `get_payment`, `record_payment`, `delete_payment`), and products (`list_products`, `create_product`, `update_product`).
- Added contact-preservation safeguard on `update_client` and automatic `client_id`/balance resolution on `record_payment`.
- Added unit and MCP protocol test suite (`tests/server.test.ts`), MIT `LICENSE`, and `What Works / What Doesn't` coverage matrix in `README.md`.
