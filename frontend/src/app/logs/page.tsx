"use client";

import { useEffect, useState } from "react";
import { Search, CheckCircle, XCircle, ArrowRight } from "lucide-react";
import { api, type TrafficLog } from "@/lib/api";

export default function LogsPage() {
  const [logs, setLogs] = useState<TrafficLog[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "success" | "blocked">("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function loadLogs() {
      try {
        const nextLogs = await api.logs(searchTerm, statusFilter);
        if (active) {
          setLogs(nextLogs);
          setError(null);
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Could not load logs");
      } finally {
        if (active) setLoading(false);
      }
    }

    const timer = window.setTimeout(loadLogs, 250);
    const poll = window.setInterval(loadLogs, 10000);
    return () => {
      active = false;
      window.clearTimeout(timer);
      window.clearInterval(poll);
    };
  }, [searchTerm, statusFilter]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Traffic Logs</h1>
        <p className="text-muted-foreground mt-1 text-sm">
          {error ? "Backend unavailable. Start FastAPI on port 8000." : "Real-time request logs processed by TokenGuard middleware proxy."}
        </p>
      </div>

      <div className="flex flex-col sm:flex-row gap-4 items-center justify-between">
        <div className="flex items-center gap-2 max-w-sm w-full bg-secondary/50 rounded-lg px-3 py-2 border border-border focus-within:border-primary/50 transition-colors">
          <Search size={16} className="text-muted-foreground" />
          <input
            type="text"
            placeholder="Filter by Tenant ID, model, key..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="bg-transparent border-none outline-none text-sm text-foreground w-full placeholder:text-muted-foreground"
          />
        </div>

        <div className="flex bg-secondary/30 border border-border rounded-lg p-0.5">
          {(["all", "success", "blocked"] as const).map((status) => (
            <button
              key={status}
              onClick={() => setStatusFilter(status)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                statusFilter === status ? "bg-primary text-black" : "text-muted-foreground hover:text-white"
              }`}
            >
              {status[0].toUpperCase() + status.slice(1)}
            </button>
          ))}
        </div>
      </div>

      <div className="glass-card rounded-xl border border-border overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-border bg-secondary/20">
                <th className="p-4 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Timestamp</th>
                <th className="p-4 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Status</th>
                <th className="p-4 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Tenant</th>
                <th className="p-4 text-xs font-semibold text-muted-foreground uppercase tracking-wider">API Key</th>
                <th className="p-4 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Model</th>
                <th className="p-4 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Usage Details</th>
                <th className="p-4 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Cost</th>
                <th className="p-4 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Note</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {loading && (
                <tr>
                  <td className="p-6 text-sm text-muted-foreground" colSpan={8}>
                    Loading traffic logs...
                  </td>
                </tr>
              )}
              {!loading && logs.length === 0 && (
                <tr>
                  <td className="p-6 text-sm text-muted-foreground" colSpan={8}>
                    No traffic logs found.
                  </td>
                </tr>
              )}
              {!loading && logs.map((log) => (
                <tr key={log.id} className="hover:bg-secondary/10 transition-colors text-sm">
                  <td className="p-4 text-muted-foreground font-mono text-xs">{log.timestamp}</td>
                  <td className="p-4">
                    {log.status === "success" ? (
                      <span className="flex items-center gap-1 text-primary font-medium">
                        <CheckCircle size={14} /> Success
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 text-destructive font-medium">
                        <XCircle size={14} /> Blocked
                      </span>
                    )}
                  </td>
                  <td className="p-4 font-semibold text-white">{log.tenantId}</td>
                  <td className="p-4 font-mono text-xs text-muted-foreground">{log.apiKey}</td>
                  <td className="p-4">
                    <span className="text-xs px-2 py-0.5 rounded bg-secondary/80 text-foreground border border-border">
                      {log.model}
                    </span>
                  </td>
                  <td className="p-4 font-mono text-xs">
                    {log.status === "success" ? (
                      <div className="flex items-center gap-1 text-muted-foreground">
                        <span>{log.promptTokens} prompt</span>
                        <ArrowRight size={10} />
                        <span>{log.completionTokens} comp</span>
                      </div>
                    ) : (
                      <span className="text-muted-foreground">-</span>
                    )}
                  </td>
                  <td className="p-4 font-mono text-xs text-white">
                    {log.status === "success" ? `$${log.cost.toFixed(5)}` : "$0.00"}
                  </td>
                  <td className="p-4">
                    {log.status === "blocked" ? (
                      <span className="text-xs text-destructive bg-destructive/10 border border-destructive/20 px-2 py-0.5 rounded">
                        {log.reason}
                      </span>
                    ) : (
                      <span className="text-xs text-muted-foreground">Normal routing</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
