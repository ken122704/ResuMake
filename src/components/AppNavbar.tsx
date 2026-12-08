"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Briefcase,
  Compass,
  LayoutGrid,
  LogOut,
  Menu,
  Plus,
  Sparkles,
  UserCog,
  X,
} from "lucide-react";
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
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleSignOut = async () => {
    setMobileOpen(false);
    await supabase.auth.signOut();
    router.push("/login");
  };

  return (
    <header className="pb-4 mb-6 md:pb-5 md:mb-8 border-b border-slate-200 dark:border-slate-800 print:hidden">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-4 lg:gap-6 min-w-0">
          <Link
            href="/dashboard"
            className="shrink-0 transition-opacity hover:opacity-80"
            onClick={() => setMobileOpen(false)}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo-full.png"
              alt="ResuMake Logo"
              className="h-11 sm:h-14 md:h-16 w-auto object-contain select-none cursor-pointer"
            />
          </Link>

          {/* Desktop Navigation */}
          <nav className="hidden lg:flex items-center gap-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active =
                pathname === item.href || pathname.startsWith(`${item.href}/`);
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

        {/* Desktop Actions */}
        <div className="hidden lg:flex items-center gap-2 shrink-0">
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

        {/* Mobile Actions & Hamburger */}
        <div className="flex lg:hidden items-center gap-1.5 shrink-0">
          <Link href="/builder/new" onClick={() => setMobileOpen(false)}>
            <Button size="sm" variant="outline" className="gap-1 px-2.5">
              <Plus className="h-4 w-4" />
              <span className="hidden xs:inline">New</span>
            </Button>
          </Link>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </Button>
        </div>
      </div>

      {/* Mobile Collapsible Navigation Drawer */}
      {mobileOpen && (
        <div className="lg:hidden mt-3 pt-3 border-t border-slate-200 dark:border-slate-800 space-y-1">
          <nav className="grid grid-cols-1 gap-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active =
                pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                >
                  <Button
                    variant={active ? "secondary" : "ghost"}
                    className={cn(
                      "w-full justify-start gap-2.5 h-10 font-medium",
                      active
                        ? "bg-blue-50 text-blue-700 hover:bg-blue-100 dark:bg-blue-950/60 dark:text-blue-300"
                        : "text-slate-700 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                    )}
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </Button>
                </Link>
              );
            })}
          </nav>

          <div className="pt-2 mt-2 border-t border-slate-100 dark:border-slate-800 flex gap-2">
            <Link
              href="/builder/new"
              className="flex-1"
              onClick={() => setMobileOpen(false)}
            >
              <Button variant="outline" className="w-full gap-1.5 h-9">
                <Plus className="h-4 w-4" />
                New Resume
              </Button>
            </Link>
            <Button
              variant="ghost"
              onClick={handleSignOut}
              className="text-slate-600 hover:text-red-600 dark:text-slate-400 gap-1.5 h-9"
            >
              <LogOut className="h-4 w-4" />
              Sign Out
            </Button>
          </div>
        </div>
      )}
    </header>
  );
}
