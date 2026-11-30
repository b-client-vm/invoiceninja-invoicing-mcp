import { describe, expect, it, vi } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { InvoiceNinjaApiError, InvoiceNinjaClient } from "../src/client.js";
import { createInvoicingServer } from "../src/server.js";

function createMockFetch(
  handler: (url: string, init?: RequestInit) => { status?: number; body?: unknown }
) {
  const calls: Array<{ url: string; method: string; headers: Record<string, string>; body?: unknown }> = [];
  const fetchFn: typeof fetch = async (input, init) => {
    const url = typeof input === "string" ? input : input.toString();
    const headers = (init?.headers ?? {}) as Record<string, string>;
    const rawBody = typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
    calls.push({
      url,
      method: init?.method ?? "GET",
      headers,
      body: rawBody,
    });
    const res = handler(url, init);
    const status = res.status ?? 200;
    return new Response(res.body !== undefined ? JSON.stringify(res.body) : "", {
      status,
      headers: { "content-type": "application/json" },
    });
  };
  return { fetchFn, calls };
}

async function connectTestServer(
  handler: (url: string, init?: RequestInit) => { status?: number; body?: unknown }
) {
  const mock = createMockFetch(handler);
  const apiClient = new InvoiceNinjaClient({
    apiToken: "test-token",
    baseUrl: "https://example.invoicing.test/",
    fetchFn: mock.fetchFn,
  });
  const server = createInvoicingServer(apiClient);
  const mcpClient = new Client({ name: "test-client", version: "0.1.0" });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(serverTransport), mcpClient.connect(clientTransport)]);
  return {
    mcpClient,
    calls: mock.calls,
    close: async () => {
      await mcpClient.close();
      await server.close();
    },
  };
}

describe("InvoiceNinjaClient", () => {
  it("requires an API token", () => {
    expect(() => new InvoiceNinjaClient({ apiToken: "   " })).toThrow(
      "INVOICING_API_TOKEN is required"
    );
  });

  it("sends required Invoice Ninja headers and formats validation errors", async () => {
    const mock = createMockFetch(() => ({
      status: 422,
      body: {
        message: "The given data was invalid.",
        errors: { client_id: ["The client id field is required."] },
      },
    }));
    const client = new InvoiceNinjaClient({
      apiToken: "secret-tok",
      fetchFn: mock.fetchFn,
    });

    expect(client.baseUrl).toBe("https://invoicing.co");

    await expect(client.post("/api/v1/invoices", {})).rejects.toMatchObject({
      name: "InvoiceNinjaApiError",
      status: 422,
      message: "The given data was invalid. (client_id: The client id field is required.)",
    } satisfies Partial<InvoiceNinjaApiError>);

    expect(mock.calls[0].headers["X-API-TOKEN"]).toBe("secret-tok");
    expect(mock.calls[0].headers["X-Requested-With"]).toBe("XMLHttpRequest");
  });
});

