"use client";

import { useEffect, useState } from "react";
import { Plus, Trash2, ShieldCheck, ShieldAlert, Copy, Check, AlertTriangle } from "lucide-react";
import { api, type ApiKey, type ProviderSetting } from "@/lib/api";

export default function ApiKeysPage() {
  const [keys, setKeys] = useState<ApiKey[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [newSecret, setNewSecret] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  // New Key Form State
  const [name, setName] = useState("");
  const [tenant, setTenant] = useState("");
  const [rateLimitReq, setRateLimitReq] = useState("60");
  const [rateLimitTokens, setRateLimitTokens] = useState("3000");
  const [model, setModel] = useState("openai/gpt-4o");

  const [providers, setProviders] = useState<ProviderSetting[]>([]);
  const [selectedProvider, setSelectedProvider] = useState<string>("");
  const [isCustomModel, setIsCustomModel] = useState<boolean>(false);
  const [customModelName, setCustomModelName] = useState<string>("");

  useEffect(() => {
    let active = true;
    api.keys()
      .then((nextKeys) => {
        if (!active) return;
        setKeys(nextKeys);
        setError(null);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Could not load API keys");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    api.providers()
      .then((data) => {
        if (!active) return;
        setProviders(data);
        
        // Pick default provider
        const defaultProv = data.find((p) => p.enabled) || data[0];
        if (defaultProv) {
          setSelectedProvider(defaultProv.provider);
          if (defaultProv.modelExamples.length > 0) {
            setModel(defaultProv.modelExamples[0]);
          }
        }
      })
      .catch((err) => console.error("Error loading providers:", err));

    return () => {
      active = false;
    };
  }, []);

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleCreateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !tenant) return;

    const created = await api.createKey({
      name,
      tenant,
      rateLimitReq: Number(rateLimitReq),
      rateLimitTokens: Number(rateLimitTokens),
      model,
    });

    setKeys([created.key, ...keys]);
    setNewSecret(created.secret);
    setShowModal(false);
    // Reset form
    setName("");
    setTenant("");
    setRateLimitReq("60");
    setRateLimitTokens("3000");
    
    // Reset provider states
    const defaultProv = providers.find((p) => p.enabled) || providers[0];
    if (defaultProv) {
      setSelectedProvider(defaultProv.provider);
      if (defaultProv.modelExamples.length > 0) {
        setModel(defaultProv.modelExamples[0]);
      }
    }
    setIsCustomModel(false);
    setCustomModelName("");
  };

  const handleRevokeKey = async (id: string) => {
    const revoked = await api.revokeKey(id);
    setKeys(keys.map((k) => (k.id === id ? revoked : k)));
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">API Key Governance</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            {error ? "Backend unavailable. Start FastAPI on port 8000." : "Issue, configure, and monitor API keys for tenant rate limits."}
          </p>
        </div>
        <button
          onClick={() => setShowModal(true)}
          className="flex items-center gap-2 px-4 py-2 bg-primary text-black font-semibold rounded-lg hover:bg-primary/90 transition-colors shadow-[0_0_15px_rgba(16,185,129,0.4)] cursor-pointer"
        >
          <Plus size={18} />
          Create API Key
        </button>
      </div>

      {newSecret && (
        <div className="glass-card rounded-xl border border-primary/30 bg-primary/5 p-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-primary">New API key generated</p>
              <p className="text-xs text-muted-foreground mt-1">Copy it now. TokenGuard only shows the full secret once.</p>
            </div>
            <div className="flex items-center gap-2 font-mono text-xs bg-black/40 border border-border rounded-lg px-3 py-2">
              <span>{newSecret}</span>
              <button onClick={() => handleCopy("new-secret", newSecret)} className="hover:text-primary transition-colors cursor-pointer">
                {copiedId === "new-secret" ? <Check size={14} className="text-primary" /> : <Copy size={14} />}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="glass-card rounded-xl border border-border overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-border bg-secondary/20">
                <th className="p-4 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Name</th>
                <th className="p-4 text-xs font-semibold text-muted-foreground uppercase tracking-wider">API Key</th>
                <th className="p-4 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Tenant</th>
                <th className="p-4 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Model Limit</th>
                <th className="p-4 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Limits (Req/Tokens)</th>
                <th className="p-4 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Status</th>
                <th className="p-4 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Created</th>
                <th className="p-4 text-xs font-semibold text-muted-foreground uppercase tracking-wider text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {loading && (
                <tr>
                  <td className="p-6 text-sm text-muted-foreground" colSpan={8}>Loading API keys...</td>
                </tr>
              )}
              {!loading && keys.map((key) => (
                <tr key={key.id} className="hover:bg-secondary/10 transition-colors">
                  <td className="p-4 font-medium text-sm text-white">{key.name}</td>
                  <td className="p-4 font-mono text-xs">
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <span>{key.keyPrefix}</span>
                      <button
                        onClick={() => handleCopy(key.id, key.keyPrefix)}
                        className="hover:text-white transition-colors cursor-pointer"
                      >
                        {copiedId === key.id ? <Check size={14} className="text-primary" /> : <Copy size={14} />}
                      </button>
                    </div>
                  </td>
                  <td className="p-4 text-sm text-muted-foreground">{key.tenant}</td>
                  <td className="p-4">
                    <span className="text-xs px-2 py-1 rounded bg-secondary text-foreground border border-border">
                      {key.model}
                    </span>
                  </td>
                  <td className="p-4 text-xs font-mono">
                    <span className="text-primary">{key.rateLimitReq} req/min</span>
                    <span className="text-muted-foreground"> / </span>
                    <span className="text-blue-400">{key.rateLimitTokens} tokens/hr</span>
                  </td>
                  <td className="p-4">
                    {key.status === "active" ? (
                      <span className="flex items-center gap-1 text-xs text-primary font-medium">
                        <ShieldCheck size={14} /> Active
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 text-xs text-destructive font-medium">
                        <ShieldAlert size={14} /> Revoked
                      </span>
                    )}
                  </td>
                  <td className="p-4 text-sm text-muted-foreground">{key.created}</td>
                  <td className="p-4 text-right">
                    {key.status === "active" && (
                      <button
                        onClick={() => handleRevokeKey(key.id)}
                        className="text-muted-foreground hover:text-destructive hover:bg-destructive/10 p-1.5 rounded transition-all cursor-pointer"
                        title="Revoke Key"
                      >
                        <Trash2 size={16} />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal dialog for creating key */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm">
          <div className="w-full max-w-md p-6 glass-card rounded-2xl border border-border shadow-2xl relative">
            <h2 className="text-xl font-bold mb-4 text-white">Create New API Key</h2>
            <form onSubmit={handleCreateKey} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">Key Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Chat App Production"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full bg-secondary/50 border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:border-primary/50 outline-none transition-colors"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">Tenant ID</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. t_890"
                  value={tenant}
                  onChange={(e) => setTenant(e.target.value)}
                  className="w-full bg-secondary/50 border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:border-primary/50 outline-none transition-colors"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">Reqs / Min</label>
                  <input
                    type="number"
                    value={rateLimitReq}
                    onChange={(e) => setRateLimitReq(e.target.value)}
                    className="w-full bg-secondary/50 border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:border-primary/50 outline-none transition-colors"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">Tokens / Hour</label>
                  <input
                    type="number"
                    value={rateLimitTokens}
                    onChange={(e) => setRateLimitTokens(e.target.value)}
                    className="w-full bg-secondary/50 border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:border-primary/50 outline-none transition-colors"
                  />
                </div>
              </div>

              <div className="space-y-3 pt-2 border-t border-border/40">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">
                    Select Provider
                  </label>
                  <select
                    value={selectedProvider}
                    onChange={(e) => {
                      const prov = e.target.value;
                      setSelectedProvider(prov);
                      const provObj = providers.find((p) => p.provider === prov);
                      if (provObj && provObj.modelExamples.length > 0) {
                        setModel(provObj.modelExamples[0]);
                        setIsCustomModel(false);
                      } else {
                        setIsCustomModel(true);
                        setCustomModelName("");
                      }
                    }}
                    className="w-full bg-secondary/50 border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:border-primary/50 outline-none transition-colors cursor-pointer"
                  >
                    <option value="" disabled>-- Choose Provider --</option>
                    {providers.map((p) => (
                      <option key={p.provider} value={p.provider}>
                        {p.label} {!p.enabled ? "(Disabled)" : ""}
                      </option>
                    ))}
                  </select>
                </div>

                {!isCustomModel ? (
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">
                      Model Rules
                    </label>
                    <select
                      value={model}
                      onChange={(e) => {
                        if (e.target.value === "__custom__") {
                          setIsCustomModel(true);
                          setCustomModelName(model);
                        } else {
                          setModel(e.target.value);
                        }
                      }}
                      className="w-full bg-secondary/50 border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:border-primary/50 outline-none transition-colors cursor-pointer"
                    >
                      {providers
                        .find((p) => p.provider === selectedProvider)
                        ?.modelExamples.map((ex) => (
                          <option key={ex} value={ex}>
                            {ex}
                          </option>
                        ))}
                      <option value="__custom__">+ Custom Model...</option>
                    </select>
                  </div>
                ) : (
                  <div className="space-y-1">
                    <div className="flex justify-between items-center">
                      <label className="block text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">
                        Custom Model Name
                      </label>
                      {providers.find((p) => p.provider === selectedProvider)?.modelExamples.length ? (
                        <button
                          type="button"
                          onClick={() => {
                            setIsCustomModel(false);
                            const provObj = providers.find((p) => p.provider === selectedProvider);
                            if (provObj && provObj.modelExamples.length > 0) {
                              setModel(provObj.modelExamples[0]);
                            }
                          }}
                          className="text-[10px] text-primary hover:underline cursor-pointer"
                        >
                          Use list
                        </button>
                      ) : null}
                    </div>
                    <input
                      type="text"
                      value={customModelName}
                      onChange={(e) => {
                        setCustomModelName(e.target.value);
                        setModel(e.target.value);
                      }}
                      placeholder="e.g. openrouter/meta-llama/llama-3"
                      className="w-full bg-secondary/50 border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:border-primary/50 outline-none transition-colors"
                    />
                  </div>
                )}

                {selectedProvider && !providers.find((p) => p.provider === selectedProvider)?.enabled && (
                  <div className="rounded-lg border border-yellow-500/25 bg-yellow-500/5 p-2.5 flex gap-2">
                    <AlertTriangle size={14} className="text-yellow-500 shrink-0 mt-0.5 animate-pulse" />
                    <div className="text-[10px]">
                      <p className="font-semibold text-white">Provider is Inactive</p>
                      <p className="text-muted-foreground mt-0.5 leading-relaxed">
                        This provider is disabled. Go to the <span className="text-white">Providers</span> tab to enable it. Keys mapped to this model will fail gateway validation until configured.
                      </p>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-3 mt-6">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 bg-secondary hover:bg-secondary/80 rounded-lg text-sm text-white font-semibold transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-primary text-black hover:bg-primary/95 rounded-lg text-sm font-bold transition-colors cursor-pointer"
                >
                  Generate Key
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
