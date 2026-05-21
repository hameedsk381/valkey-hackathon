export interface ApiKey {
  id: string;
  name: string;
  keyPrefix: string;
  tenant: string;
  rateLimitReq: number;
  rateLimitTokens: number;
  model: string;
  status: "active" | "revoked";
  created: string;
}

export interface ApiKeyCreate {
  name: string;
  tenant: string;
  rateLimitReq: number;
  rateLimitTokens: number;
  model: string;
}

export interface ApiKeyCreated {
  key: ApiKey;
  secret: string;
}

export interface TrafficLog {
  id: string;
  timestamp: string;
  tenantId: string;
  apiKey: string;
  model: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  cost: number;
  status: "success" | "blocked";
  reason?: string | null;
}

export interface Metrics {
  totalTokens: number;
  totalCost: number;
  requests: number;
  blockedRequests: number;
  usage: Array<{ time: string; tokens: number; requests: number }>;
  modelCosts: Array<{ name: string; cost: number }>;
}

export interface ProviderSetting {
  provider: string;
  label: string;
  enabled: boolean;
  apiKeyConfigured: boolean;
  apiKeyPreview?: string | null;
  apiBase?: string | null;
  modelExamples: string[];
}

export interface ProviderSettingUpdate {
  enabled: boolean;
  apiKey?: string | null;
  apiBase?: string | null;
}

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...init?.headers,
    },
  });

  if (!response.ok) {
    const message = await response.text();
    throw new Error(message || `Request failed with ${response.status}`);
  }

  return response.json() as Promise<T>;
}

export const api = {
  metrics: () => request<Metrics>("/metrics"),
  keys: () => request<ApiKey[]>("/api-keys"),
  createKey: (payload: ApiKeyCreate) =>
    request<ApiKeyCreated>("/api-keys", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  revokeKey: (id: string) =>
    request<ApiKey>(`/api-keys/${id}/revoke`, {
      method: "POST",
    }),
  logs: (search = "", status = "all") => {
    const params = new URLSearchParams({ search, status });
    return request<TrafficLog[]>(`/logs?${params.toString()}`);
  },
  providers: () => request<ProviderSetting[]>("/providers"),
  updateProvider: (provider: string, payload: ProviderSettingUpdate) =>
    request<ProviderSetting>(`/providers/${provider}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  chatCompletions: (secret: string, payload: { model: string; messages: { role: string; content: string }[]; max_tokens: number }) =>
    request<any>("/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${secret}`,
      },
      body: JSON.stringify(payload),
    }),
};
