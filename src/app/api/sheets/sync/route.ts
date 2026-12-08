import { NextResponse } from "next/server";
import { getAuthenticatedSupabase } from "@/lib/supabase-server";
import {
  isValidAppsScriptUrl,
  pullApplicationsFromSheet,
  pushBulkApplicationsToSheet,
} from "@/lib/sheets-sync";
import type { ApplicationRecord } from "@/types/resume";

export async function GET(req: Request) {
  try {
    const { supabase, user } = await getAuthenticatedSupabase(req);
    if (!supabase || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { data } = await supabase
      .from("user_profiles")
      .select(
        "sheets_webhook_url,sheets_secret,sheets_auto_sync,sheets_last_synced_at"
      )
      .eq("user_id", user.id)
      .maybeSingle();

    return NextResponse.json({
      config: {
        webhookUrl: data?.sheets_webhook_url || "",
        secret: data?.sheets_secret || "",
        autoSync: data?.sheets_auto_sync ?? true,
        lastSyncedAt: data?.sheets_last_synced_at || null,
      },
    });
  } catch (error) {
    console.error("GET /api/sheets/sync error:", error);
    return NextResponse.json(
      { error: "Failed to load Google Sheets config." },
      { status: 500 }
    );
  }
}

export async function PUT(req: Request) {
  try {
    const { supabase, user } = await getAuthenticatedSupabase(req);
    if (!supabase || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = (await req.json()) as {
      webhookUrl?: string;
      secret?: string;
      autoSync?: boolean;
    };

    const webhookUrl = (body.webhookUrl || "").trim();
    if (webhookUrl && !isValidAppsScriptUrl(webhookUrl)) {
      return NextResponse.json(
        {
          error:
            "Please paste a valid Google Apps Script Web App URL starting with https://script.google.com/macros/s/...",
        },
        { status: 400 }
      );
    }

    const { error } = await supabase.from("user_profiles").upsert(
      {
        user_id: user.id,
        sheets_webhook_url: webhookUrl || null,
        sheets_secret: (body.secret || "").trim() || null,
        sheets_auto_sync: body.autoSync ?? true,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" }
    );

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ saved: true });
  } catch (error) {
    console.error("PUT /api/sheets/sync error:", error);
    return NextResponse.json(
      { error: "Failed to save Google Sheets settings." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const { supabase, user } = await getAuthenticatedSupabase(req);
    if (!supabase || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = (await req.json()) as {
      direction?: "pull" | "push" | "both";
      webhookUrl?: string;
      secret?: string;
    };

    const direction = body.direction || "both";

    const { data: profile } = await supabase
      .from("user_profiles")
      .select("sheets_webhook_url,sheets_secret,sheets_auto_sync")
      .eq("user_id", user.id)
      .maybeSingle();

    const webhookUrl = (body.webhookUrl || profile?.sheets_webhook_url || "").trim();
    const secret = (
      body.secret !== undefined ? body.secret : profile?.sheets_secret || ""
    ).trim();

    if (!webhookUrl) {
      return NextResponse.json(
        { error: "Please enter and save your Google Apps Script Web App URL first." },
        { status: 400 }
      );
    }

    // Save webhookUrl/secret if provided in the sync call
    if (body.webhookUrl) {
      await supabase.from("user_profiles").upsert(
        {
          user_id: user.id,
          sheets_webhook_url: webhookUrl,
          sheets_secret: secret || null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id" }
      );
    }

    let pulled = 0;
    let created = 0;
    let updated = 0;
    let pushedInserted = 0;
    let pushedUpdated = 0;
    let sheetName = "Sheet1";
    let headers: string[] = [];

    // 1. PULL: Sheet -> ResuMake
    if (direction === "pull" || direction === "both") {
      const sheetData = await pullApplicationsFromSheet({ webhookUrl, secret });
      sheetName = sheetData.sheetName;
      headers = sheetData.headers;
      pulled = sheetData.rows.length;

      const { data: existingApps } = await supabase
        .from("applications")
        .select("*")
        .eq("user_id", user.id);

      const appsList = (existingApps || []) as ApplicationRecord[];
      const byUrl = new Map<string, ApplicationRecord>();
      const byCompanyRole = new Map<string, ApplicationRecord>();

      for (const app of appsList) {
        if (app.job_url) {
          byUrl.set(app.job_url.trim().toLowerCase(), app);
        }
        byCompanyRole.set(
          `${app.company.trim().toLowerCase()}||${app.role.trim().toLowerCase()}`,
          app
        );
      }

      const nowIso = new Date().toISOString();

      for (const row of sheetData.rows) {
        const urlKey = row.job_url ? row.job_url.trim().toLowerCase() : "";
        const crKey = `${row.company.trim().toLowerCase()}||${row.role.trim().toLowerCase()}`;
        const match = (urlKey ? byUrl.get(urlKey) : undefined) || byCompanyRole.get(crKey);

        if (match) {
          const { error: updateErr } = await supabase
            .from("applications")
            .update({
              company: row.company,
              role: row.role,
              platform: row.platform || match.platform,
              status: row.status,
              job_url: row.job_url || match.job_url,
              salary_range: row.salary_range || match.salary_range,
              applied_at: row.applied_at || match.applied_at,
              ats_score: row.ats_score ?? match.ats_score,
              notes: row.notes ?? match.notes,
              updated_at: nowIso,
            })
            .eq("id", match.id)
            .eq("user_id", user.id);

          if (!updateErr) updated++;
        } else {
          const { data: inserted, error: insertErr } = await supabase
            .from("applications")
            .insert([
              {
                user_id: user.id,
                company: row.company,
                role: row.role,
                platform: row.platform,
                status: row.status,
                job_url: row.job_url,
                salary_range: row.salary_range,
                applied_at:
                  row.applied_at || (row.status === "applied" ? nowIso : null),
                ats_score: row.ats_score,
                notes: row.notes,
                updated_at: nowIso,
              },
            ])
            .select()
            .single();

          if (!insertErr && inserted) {
            created++;
            const rec = inserted as ApplicationRecord;
            if (rec.job_url) byUrl.set(rec.job_url.trim().toLowerCase(), rec);
            byCompanyRole.set(crKey, rec);
          }
        }
      }
    }

    // 2. PUSH: ResuMake -> Sheet
    if (direction === "push" || direction === "both") {
      const { data: allApps } = await supabase
        .from("applications")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: true });

      const pushResult = await pushBulkApplicationsToSheet({
        webhookUrl,
        secret,
        applications: (allApps || []) as ApplicationRecord[],
      });

      pushedInserted = pushResult.inserted;
      pushedUpdated = pushResult.updated;
      sheetName = pushResult.sheetName || sheetName;
    }

    const syncedAt = new Date().toISOString();
    await supabase
      .from("user_profiles")
      .update({ sheets_last_synced_at: syncedAt })
      .eq("user_id", user.id);

    const { data: refreshedApps } = await supabase
      .from("applications")
      .select(
        "*, resume:resumes(resume_id,title,share_token,ats_score,target_role,target_company)"
      )
      .eq("user_id", user.id)
      .order("updated_at", { ascending: false });

    return NextResponse.json({
      ok: true,
      direction,
      sheetName,
      headers,
      pulled,
      created,
      updated,
      pushedInserted,
      pushedUpdated,
      lastSyncedAt: syncedAt,
      applications: refreshedApps || [],
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Google Sheets sync failed.";
    console.error("POST /api/sheets/sync error:", error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
