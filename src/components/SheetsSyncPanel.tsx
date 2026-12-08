"use client";

import { useEffect, useState } from "react";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  FileSpreadsheet,
  RefreshCw,
  Save,
} from "lucide-react";
import { authFetch } from "@/lib/supabase";
import { GOOGLE_APPS_SCRIPT_TEMPLATE } from "@/lib/sheets-apps-script";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface SheetsSyncPanelProps {
  onSynced: (applications: unknown[]) => void;
  onStatusChange?: (connected: boolean) => void;
}

export function SheetsSyncPanel({
  onSynced,
  onStatusChange,
}: SheetsSyncPanelProps) {
  const [webhookUrl, setWebhookUrl] = useState("");
  const [secret, setSecret] = useState("");
  const [autoSync, setAutoSync] = useState(true);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const [loadingConfig, setLoadingConfig] = useState(true);
  const [saving, setSaving] = useState(false);
  const [syncingDir, setSyncingDir] = useState<"both" | "pull" | "push" | null>(
    null
  );
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [showGuide, setShowGuide] = useState(true);
  const [copiedScript, setCopiedScript] = useState(false);

  useEffect(() => {
    const loadConfig = async () => {
      try {
        const res = await authFetch("/api/sheets/sync");
        if (res.ok) {
          const json = await res.json();
          const cfg = json.config;
          if (cfg) {
            setWebhookUrl(cfg.webhookUrl || "");
            setSecret(cfg.secret || "");
            setAutoSync(cfg.autoSync ?? true);
            setLastSyncedAt(cfg.lastSyncedAt || null);
            onStatusChange?.(Boolean(cfg.webhookUrl));
            if (cfg.webhookUrl) {
              setShowGuide(false);
            }
          }
        }
      } finally {
        setLoadingConfig(false);
      }
    };

    loadConfig();
  }, [onStatusChange]);

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const res = await authFetch("/api/sheets/sync", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          webhookUrl,
          secret,
          autoSync,
        }),
      });
      const data = await res.json();
      if (res.status === 401) {
        throw new Error(
          "Your ResuMake login session expired. Please Sign Out and Sign In again, then retry."
        );
      }
      if (!res.ok) {
        throw new Error(data.error || "Could not save settings.");
      }
      onStatusChange?.(Boolean(webhookUrl.trim()));
      setMessage("Google Sheets sync settings saved!");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save settings.");
    } finally {
      setSaving(false);
    }
  };

  const handleSync = async (direction: "both" | "pull" | "push") => {
    if (!webhookUrl.trim()) {
      setError("Paste your deployed Apps Script Web App URL (/exec) first.");
      return;
    }

    setSyncingDir(direction);
    setError(null);
    setMessage(null);

    try {
      const res = await authFetch("/api/sheets/sync", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          direction,
          webhookUrl: webhookUrl.trim(),
          secret: secret.trim(),
        }),
      });
      const data = await res.json();
      if (res.status === 401) {
        throw new Error(
          "Your ResuMake login session expired. Please Sign Out and Sign In again, then retry."
        );
      }
      if (!res.ok) {
        throw new Error(data.error || "Sync failed.");
      }

      if (Array.isArray(data.applications)) {
        onSynced(data.applications);
      }
      if (data.lastSyncedAt) {
        setLastSyncedAt(data.lastSyncedAt);
      }
      onStatusChange?.(true);

      const parts: string[] = [];
      if (direction === "pull" || direction === "both") {
        parts.push(
          `Pulled ${data.pulled} rows (${data.created} new, ${data.updated} updated)`
        );
      }
      if (direction === "push" || direction === "both") {
        parts.push(
          `Pushed to "${data.sheetName}" (${data.pushedInserted} added, ${data.pushedUpdated} updated)`
        );
      }
      setMessage(parts.join(" · "));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Google Sheets sync failed.");
    } finally {
      setSyncingDir(null);
    }
  };

  const handleCopyScript = async () => {
    await navigator.clipboard.writeText(GOOGLE_APPS_SCRIPT_TEMPLATE);
    setCopiedScript(true);
    setTimeout(() => setCopiedScript(false), 2500);
  };

  if (loadingConfig) {
    return (
      <Card>
        <CardContent className="py-6 text-sm text-slate-500">
          Loading Google Sheets Sync settings...
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="border-emerald-200 dark:border-emerald-900/60">
      <CardHeader className="border-b">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2">
              <FileSpreadsheet className="h-5 w-5 text-emerald-600" />
              Google Sheets 2-Way Sync
            </CardTitle>
            <CardDescription className="mt-0.5">
              Import your existing spreadsheet rows into ResuMake and automatically mirror
              every new or updated application back to your Sheet.
            </CardDescription>
          </div>

          <div className="flex items-center gap-2">
            {lastSyncedAt && (
              <span className="text-xs text-slate-500">
                Last sync: {new Date(lastSyncedAt).toLocaleString()}
              </span>
            )}
            <span
              className={cn(
                "rounded-full px-2.5 py-0.5 text-xs font-semibold",
                webhookUrl.trim()
                  ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                  : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
              )}
            >
              {webhookUrl.trim() ? "Connected" : "Not Connected"}
            </span>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4 pt-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-1.5 md:col-span-2">
            <Label htmlFor="sheets-webhook-url">Apps Script Web App URL *</Label>
            <Input
              id="sheets-webhook-url"
              type="url"
              value={webhookUrl}
              onChange={(e) => setWebhookUrl(e.target.value)}
              placeholder="https://script.google.com/macros/s/.../exec"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="sheets-secret">Shared Secret (Optional)</Label>
            <Input
              id="sheets-secret"
              type="password"
              value={secret}
              onChange={(e) => setSecret(e.target.value)}
              placeholder="Must match SHARED_SECRET"
            />
          </div>
        </div>

        <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={autoSync}
            onChange={(e) => setAutoSync(e.target.checked)}
            className="rounded border-slate-300"
          />
          Auto-push to Google Sheets whenever I add, optimize, apply, or change status in
          ResuMake
        </label>

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
            {error}
          </div>
        )}

        {message && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300 flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {message}
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2 pt-1">
          <div className="grid grid-cols-1 sm:flex sm:flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5"
              onClick={() => handleSync("both")}
              disabled={syncingDir !== null}
            >
              <RefreshCw
                className={cn("h-3.5 w-3.5", syncingDir === "both" && "animate-spin")}
              />
              {syncingDir === "both" ? "Syncing Both Ways..." : "2-Way Sync Now"}
            </Button>

            <Button
              type="button"
              size="sm"
              variant="outline"
              className="gap-1.5"
              onClick={() => handleSync("pull")}
              disabled={syncingDir !== null}
            >
              <ArrowDownToLine className="h-3.5 w-3.5" />
              {syncingDir === "pull" ? "Importing..." : "Import from Sheet"}
            </Button>

            <Button
              type="button"
              size="sm"
              variant="outline"
              className="gap-1.5"
              onClick={() => handleSync("push")}
              disabled={syncingDir !== null}
            >
              <ArrowUpFromLine className="h-3.5 w-3.5" />
              {syncingDir === "push" ? "Pushing..." : "Push All to Sheet"}
            </Button>

            <Button
              type="button"
              size="sm"
              variant="secondary"
              className="gap-1.5"
              onClick={handleSave}
              disabled={saving}
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? "Saving..." : "Save URL"}
            </Button>

            <Button
              type="button"
              size="sm"
              variant="outline"
              className="gap-1.5"
              onClick={handleCopyScript}
            >
              {copiedScript ? (
                <Check className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copiedScript ? "Copied Script!" : "Copy Apps Script"}
            </Button>
          </div>

          <Button
            type="button"
            size="xs"
            variant="ghost"
            onClick={() => setShowGuide((prev) => !prev)}
            className="text-slate-600 dark:text-slate-300"
          >
            {showGuide ? (
              <ChevronUp className="mr-1 h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="mr-1 h-3.5 w-3.5" />
            )}
            {showGuide ? "Hide Setup Guide" : "2-Minute Setup Guide"}
          </Button>
        </div>

        {/* Collapsible Setup Instructions + Copyable Apps Script */}
        {showGuide && (
          <div className="rounded-lg border bg-slate-50 dark:bg-slate-900 p-4 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-semibold text-slate-900 dark:text-white text-sm">
                Connect Your Google Sheet in 2 Minutes (Auto-Matches Your Existing Columns)
              </div>
              <Button
                type="button"
                size="xs"
                variant="outline"
                onClick={handleCopyScript}
                className="gap-1"
              >
                {copiedScript ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copiedScript ? "Copied Apps Script!" : "Copy Apps Script"}
              </Button>
            </div>

            <ol className="list-decimal pl-5 space-y-1 text-slate-600 dark:text-slate-300 leading-relaxed">
              <li>
                Open your Google Sheet and click{" "}
                <strong>Extensions → Apps Script</strong>.
              </li>
              <li>
                Delete any placeholder code, click <strong>Copy Apps Script</strong>{" "}
                above, paste it into the editor, and click <strong>Save</strong>.
                <span className="text-slate-500">
                  {" "}
                  (It automatically detects your existing Row 1 columns like Company,
                  Role, Platform, Status, Date, Link, Salary, Notes.)
                </span>
              </li>
              <li>
                Click <strong>Deploy → New deployment</strong> → gear icon →{" "}
                <strong>Web app</strong>:
                <br />
                Set <em>Execute as</em>: <strong>Me</strong>, and <em>Who has access</em>:{" "}
                <strong>Anyone</strong> → click <strong>Deploy</strong> and authorize once.
              </li>
              <li>
                Copy the <strong>Web app URL</strong> (ends with{" "}
                <code className="bg-slate-200 dark:bg-slate-800 px-1 rounded">/exec</code>
                ), paste it into the input above, and click{" "}
                <strong>2-Way Sync Now</strong>!
              </li>
            </ol>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
