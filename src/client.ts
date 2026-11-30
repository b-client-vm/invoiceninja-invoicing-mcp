export interface InvoiceNinjaConfig {
  apiToken: string;
  baseUrl?: string;
  timeoutMs?: number;
  fetchFn?: typeof fetch;
}

export class InvoiceNinjaApiError extends Error {
  readonly status: number;
  readonly details?: unknown;

  constructor(status: number, message: string, details?: unknown) {
    super(message);
    this.name = "InvoiceNinjaApiError";
    this.status = status;
    this.details = details;
  }
}

export type QueryValue = string | number | boolean | undefined;

export interface RequestOptions {
  query?: Record<string, QueryValue>;
  body?: unknown;
}

const DEFAULT_BASE_URL = "https://invoicing.co";
const DEFAULT_TIMEOUT_MS = 30_000;

export class InvoiceNinjaClient {
  readonly baseUrl: string;
  private readonly apiToken: string;
  private readonly timeoutMs: number;
  private readonly fetchFn: typeof fetch;

  constructor(config: InvoiceNinjaConfig) {
    if (!config.apiToken || !config.apiToken.trim()) {
      throw new Error("INVOICING_API_TOKEN is required");
    }
    this.apiToken = config.apiToken.trim();
    this.baseUrl = (config.baseUrl?.trim() || DEFAULT_BASE_URL).replace(/\/+$/, "");
    this.timeoutMs = config.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.fetchFn = config.fetchFn ?? fetch;
  }

  static fromEnv(env: NodeJS.ProcessEnv = process.env): InvoiceNinjaClient {
    const apiToken = env.INVOICING_API_TOKEN ?? "";
    const baseUrl = env.INVOICING_BASE_URL;
    return new InvoiceNinjaClient({ apiToken, baseUrl });
  }

  async request<T = unknown>(
    method: "GET" | "POST" | "PUT" | "DELETE",
    path: string,
    options: RequestOptions = {}
  ): Promise<T> {
    const url = new URL(`${this.baseUrl}${path.startsWith("/") ? path : `/${path}`}`);
    if (options.query) {
      for (const [key, value] of Object.entries(options.query)) {
        if (value !== undefined && value !== "") {
          url.searchParams.set(key, String(value));
        }
      }
    }

    const headers: Record<string, string> = {
      "X-API-TOKEN": this.apiToken,
      "X-Requested-With": "XMLHttpRequest",
      Accept: "application/json",
      "User-Agent": "invoiceninja-invoicing-mcp/0.1.0",
    };

    let body: string | undefined;
    if (options.body !== undefined) {
      headers["Content-Type"] = "application/json";
      body = JSON.stringify(options.body);
    }

    const response = await this.fetchFn(url.toString(), {
      method,
      headers,
      body,
      signal: AbortSignal.timeout(this.timeoutMs),
    });

    const text = await response.text();
    let parsed: unknown;
    if (text) {
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = text;
      }
    }

    if (!response.ok) {
      const msg = extractErrorMessage(response.status, parsed);
      throw new InvoiceNinjaApiError(response.status, msg, parsed);
    }

    return parsed as T;
  }

  get<T = unknown>(path: string, query?: Record<string, QueryValue>): Promise<T> {
    return this.request<T>("GET", path, { query });
  }

  post<T = unknown>(
    path: string,
    body?: unknown,
    query?: Record<string, QueryValue>
  ): Promise<T> {
    return this.request<T>("POST", path, { body, query });
  }

  put<T = unknown>(
    path: string,
    body?: unknown,
    query?: Record<string, QueryValue>
  ): Promise<T> {
    return this.request<T>("PUT", path, { body, query });
  }

  delete<T = unknown>(path: string, query?: Record<string, QueryValue>): Promise<T> {
    return this.request<T>("DELETE", path, { query });
  }
}

function extractErrorMessage(status: number, body: unknown): string {
  if (body && typeof body === "object") {
    const obj = body as Record<string, unknown>;
    const baseMsg = typeof obj.message === "string" ? obj.message : `HTTP ${status}`;
    if (obj.errors && typeof obj.errors === "object") {
      const details = Object.entries(obj.errors as Record<string, unknown>)
        .map(([field, msgs]) => `${field}: ${Array.isArray(msgs) ? msgs.join(", ") : String(msgs)}`)
        .join("; ");
      if (details) {
        return `${baseMsg} (${details})`;
      }
    }
    return baseMsg;
  }
  if (typeof body === "string" && body.trim()) {
    return `HTTP ${status}: ${body.slice(0, 300)}`;
  }
  return `HTTP ${status}`;
}
