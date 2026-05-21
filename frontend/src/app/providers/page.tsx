"use client";

import { useEffect, useState } from "react";
import { Check, EyeOff, Plug, Save } from "lucide-react";
import { api, type ProviderSetting } from "@/lib/api";

type Draft = {
  enabled: boolean;
  apiKey: string;
  apiBase: string;
};

export default function ProvidersPage() {
  const [providers, setProviders] = useState<ProviderSetting[]>([]);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api.providers()
      .then((nextProviders) => {
        if (!active) return;
        setProviders(nextProviders);
        setDrafts(
          Object.fromEntries(
            nextProviders.map((provider) => [
              provider.provider,
              {
                enabled: provider.enabled,
                apiKey: "",
                apiBase: provider.apiBase ?? "",
              },
            ]),
          ),
        );
        setError(null);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Could not load providers");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const updateDraft = (provider: string, patch: Partial<Draft>) => {
    setDrafts((current) => ({
      ...current,
      [provider]: {
        ...current[provider],
        ...patch,
      },
    }));
  };

  const saveProvider = async (provider: ProviderSetting) => {
    const draft = drafts[provider.provider];
    setSaving(provider.provider);
    setSaved(null);
    try {
      const updated = await api.updateProvider(provider.provider, {
        enabled: draft.enabled,
        apiKey: draft.apiKey.trim() || null,
        apiBase: draft.apiBase.trim() || null,
      });
      setProviders((current) =>
        current.map((item) => (item.provider === provider.provider ? updated : item)),
      );
      updateDraft(provider.provider, { apiKey: "", apiBase: updated.apiBase ?? "" });
      setSaved(provider.provider);
      setError(null);
      window.setTimeout(() => setSaved(null), 1800);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save provider");
    } finally {
      setSaving(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Provider Configuration</h1>
        <p className="text-muted-foreground mt-1 text-sm">
          {error ? "Backend unavailable or provider save failed." : "Connect LiteLLM providers without editing environment files."}
        </p>
      </div>

      {error && (
        <div className="glass-card rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
          {error}
        </div>
      )}

      {loading ? (
        <div className="glass-card rounded-xl border border-border p-6 text-sm text-muted-foreground">
          Loading providers...
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
          {providers.map((provider) => {
            const draft = drafts[provider.provider];
            return (
              <section key={provider.provider} className="glass-card rounded-xl border border-border p-5 space-y-5">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg border border-primary/20 bg-primary/10 flex items-center justify-center">
                      <Plug size={18} className="text-primary" />
                    </div>
                    <div>
                      <h2 className="text-lg font-semibold">{provider.label}</h2>
                      <p className="text-xs text-muted-foreground">{provider.provider}</p>
                    </div>
                  </div>

                  <label className="flex items-center gap-2 text-xs font-semibold text-muted-foreground cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draft?.enabled ?? false}
                      onChange={(event) => updateDraft(provider.provider, { enabled: event.target.checked })}
                      className="accent-primary"
                    />
                    Enabled
                  </label>
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                    API Key
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="password"
                      placeholder={provider.apiKeyConfigured ? "Leave blank to keep existing key" : "Paste provider API key"}
                      value={draft?.apiKey ?? ""}
                      onChange={(event) => updateDraft(provider.provider, { apiKey: event.target.value })}
                      className="w-full bg-secondary/50 border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:border-primary/50 outline-none transition-colors"
                    />
                  </div>
                  {provider.apiKeyConfigured && (
                    <p className="flex items-center gap-1 text-xs text-muted-foreground">
                      <EyeOff size={13} /> Stored key: {provider.apiKeyPreview}
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                    API Base URL
                  </label>
                  <input
                    type="text"
                    placeholder={provider.provider === "ollama" ? "http://host.docker.internal:11434" : "Optional custom endpoint"}
                    value={draft?.apiBase ?? ""}
                    onChange={(event) => updateDraft(provider.provider, { apiBase: event.target.value })}
                    className="w-full bg-secondary/50 border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:border-primary/50 outline-none transition-colors"
                  />
                </div>

                <div className="flex flex-wrap gap-2">
                  {provider.modelExamples.map((model) => (
                    <span key={model} className="text-xs px-2 py-1 rounded bg-secondary text-foreground border border-border">
                      {model}
                    </span>
                  ))}
                </div>

                <div className="flex justify-end">
                  <button
                    onClick={() => saveProvider(provider)}
                    disabled={saving === provider.provider}
                    className="flex items-center gap-2 px-4 py-2 bg-primary text-black hover:bg-primary/95 rounded-lg text-sm font-bold transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {saved === provider.provider ? <Check size={16} /> : <Save size={16} />}
                    {saving === provider.provider ? "Saving..." : saved === provider.provider ? "Saved" : "Save"}
                  </button>
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
