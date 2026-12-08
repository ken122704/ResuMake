/**
 * ResuMake 2-Way Google Sheets Sync (Apps Script Web App)
 *
 * Setup:
 * 1. Open your Google Sheet -> Extensions -> Apps Script.
 * 2. Paste this entire script and click Save.
 * 3. (Optional) Set SHARED_SECRET below to match the secret you enter in ResuMake Tracker.
 * 4. Click Deploy -> New deployment -> Select type: Web app
 *    - Execute as: Me
 *    - Who has access: Anyone
 * 5. Authorize once, copy the Web App URL (ends with /exec), and paste it in ResuMake -> Tracker -> Google Sheets Sync.
 */

var SHARED_SECRET = ""; // Optional: set a passphrase and enter the same one in ResuMake
var TARGET_SHEET_NAME = ""; // Optional: leave empty to use the first tab (gid=0)

var HEADER_MATCHERS = {
  company: ["company", "employer", "organization", "client", "business", "firm"],
  role: ["role", "position", "job title", "title", "job name", "job"],
  platform: ["platform", "source", "site", "portal", "job board", "channel", "where"],
  status: ["status", "stage", "state", "result", "outcome", "progress"],
  job_url: ["job link", "job url", "link", "url", "posting", "apply link"],
  salary_range: ["salary", "pay", "rate", "compensation", "budget", "offer"],
  applied_at: ["date applied", "applied date", "applied at", "date", "submitted", "applied"],
  ats_score: ["ats score", "ats", "match score", "score"],
  notes: ["notes", "remarks", "comments", "details", "follow up", "feedback"],
};

var DEFAULT_HEADERS = [
  "Date Applied",
  "Company",
  "Role",
  "Platform",
  "Status",
  "Salary",
  "ATS Score",
  "Job Link",
  "Notes",
];

function getTargetSheet() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (TARGET_SHEET_NAME) {
    var named = ss.getSheetByName(TARGET_SHEET_NAME);
    if (named) return named;
  }
  return ss.getSheets()[0];
}

function jsonResponse(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload)).setMimeType(
    ContentService.MimeType.JSON
  );
}

function checkSecret(provided) {
  if (!SHARED_SECRET) return true;
  return String(provided || "").trim() === String(SHARED_SECRET).trim();
}

function detectColumnMap(headers) {
  var map = {};
  var normalized = headers.map(function (h) {
    return String(h || "").trim().toLowerCase();
  });

  var fields = Object.keys(HEADER_MATCHERS);
  for (var i = 0; i < fields.length; i++) {
    var field = fields[i];
    var candidates = HEADER_MATCHERS[field];
    var foundIdx = -1;

    // Exact match pass
    for (var c = 0; c < candidates.length && foundIdx === -1; c++) {
      for (var col = 0; col < normalized.length; col++) {
        if (normalized[col] === candidates[c]) {
          foundIdx = col;
          break;
        }
      }
    }

    // Substring match pass
    for (var c2 = 0; c2 < candidates.length && foundIdx === -1; c2++) {
      for (var col2 = 0; col2 < normalized.length; col2++) {
        if (normalized[col2] && normalized[col2].indexOf(candidates[c2]) !== -1) {
          foundIdx = col2;
          break;
        }
      }
    }

    if (foundIdx !== -1) {
      map[field] = foundIdx;
    }
  }
  return map;
}

function ensureHeaders(sheet) {
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(DEFAULT_HEADERS);
    return DEFAULT_HEADERS;
  }
  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  var hasAny = headers.some(function (h) {
    return String(h || "").trim() !== "";
  });
  if (!hasAny) {
    sheet.getRange(1, 1, 1, DEFAULT_HEADERS.length).setValues([DEFAULT_HEADERS]);
    return DEFAULT_HEADERS;
  }
  return headers.map(function (h) {
    return String(h || "").trim();
  });
}

function formatCellValue(val) {
  if (val instanceof Date) {
    return val.toISOString();
  }
  return String(val == null ? "" : val).trim();
}

