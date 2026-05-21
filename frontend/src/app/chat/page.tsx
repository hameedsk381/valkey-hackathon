"use client";

import { useState, useRef, useEffect } from "react";
import { Send, KeyRound, Sparkles, AlertTriangle, ShieldCheck, Cpu, RefreshCw, Trash2 } from "lucide-react";
import { api, type ProviderSetting, type ApiKey } from "@/lib/api";

type Message = {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  timestamp: string;
  latency?: number;
  tokens?: number;
  cost?: number;
  blocked?: boolean;
};

export default function ChatPlayground() {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: "system-init",
      role: "system",
      content: "Welcome to the TokenGuard playground. Configure your API key and model on the left, then send a message to test gateway connectivity, atomic rate limits, and caching.",
      timestamp: new Date().toLocaleTimeString(),
    },
  ]);
  const [input, setInput] = useState("");
  const [secret, setSecret] = useState("");
  const [model, setModel] = useState("openrouter/google/gemini-2.5-flash");
  const [temperature, setTemperature] = useState(0.7);
  const [maxTokens, setMaxTokens] = useState(256);
  const [loading, setLoading] = useState(false);
  const [statusText, setStatusText] = useState<string | null>(null);
  const [statusType, setStatusType] = useState<"success" | "warning" | "error" | null>(null);
  
  const [providers, setProviders] = useState<ProviderSetting[]>([]);
  const [keys, setKeys] = useState<ApiKey[]>([]);
  const [selectedProvider, setSelectedProvider] = useState<string>("");
  const [isCustomModel, setIsCustomModel] = useState<boolean>(false);
  const [customModelName, setCustomModelName] = useState<string>("");
  const [recognizedKey, setRecognizedKey] = useState<ApiKey | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  useEffect(() => {
    let active = true;
    
    api.providers()
      .then((data) => {
        if (!active) return;
        setProviders(data);
        
        // Find default provider
        const defaultProv = data.find((p) => p.enabled) || data[0];
        if (defaultProv) {
          setSelectedProvider(defaultProv.provider);
          if (defaultProv.modelExamples.length > 0) {
            setModel(defaultProv.modelExamples[0]);
          }
        }
      })
      .catch((err) => console.error("Error loading providers:", err));

    api.keys()
      .then((data) => {
        if (!active) return;
        setKeys(data);
      })
      .catch((err) => console.error("Error loading keys:", err));

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!secret || secret.length < 13) {
      setRecognizedKey(null);
      return;
    }
    const prefix = secret.slice(0, 13) + "...";
    const matched = keys.find((k) => k.keyPrefix === prefix && k.status === "active");
    if (matched) {
      setRecognizedKey(matched);
      const keyModel = matched.model;
      const modelProv = keyModel.includes("/") ? keyModel.split("/")[0] : "openai";
      const provObj = providers.find((p) => p.provider === modelProv);
      
      setSelectedProvider(modelProv);
      if (provObj && provObj.modelExamples.includes(keyModel)) {
        setModel(keyModel);
        setIsCustomModel(false);
      } else {
        setIsCustomModel(true);
        setCustomModelName(keyModel);
        setModel(keyModel);
      }
    } else {
      setRecognizedKey(null);
    }
  }, [secret, keys, providers]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || loading) return;

    if (!secret.trim()) {
      setStatusText("Please enter a TokenGuard API key secret in the settings panel.");
      setStatusType("warning");
      return;
    }

    const userMessage: Message = {
      id: `msg-${Date.now()}-user`,
      role: "user",
      content: input,
      timestamp: new Date().toLocaleTimeString(),
    };

    setMessages((current) => [...current, userMessage]);
    setInput("");
    setLoading(true);
    setStatusText("Routing request through TokenGuard Gateway...");
    setStatusType("success");

    const startTime = performance.now();

    try {
      const response = await api.chatCompletions(secret.trim(), {
        model,
        messages: [
          ...messages
            .filter((m) => m.role !== "system" && !m.blocked)
            .map((m) => ({ role: m.role, content: m.content })),
          { role: "user", content: userMessage.content }
        ],
        max_tokens: maxTokens,
      });

      const endTime = performance.now();
      const latencyMs = Math.round(endTime - startTime);

      const content = response.choices?.[0]?.message?.content || "No response received.";
      const usage = response.usage || {};

      setMessages((current) => [
        ...current,
        {
          id: `msg-${Date.now()}-assistant`,
          role: "assistant",
          content,
          timestamp: new Date().toLocaleTimeString(),
          latency: latencyMs,
          tokens: usage.total_tokens || 0,
          cost: usage.estimated_cost || 0,
        },
      ]);
      setStatusText("Request completed successfully.");
      setStatusType("success");
    } catch (err) {
      const endTime = performance.now();
      const latencyMs = Math.round(endTime - startTime);
      const errorMessage = err instanceof Error ? err.message : "Gateway error";

      // Check if it is a 429 rate limit block
      const isRateLimited = errorMessage.includes("429") || errorMessage.toLowerCase().includes("rate limit");
      
      setMessages((current) => [
        ...current,
        {
          id: `msg-${Date.now()}-blocked`,
          role: "system",
          content: isRateLimited 
            ? `⚠️ Request Blocked by TokenGuard Rate Limiter: ${errorMessage}`
            : `❌ Connection Error: ${errorMessage}`,
          timestamp: new Date().toLocaleTimeString(),
          blocked: true,
          latency: latencyMs,
        },
      ]);

      setStatusText(isRateLimited ? "Request blocked by Valkey rate limiter." : "Failed to connect to gateway.");
      setStatusType("error");
    } finally {
      setLoading(false);
    }
  };

  const clearChat = () => {
    setMessages([
      {
        id: `system-clear-${Date.now()}`,
        role: "system",
        content: "Chat history cleared. Send a message to test.",
        timestamp: new Date().toLocaleTimeString(),
      },
    ]);
    setStatusText(null);
    setStatusType(null);
  };

  const selectedProvObj = providers.find((p) => p.provider === selectedProvider);

  return (
    <div className="space-y-6 max-w-7xl mx-auto h-[calc(100vh-130px)] flex flex-col">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Interactive Chat Playground</h1>
        <p className="text-muted-foreground mt-1 text-sm">
          Test connectivity and observe active Valkey token gating in real-time.
        </p>
      </div>

      <div className="flex-1 grid grid-cols-1 lg:grid-cols-4 gap-6 min-h-0 overflow-hidden">
        {/* Left Control Panel */}
        <section className="lg:col-span-1 glass-card rounded-xl border border-border p-5 flex flex-col gap-5 overflow-y-auto">
          <div className="flex items-center gap-2 border-b border-border pb-3">
            <Cpu size={18} className="text-primary" />
            <h2 className="font-semibold text-white">Gateway Settings</h2>
          </div>

          <div className="space-y-4">
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                API Key Secret
              </label>
              <div className="relative">
                <input
                  type="password"
                  placeholder="tg_live_xxxxxxxx..."
                  value={secret}
                  onChange={(e) => setSecret(e.target.value)}
                  className="w-full bg-secondary/50 border border-border rounded-lg pl-9 pr-3 py-2 text-sm text-foreground focus:border-primary/50 outline-none transition-colors"
                />
                <KeyRound size={14} className="absolute left-3 top-3 text-muted-foreground" />
              </div>
              <p className="text-[10px] text-muted-foreground">
                Paste your full dynamic secret key here.
              </p>
              {recognizedKey ? (
                <div className="mt-2 rounded-lg border border-primary/20 bg-primary/5 p-2.5 flex items-start gap-2 shadow-[0_0_15px_rgba(16,185,129,0.1)]">
                  <ShieldCheck size={14} className="text-primary shrink-0 mt-0.5" />
                  <div className="text-[10px] space-y-0.5">
                    <p className="font-semibold text-white">✓ Key Recognized</p>
                    <p className="text-muted-foreground">Tenant: <span className="text-white font-mono">{recognizedKey.tenant}</span></p>
                    <p className="text-muted-foreground">Allowed model: <span className="text-primary font-mono">{recognizedKey.model}</span></p>
                    <p className="text-muted-foreground">Limits: <span className="text-blue-400 font-mono">{recognizedKey.rateLimitReq} req/min</span></p>
                  </div>
                </div>
              ) : (
                secret.trim() && secret.length >= 13 && (
                  <div className="mt-2 rounded-lg border border-yellow-500/20 bg-yellow-500/5 p-2.5 flex items-start gap-2">
                    <AlertTriangle size={14} className="text-yellow-500 shrink-0 mt-0.5" />
                    <div className="text-[10px]">
                      <p className="font-semibold text-yellow-500">Unrecognized Key</p>
                      <p className="text-muted-foreground">No active key prefix matches this secret.</p>
                    </div>
                  </div>
                )
              )}
            </div>

            <div className="space-y-3 pt-2 border-t border-border/40">
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-muted-foreground uppercase tracking-wider">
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
                  <label className="block text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                    Select Model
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
                    {selectedProvObj?.modelExamples.map((ex) => (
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
                    <label className="block text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                      Custom Model Name
                    </label>
                    {selectedProvObj && selectedProvObj.modelExamples.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsCustomModel(false);
                          if (selectedProvObj.modelExamples.length > 0) {
                            setModel(selectedProvObj.modelExamples[0]);
                          }
                        }}
                        className="text-[10px] text-primary hover:underline cursor-pointer"
                      >
                        Use list
                      </button>
                    )}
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

              {selectedProvObj && !selectedProvObj.enabled && (
                <div className="rounded-lg border border-destructive/20 bg-destructive/5 p-2.5 flex gap-2">
                  <AlertTriangle size={14} className="text-destructive shrink-0 mt-0.5" />
                  <div className="text-[10px]">
                    <p className="font-semibold text-white">Provider Disabled</p>
                    <p className="text-muted-foreground mt-0.5 leading-relaxed">
                      This provider is disabled. Go to the <span className="text-white">Providers</span> tab to configure and enable it.
                    </p>
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-1">
              <div className="flex justify-between items-center">
                <label className="block text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                  Temperature ({temperature})
                </label>
              </div>
              <input
                type="range"
                min="0"
                max="2"
                step="0.1"
                value={temperature}
                onChange={(e) => setTemperature(parseFloat(e.target.value))}
                className="w-full accent-primary bg-secondary h-1 rounded-lg cursor-pointer"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between items-center">
                <label className="block text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                  Max Tokens ({maxTokens})
                </label>
              </div>
              <input
                type="range"
                min="1"
                max="1024"
                step="16"
                value={maxTokens}
                onChange={(e) => setMaxTokens(parseInt(e.target.value))}
                className="w-full accent-primary bg-secondary h-1 rounded-lg cursor-pointer"
              />
            </div>
          </div>

          <div className="mt-auto border-t border-border pt-4">
            <div className="rounded-lg border border-primary/20 bg-primary/5 p-3 flex gap-2">
              <ShieldCheck size={16} className="text-primary shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-semibold text-white">Valkey Protected</p>
                <p className="text-[10px] text-muted-foreground mt-0.5 leading-relaxed">
                  Your prompt checks limits atomically using a customized Lua script. Caching handles duplicate prompts.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Central Chat Interface */}
        <section className="lg:col-span-3 glass-card rounded-xl border border-border flex flex-col h-full min-h-0 overflow-hidden">
          {/* Chat Header */}
          <div className="px-5 py-3.5 border-b border-border flex justify-between items-center bg-secondary/10 shrink-0">
            <div className="flex items-center gap-2">
              <span className={`w-2 h-2 rounded-full ${loading ? "bg-primary animate-pulse shadow-[0_0_8px_rgba(16,185,129,0.8)]" : "bg-zinc-500"}`} />
              <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                {statusText || "Playground Ready"}
              </span>
            </div>
            <button
              onClick={clearChat}
              className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-destructive hover:bg-destructive/10 px-2 py-1 rounded transition-colors cursor-pointer"
              title="Clear conversation history"
            >
              <Trash2 size={13} />
              Clear History
            </button>
          </div>

          {/* Messages Container */}
          <div className="flex-1 p-5 overflow-y-auto space-y-4 min-h-0">
            {messages.map((msg) => {
              if (msg.role === "system") {
                return (
                  <div
                    key={msg.id}
                    className={`max-w-3xl mx-auto flex gap-3 text-xs p-3 rounded-lg border leading-relaxed ${
                      msg.blocked
                        ? "bg-destructive/10 border-destructive/30 text-destructive-foreground"
                        : "bg-secondary/20 border-border text-muted-foreground"
                    }`}
                  >
                    {msg.blocked ? <AlertTriangle size={15} className="shrink-0 mt-0.5" /> : <Sparkles size={15} className="shrink-0 mt-0.5" />}
                    <div className="space-y-1 w-full">
                      <p>{msg.content}</p>
                      {msg.latency && (
                        <p className="text-[10px] opacity-75 font-mono">
                          Gateway processed in {msg.latency}ms
                        </p>
                      )}
                    </div>
                  </div>
                );
              }

              const isUser = msg.role === "user";
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col max-w-[80%] ${
                    isUser ? "ml-auto items-end" : "mr-auto items-start"
                  }`}
                >
                  <div
                    className={`rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                      isUser
                        ? "bg-primary text-black font-medium rounded-br-none"
                        : "bg-secondary/40 border border-border text-white rounded-bl-none"
                    }`}
                  >
                    {msg.content}
                  </div>
                  <div className="flex items-center gap-2 mt-1 text-[10px] text-muted-foreground px-1 font-mono">
                    <span>{msg.timestamp}</span>
                    {msg.latency && (
                      <>
                        <span>•</span>
                        <span className="text-primary">{msg.latency}ms</span>
                      </>
                    )}
                    {msg.tokens && (
                      <>
                        <span>•</span>
                        <span className="text-blue-400">{msg.tokens} tokens</span>
                      </>
                    )}
                    {msg.cost !== undefined && msg.cost > 0 && (
                      <>
                        <span>•</span>
                        <span className="text-yellow-500">${msg.cost.toFixed(5)}</span>
                      </>
                    )}
                  </div>
                </div>
              );
            })}

            {loading && (
              <div className="flex items-center gap-2 mr-auto bg-secondary/25 border border-border/40 rounded-2xl rounded-bl-none px-4 py-3 text-sm text-muted-foreground">
                <RefreshCw size={14} className="animate-spin text-primary" />
                <span>TokenGuard is processing...</span>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Form Input */}
          <form onSubmit={handleSend} className="p-4 border-t border-border bg-secondary/5 shrink-0">
            <div className="flex gap-2">
              <input
                type="text"
                placeholder={
                  !secret
                    ? "⚠️ Paste your TokenGuard Bearer API key on the left to start chatting..."
                    : "Type a prompt to send through TokenGuard..."
                }
                disabled={!secret || loading}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                className="flex-1 bg-secondary/50 border border-border rounded-xl px-4 py-3 text-sm text-foreground focus:border-primary/50 outline-none transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
              />
              <button
                type="submit"
                disabled={!secret || !input.trim() || loading}
                className="bg-primary text-black font-bold p-3 rounded-xl hover:bg-primary/95 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center aspect-square"
              >
                <Send size={18} />
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
