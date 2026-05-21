"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Activity, Coins, Server, ShieldAlert } from "lucide-react";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar } from 'recharts';
import { api, type Metrics } from "@/lib/api";

const emptyMetrics: Metrics = {
  totalTokens: 0,
  totalCost: 0,
  requests: 0,
  blockedRequests: 0,
  usage: [],
  modelCosts: [],
};

function compactNumber(value: number) {
  return Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 2 }).format(value);
}

export default function Dashboard() {
  const [metrics, setMetrics] = useState<Metrics>(emptyMetrics);
  const [loading, setLoading] = useState(true);
  const [mounted, setMounted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const mountTimer = window.setTimeout(() => setMounted(true), 0);
    let active = true;
    async function loadMetrics() {
      try {
        const nextMetrics = await api.metrics();
        if (active) {
          setMetrics(nextMetrics);
          setError(null);
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Could not load metrics");
      } finally {
        if (active) setLoading(false);
      }
    }

    loadMetrics();
    const timer = window.setInterval(loadMetrics, 10000);
    return () => {
      active = false;
      window.clearTimeout(mountTimer);
      window.clearInterval(timer);
    };
  }, []);

  const usageData = metrics.usage.length ? metrics.usage : [{ time: "Now", tokens: 0, requests: 0 }];
  const modelData = metrics.modelCosts.length ? metrics.modelCosts : [{ name: "No usage yet", cost: 0 }];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Overview</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            {error ? "Backend unavailable. Start FastAPI on port 8000." : "Real-time metrics for your AI Gateway."}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="flex items-center gap-2 text-xs font-medium px-3 py-1.5 rounded-full bg-primary/10 text-primary border border-primary/20">
            <span className="w-2 h-2 rounded-full bg-primary animate-pulse"></span>
            {loading ? "Loading" : "Live"}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard 
          title="Total Tokens" 
          value={compactNumber(metrics.totalTokens)} 
          trend="24h" 
          trendUp={true}
          icon={<Server className="text-blue-500" size={20} />} 
          color="bg-blue-500/10 border-blue-500/20"
        />
        <MetricCard 
          title="Total Cost" 
          value={`$${metrics.totalCost.toFixed(2)}`} 
          trend="tracked" 
          trendUp={true}
          icon={<Coins className="text-yellow-500" size={20} />} 
          color="bg-yellow-500/10 border-yellow-500/20"
        />
        <MetricCard 
          title="Requests" 
          value={compactNumber(metrics.requests)} 
          trend="total" 
          trendUp={false}
          icon={<Activity className="text-primary" size={20} />} 
          color="bg-primary/10 border-primary/20"
        />
        <MetricCard 
          title="Blocked Requests" 
          value={compactNumber(metrics.blockedRequests)} 
          trend="guarded" 
          trendUp={false}
          icon={<ShieldAlert className="text-destructive" size={20} />} 
          color="bg-destructive/10 border-destructive/20"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 glass-card rounded-xl p-6 border border-border">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-lg font-semibold">Token Usage</h2>
            <select className="bg-secondary/50 border border-border rounded-md text-sm px-2 py-1 outline-none focus:border-primary/50">
              <option>Today</option>
              <option>Last 7 Days</option>
              <option>Last 30 Days</option>
            </select>
          </div>
          <div className="h-[300px] w-full">
            {mounted ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={usageData} margin={{ top: 0, right: 0, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="colorTokens" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.3}/>
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
                  <XAxis dataKey="time" stroke="#52525b" fontSize={12} tickLine={false} axisLine={false} />
                  <YAxis stroke="#52525b" fontSize={12} tickLine={false} axisLine={false} tickFormatter={(value) => `${value / 1000}k`} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#18181b', borderColor: '#27272a', borderRadius: '8px' }}
                    itemStyle={{ color: '#e4e4e7' }}
                  />
                  <Area type="monotone" dataKey="tokens" stroke="#10b981" strokeWidth={2} fillOpacity={1} fill="url(#colorTokens)" />
                </AreaChart>
              </ResponsiveContainer>
            ) : null}
          </div>
        </div>

        <div className="glass-card rounded-xl p-6 border border-border">
          <h2 className="text-lg font-semibold mb-6">Cost by Model</h2>
          <div className="h-[300px] w-full">
            {mounted ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={modelData} layout="vertical" margin={{ top: 0, right: 0, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#27272a" horizontal={true} vertical={false} />
                  <XAxis type="number" stroke="#52525b" fontSize={12} tickLine={false} axisLine={false} tickFormatter={(value) => `$${value}`} />
                  <YAxis dataKey="name" type="category" stroke="#e4e4e7" fontSize={12} tickLine={false} axisLine={false} width={80} />
                  <Tooltip
                    cursor={{fill: '#27272a', opacity: 0.4}}
                    contentStyle={{ backgroundColor: '#18181b', borderColor: '#27272a', borderRadius: '8px' }}
                    formatter={(value) => [`$${Number(value ?? 0).toFixed(2)}`, 'Cost']}
                  />
                  <Bar dataKey="cost" fill="#3b82f6" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

function MetricCard({ title, value, trend, trendUp, icon, color }: { title: string, value: string, trend: string, trendUp: boolean, icon: ReactNode, color: string }) {
  return (
    <div className="glass-card rounded-xl p-5 border border-border flex flex-col justify-between hover:border-primary/30 transition-colors group">
      <div className="flex justify-between items-start">
        <p className="text-sm text-muted-foreground font-medium">{title}</p>
        <div className={`p-2 rounded-lg ${color} transition-transform group-hover:scale-110`}>
          {icon}
        </div>
      </div>
      <div className="mt-4 flex items-end justify-between">
        <h3 className="text-3xl font-bold tracking-tight">{value}</h3>
        <p className={`text-xs font-medium flex items-center ${trendUp ? 'text-primary' : 'text-destructive'}`}>
          {trend}
        </p>
      </div>
    </div>
  );
}
