import { Bell, Search, User } from "lucide-react";

export function Header() {
  return (
    <header className="h-16 border-b border-border bg-card/30 glass sticky top-0 z-10 flex items-center justify-between px-6">
      <div className="flex items-center gap-2 max-w-md w-full bg-secondary/50 rounded-lg px-3 py-1.5 border border-border focus-within:border-primary/50 transition-colors">
        <Search size={16} className="text-muted-foreground" />
        <input 
          type="text" 
          placeholder="Search keys, models, users..." 
          className="bg-transparent border-none outline-none text-sm text-foreground w-full placeholder:text-muted-foreground"
        />
      </div>

      <div className="flex items-center gap-4">
        <button className="relative p-2 rounded-full hover:bg-secondary transition-colors text-muted-foreground hover:text-foreground">
          <Bell size={18} />
          <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-primary rounded-full shadow-[0_0_5px_rgba(16,185,129,0.8)]"></span>
        </button>
        <div className="flex items-center gap-2 pl-4 border-l border-border">
          <div className="w-8 h-8 rounded-full bg-secondary flex items-center justify-center border border-border">
            <User size={16} className="text-muted-foreground" />
          </div>
          <span className="text-sm font-medium hidden sm:block">Admin</span>
        </div>
      </div>
    </header>
  );
}