describe("invoiceninja-invoicing-mcp server", () => {
  it("exposes all expected client, invoice, payment, and product tools", async () => {
    const { mcpClient, close } = await connectTestServer(() => ({ body: {} }));
    try {
      const { tools } = await mcpClient.listTools();
      const names = tools.map((t) => t.name).sort();
      expect(names).toEqual([
        "create_client",
        "create_invoice",
        "create_product",
        "delete_client",
        "delete_invoice",
        "delete_payment",
        "get_client",
        "get_invoice",
        "get_payment",
        "invoice_action",
        "list_clients",
        "list_invoices",
        "list_payments",
        "list_products",
        "mark_invoice_paid",
        "ping",
        "record_payment",
        "send_invoice",
        "update_client",
        "update_invoice",
        "update_product",
      ]);
    } finally {
      await close();
    }
  });

  it("pings the API", async () => {
    const { mcpClient, calls, close } = await connectTestServer(() => ({
      body: { company_name: "Acme Corp", user_name: "Ada" },
    }));
    try {
      const result = await mcpClient.callTool({ name: "ping", arguments: {} });
      expect(result.isError).toBeFalsy();
      expect(JSON.parse((result.content[0] as { text: string }).text)).toEqual({
        company_name: "Acme Corp",
        user_name: "Ada",
      });
      expect(calls[0].url).toBe("https://example.invoicing.test/api/v1/ping");
    } finally {
      await close();
    }
  });

  it("preserves existing contacts on update_client when contacts are omitted", async () => {
    const { mcpClient, calls, close } = await connectTestServer((url, init) => {
      if ((init?.method ?? "GET") === "GET" && url.includes("/api/v1/clients/c_123")) {
        return {
          body: {
            data: {
              id: "c_123",
              name: "Old Name",
              contacts: [{ id: "ct_1", first_name: "Jane", email: "jane@example.com" }],
            },
          },
        };
      }
      return { body: { data: { id: "c_123", name: "New Name" } } };
    });

    try {
      const res = await mcpClient.callTool({
        name: "update_client",
        arguments: { client_id: "c_123", name: "New Name" },
      });
      expect(res.isError).toBeFalsy();
      expect(calls).toHaveLength(2);
      expect(calls[0].method).toBe("GET");
      expect(calls[0].url).toContain("include=contacts");
      expect(calls[1].method).toBe("PUT");
      expect(calls[1].body).toEqual({
        name: "New Name",
        contacts: [{ id: "ct_1", first_name: "Jane", email: "jane@example.com" }],
      });
    } finally {
      await close();
    }
  });

  it("creates an invoice with line items and send_email flag", async () => {
    const { mcpClient, calls, close } = await connectTestServer(() => ({
      body: { data: { id: "inv_1", number: "0001", status_id: "2" } },
    }));

    try {
      const res = await mcpClient.callTool({
        name: "create_invoice",
        arguments: {
          client_id: "c_1",
          send_email: true,
          line_items: [{ product_key: "Consulting", notes: "Advisory", cost: 150, quantity: 4 }],
        },
      });
      expect(res.isError).toBeFalsy();
      expect(calls[0].method).toBe("POST");
      expect(calls[0].url).toBe("https://example.invoicing.test/api/v1/invoices?send_email=true");
      expect(calls[0].body).toMatchObject({
        client_id: "c_1",
        line_items: [{ product_key: "Consulting", notes: "Advisory", cost: 150, quantity: 4 }],
      });
    } finally {
      await close();
    }
  });

  it("sends invoice via bulk email by default and /emails when custom fields are given", async () => {
    const { mcpClient, calls, close } = await connectTestServer(() => ({
      body: { data: [] },
    }));

    try {
      await mcpClient.callTool({
        name: "send_invoice",
        arguments: { invoice_id: "inv_1" },
      });
      expect(calls[0].url).toBe("https://example.invoicing.test/api/v1/invoices/bulk");
      expect(calls[0].body).toEqual({ action: "email", ids: ["inv_1"] });

      await mcpClient.callTool({
        name: "send_invoice",
        arguments: {
          invoice_id: "inv_1",
          subject: "Your invoice",
          body: "Please find attached.",
          cc_email: "billing@example.com",
        },
      });
      expect(calls[1].url).toBe("https://example.invoicing.test/api/v1/emails");
      expect(calls[1].body).toEqual({
        entity: "invoice",
        entity_id: "inv_1",
        template: "email_template_invoice",
        subject: "Your invoice",
        body: "Please find attached.",
        cc_email: "billing@example.com",
      });
    } finally {
      await close();
    }
  });

  it("marks invoices as paid via bulk endpoint", async () => {
    const { mcpClient, calls, close } = await connectTestServer(() => ({
      body: { data: [{ id: "inv_1", status_id: "4" }] },
    }));

    try {
      const res = await mcpClient.callTool({
        name: "mark_invoice_paid",
        arguments: { invoice_ids: ["inv_1", "inv_2"] },
      });
      expect(res.isError).toBeFalsy();
      expect(calls[0].url).toBe("https://example.invoicing.test/api/v1/invoices/bulk");
      expect(calls[0].body).toEqual({
        action: "mark_paid",
        ids: ["inv_1", "inv_2"],
      });
    } finally {
      await close();
    }
  });

  it("auto-resolves client_id and balance when recording a payment by invoice_id", async () => {
    const { mcpClient, calls, close } = await connectTestServer((url, init) => {
      if ((init?.method ?? "GET") === "GET" && url.includes("/api/v1/invoices/inv_9")) {
        return { body: { data: { id: "inv_9", client_id: "c_9", balance: 450 } } };
      }
      return { body: { data: { id: "pay_1", amount: 450 } } };
    });

    try {
      const res = await mcpClient.callTool({
        name: "record_payment",
        arguments: {
          invoice_id: "inv_9",
          type_id: "1",
          transaction_reference: "WIRE-99",
          email_receipt: true,
        },
      });
      expect(res.isError).toBeFalsy();
      expect(calls[0].method).toBe("GET");
      expect(calls[1].method).toBe("POST");
      expect(calls[1].url).toBe(
        "https://example.invoicing.test/api/v1/payments?email_receipt=true"
      );
      expect(calls[1].body).toEqual({
        client_id: "c_9",
        amount: 450,
        invoices: [{ invoice_id: "inv_9", amount: 450 }],
        type_id: "1",
        transaction_reference: "WIRE-99",
      });
    } finally {
      await close();
    }
  });

  it("surfaces API errors cleanly as tool error results", async () => {
    const { mcpClient, close } = await connectTestServer(() => ({
      status: 404,
      body: { message: "Record not found" },
    }));
    try {
      const res = await mcpClient.callTool({
        name: "get_invoice",
        arguments: { invoice_id: "missing" },
      });
      expect(res.isError).toBe(true);
      const payload = JSON.parse((res.content[0] as { text: string }).text);
      expect(payload.status).toBe(404);
      expect(payload.error).toBe("Record not found");
    } finally {
      await close();
    }
  });
});
