"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Activity, Gauge, KeyRound, Plug, Shield, MessageSquare } from "lucide-react";

const navItems = [
  { href: "/", label: "Overview", icon: Gauge },
  { href: "/keys", label: "API Keys", icon: KeyRound },
  { href: "/providers", label: "Providers", icon: Plug },
  { href: "/chat", label: "Interactive Chat", icon: MessageSquare },
  { href: "/logs", label: "Traffic Logs", icon: Activity },
];

export function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="hidden md:flex fixed left-0 top-0 h-screen w-64 flex-col border-r border-border bg-card/70 glass z-20">
      <div className="h-16 flex items-center gap-3 px-6 border-b border-border">
        <div className="w-9 h-9 rounded-lg bg-primary/15 border border-primary/25 flex items-center justify-center">
          <Shield size={19} className="text-primary" />
        </div>
        <div>
          <p className="text-sm font-bold leading-none">TokenGuard</p>
          <p className="text-xs text-muted-foreground mt-1">AI API Gateway</p>
        </div>
      </div>

      <nav className="flex-1 p-4 space-y-1">
        {navItems.map((item) => {
          const active = pathname === item.href;
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                active
                  ? "bg-primary text-black"
                  : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground"
              }`}
            >
              <Icon size={17} />
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="p-4 border-t border-border">
        <div className="rounded-lg border border-border bg-secondary/20 p-3">
          <p className="text-xs font-semibold text-foreground">Gateway</p>
          <p className="text-xs text-muted-foreground mt-1">localhost:8000</p>
        </div>
      </div>
    </aside>
  );
}