function doGet(e) {
  try {
    var secret = e && e.parameter ? e.parameter.secret : "";
    if (!checkSecret(secret)) {
      return jsonResponse({ ok: false, error: "Invalid secret token" });
    }

    var sheet = getTargetSheet();
    var headers = ensureHeaders(sheet);
    var colMap = detectColumnMap(headers);
    var lastRow = sheet.getLastRow();
    var rows = [];

    if (lastRow >= 2) {
      var values = sheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
      for (var r = 0; r < values.length; r++) {
        var rowVals = values[r];
        var isBlank = rowVals.every(function (v) {
          return String(v == null ? "" : v).trim() === "";
        });
        if (isBlank) continue;

        var getField = function (key) {
          return colMap[key] !== undefined ? formatCellValue(rowVals[colMap[key]]) : "";
        };

        rows.push({
          rowNumber: r + 2,
          company: getField("company"),
          role: getField("role"),
          platform: getField("platform"),
          status: getField("status"),
          job_url: getField("job_url"),
          salary_range: getField("salary_range"),
          applied_at: getField("applied_at"),
          ats_score: getField("ats_score"),
          notes: getField("notes"),
        });
      }
    }

    return jsonResponse({
      ok: true,
      sheetName: sheet.getName(),
      headers: headers,
      colMap: colMap,
      rows: rows,
    });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  }
}

function formatStatusForSheet(status) {
  var map = {
    saved: "Saved",
    applied: "Applied",
    interview: "Interview",
    offer: "Offer",
    rejected: "Rejected",
    ghosted: "Ghosted",
  };
  var key = String(status || "saved").toLowerCase();
  return map[key] || status || "Saved";
}

function formatDateForSheet(iso) {
  if (!iso) return "";
  var d = new Date(iso);
  if (isNaN(d.getTime())) return String(iso);
  return Utilities.formatDate(d, Session.getScriptTimeZone(), "yyyy-MM-dd");
}

function upsertOne(sheet, headers, colMap, app) {
  var lastRow = sheet.getLastRow();
  var targetRowIndex = -1;

  var incomingUrl = String(app.job_url || "").trim().toLowerCase();
  var incomingCompany = String(app.company || "").trim().toLowerCase();
  var incomingRole = String(app.role || "").trim().toLowerCase();

  if (lastRow >= 2) {
    var existing = sheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
    for (var r = 0; r < existing.length; r++) {
      var row = existing[r];
      var rowUrl =
        colMap.job_url !== undefined
          ? String(row[colMap.job_url] || "").trim().toLowerCase()
          : "";
      var rowCompany =
        colMap.company !== undefined
          ? String(row[colMap.company] || "").trim().toLowerCase()
          : "";
      var rowRole =
        colMap.role !== undefined
          ? String(row[colMap.role] || "").trim().toLowerCase()
          : "";

      if (incomingUrl && rowUrl && incomingUrl === rowUrl) {
        targetRowIndex = r + 2;
        break;
      }
      if (
        incomingCompany &&
        incomingRole &&
        rowCompany === incomingCompany &&
        rowRole === incomingRole
      ) {
        targetRowIndex = r + 2;
        break;
      }
    }
  }

  var rowValues =
    targetRowIndex !== -1
      ? sheet.getRange(targetRowIndex, 1, 1, headers.length).getValues()[0]
      : new Array(headers.length).fill("");

  var assign = function (field, val) {
    if (colMap[field] !== undefined && val !== undefined && val !== null) {
      rowValues[colMap[field]] = val;
    }
  };

  assign("company", app.company || "");
  assign("role", app.role || "");
  assign("platform", app.platform || "Direct");
  assign("status", formatStatusForSheet(app.status));
  assign("job_url", app.job_url || "");
  assign("salary_range", app.salary_range || "");
  assign("applied_at", formatDateForSheet(app.applied_at || app.created_at));
  assign("ats_score", app.ats_score != null ? String(app.ats_score) + "%" : "");
  assign("notes", app.notes || "");

  if (targetRowIndex !== -1) {
    sheet.getRange(targetRowIndex, 1, 1, headers.length).setValues([rowValues]);
    return "updated";
  } else {
    sheet.appendRow(rowValues);
    return "inserted";
  }
}

function doPost(e) {
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    if (!checkSecret(body.secret)) {
      return jsonResponse({ ok: false, error: "Invalid secret token" });
    }

    var sheet = getTargetSheet();
    var headers = ensureHeaders(sheet);
    var colMap = detectColumnMap(headers);

    var action = body.action || "upsert";
    var inserted = 0;
    var updated = 0;

    if (action === "bulk_upsert" && Array.isArray(body.applications)) {
      for (var i = 0; i < body.applications.length; i++) {
        var res = upsertOne(sheet, headers, colMap, body.applications[i]);
        if (res === "inserted") inserted++;
        else updated++;
      }
    } else if (body.application) {
      var resOne = upsertOne(sheet, headers, colMap, body.application);
      if (resOne === "inserted") inserted++;
      else updated++;
    }

    return jsonResponse({
      ok: true,
      sheetName: sheet.getName(),
      inserted: inserted,
      updated: updated,
    });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  }
}
