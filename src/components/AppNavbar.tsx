"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Sparkles, LayoutGrid, LogOut, Plus, Briefcase, UserCog, Compass } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/dashboard", label: "Workspace", icon: LayoutGrid },
  { href: "/optimize", label: "AI Optimizer", icon: Sparkles },
  { href: "/jobs", label: "Best Matches", icon: Compass },
  { href: "/tracker", label: "Tracker", icon: Briefcase },
  { href: "/profile", label: "Profile", icon: UserCog },
];

export function AppNavbar() {
  const pathname = usePathname();
  const router = useRouter();

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    router.push("/login");
  };

  return (
    <header className="flex flex-wrap items-center justify-between gap-4 pb-5 mb-8 border-b border-slate-200 dark:border-slate-800 print:hidden">
      <div className="flex items-center gap-6">
        <Link href="/dashboard" className="transition-opacity hover:opacity-80">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/logo-full.png"
            alt="ResuMake Logo"
            className="h-14 md:h-16 w-auto object-contain select-none cursor-pointer"
          />
        </Link>

        <nav className="flex items-center gap-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link key={item.href} href={item.href}>
                <Button
                  variant={active ? "secondary" : "ghost"}
                  size="sm"
                  className={cn(
                    "gap-1.5 font-medium",
                    active
                      ? "bg-blue-50 text-blue-700 hover:bg-blue-100 dark:bg-blue-950/60 dark:text-blue-300"
                      : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                  )}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </Button>
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="flex items-center gap-2">
        <Link href="/builder/new">
          <Button size="sm" variant="outline" className="gap-1.5">
            <Plus className="h-4 w-4" />
            New Resume
          </Button>
        </Link>
        <Button
          variant="ghost"
          size="sm"
          onClick={handleSignOut}
          className="text-slate-500 hover:text-slate-900 dark:hover:text-white gap-1.5"
        >
          <LogOut className="h-4 w-4" />
          Sign Out
        </Button>
      </div>
    </header>
  );
}
