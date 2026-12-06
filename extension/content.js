(() => {
  const host = window.location.hostname.toLowerCase();

  function detectSite() {
    if (host.includes("onlinejobs.ph")) return "onlinejobs";
    if (host.includes("jobstreet.")) return "jobstreet";
    if (host.includes("indeed.")) return "indeed";
    if (
      host.includes("greenhouse.io") ||
      host.includes("lever.co") ||
      host.includes("myworkdayjobs.com")
    ) {
      return "ats";
    }
    if (host === "localhost" || host.endsWith(".vercel.app")) return "resumake";
    return "other";
  }

  const SITE = detectSite();

  function showToast(text, duration = 3500) {
    let el = document.getElementById("resumake-toast");
    if (!el) {
      el = document.createElement("div");
      el.id = "resumake-toast";
      document.body.appendChild(el);
    }
    el.textContent = text;
    el.style.display = "block";
    clearTimeout(el._timer);
    el._timer = setTimeout(() => {
      el.style.display = "none";
    }, duration);
  }

  // 1. Bridge on ResuMake web app: auto-connect extension when user clicks "Connect Chrome Extension"
  if (SITE === "resumake") {
    window.addEventListener("message", async (event) => {
      if (event.origin !== window.location.origin) return;
      if (event.data?.type === "RESUMAKE_EXTENSION_CONNECT" && event.data?.accessToken) {
        const res = await chrome.runtime.sendMessage({
          type: "SAVE_CONFIG",
          apiUrl: event.data.apiUrl || window.location.origin,
          accessToken: event.data.accessToken,
        });
        if (res?.ok) {
          showToast("ResuMake Chrome Extension connected!");
        }
      }
    });
    return;
  }

  // Helper: React/Vue-safe input value setter
  function setNativeValue(el, value) {
    if (!el || value == null || value === "") return false;
    const proto =
      el.tagName === "TEXTAREA"
        ? window.HTMLTextAreaElement.prototype
        : window.HTMLInputElement.prototype;
    const descriptor = Object.getOwnPropertyDescriptor(proto, "value");
    if (descriptor && descriptor.set) {
      descriptor.set.call(el, value);
    } else {
      el.value = value;
    }
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  }

  function base64ToFile(base64, filename) {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new File([bytes], filename, { type: "application/pdf" });
  }

  function attachPdfToInputs(base64, filename) {
    const fileInputs = Array.from(document.querySelectorAll('input[type="file"]'));
    let attached = 0;
    const pdfFile = base64ToFile(base64, filename);

    for (const input of fileInputs) {
      const accept = (input.getAttribute("accept") || "").toLowerCase();
      if (accept && !accept.includes("pdf") && !accept.includes("*") && !accept.includes("doc")) {
        continue;
      }
      try {
        const dt = new DataTransfer();
        dt.items.add(pdfFile);
        input.files = dt.files;
        input.dispatchEvent(new Event("change", { bubbles: true }));
        input.dispatchEvent(new Event("input", { bubbles: true }));
        attached++;
      } catch {
        // Ignore protected inputs
      }
    }
    return attached;
  }

  function getFieldLabelText(el) {
    const parts = [];
    if (el.id) {
      const lbl = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
      if (lbl) parts.push(lbl.textContent || "");
    }
    const parentLabel = el.closest("label");
    if (parentLabel) parts.push(parentLabel.textContent || "");
    parts.push(
      el.getAttribute("aria-label") || "",
      el.getAttribute("placeholder") || "",
      el.getAttribute("name") || "",
      el.id || ""
    );
    return parts.join(" ").toLowerCase();
  }

  function extractCurrentJobDetails() {
    const url = window.location.href;
    let role = "";
    let company = "";
    let description = "";

    if (SITE === "onlinejobs") {
      role =
        document.querySelector("h1")?.textContent?.trim() ||
        document.title.replace(/\s*[-|].*$/, "").trim();
      company =
        document.querySelector(".employer-name, [class*='employer']")?.textContent?.trim() ||
        "OnlineJobs.ph Employer";
      description =
        document.querySelector("#job-description, .job-description, main")?.innerText?.trim() ||
        document.body.innerText.slice(0, 4000);
    } else if (SITE === "jobstreet") {
      role =
        document.querySelector('[data-automation="job-detail-title"], h1')?.textContent?.trim() ||
        document.title;
      company =
        document.querySelector('[data-automation="advertiser-name"]')?.textContent?.trim() ||
        "JobStreet Employer";
      description =
        document.querySelector('[data-automation="jobAdDetails"], main')?.innerText?.trim() ||
        document.body.innerText.slice(0, 4000);
    } else if (SITE === "indeed") {
      role =
        document.querySelector(
          'h1.jobsearch-JobInfoHeader-title, [data-testid="jobsearch-JobInfoHeader-title"], h1'
        )?.textContent?.trim() || document.title;
      company =
        document.querySelector(
          '[data-testid="inlineHeader-companyName"], [data-company-name="true"]'
        )?.textContent?.trim() || "Indeed Employer";
      description =
        document.querySelector("#jobDescriptionText, main")?.innerText?.trim() ||
        document.body.innerText.slice(0, 4000);
    } else {
      role = document.querySelector("h1")?.textContent?.trim() || document.title;
      company = host.replace(/^www\./, "").split(".")[0] || "Employer";
      description = (document.querySelector("main") || document.body).innerText.slice(0, 4000);
    }

    return {
      role: role.slice(0, 200),
      company: company.slice(0, 150),
      description: description.slice(0, 4500),
      jobUrl: url,
      platform:
        SITE === "onlinejobs"
          ? "OnlineJobs.ph"
          : SITE === "jobstreet"
            ? "JobStreet"
            : SITE === "indeed"
              ? "Indeed"
              : "Direct",
    };
  }

  // 2. Scan Job Cards on Search Pages (OnlineJobs.ph, JobStreet, Indeed)
  function collectJobCards() {
    const cards = [];

    if (SITE === "onlinejobs") {
      const links = Array.from(document.querySelectorAll('a[href*="/jobseekers/job/"]'));
      const seen = new Set();
      for (const a of links) {
        const href = a.href;
        if (!href || seen.has(href)) continue;
        seen.add(href);
        const container = a.closest(".jobpost-cat-box, .card, li, div") || a;
        const heading =
          a.querySelector("h4, h3, h2") || container.querySelector("h4, h3, h2") || a;
        const role = (heading.textContent || "").trim();
        if (!role || role.length < 3) continue;
        cards.push({
          anchorEl: heading,
          externalId: href,
          role,
          company: "OnlineJobs.ph Employer",
          location: "Remote (Philippines)",
          salary:
            container.innerText.match(/(\$|PHP|₱)\s?[\d,]+(?:\s*[-–]\s*(\$|PHP|₱)?\s?[\d,]+)?(?:\/mo|\/hr|\/month)?/i)?.[0] ||
            "",
          jobUrl: href,
          jobDescription: (container.innerText || "").slice(0, 1000),
        });
      }
    } else if (SITE === "jobstreet") {
      const articles = Array.from(
        document.querySelectorAll('article[data-card-type="JobCard"], article')
      );
      for (const art of articles) {
        const link =
          art.querySelector('a[data-automation="jobTitle"]') ||
          art.querySelector('a[href*="/job/"]');
        if (!link || !link.href) continue;
        const role = (link.textContent || "").trim();
        const company =
          art.querySelector('[data-automation="jobCompany"]')?.textContent?.trim() ||
          "JobStreet Employer";
        const location =
          art.querySelector('[data-automation="jobLocation"]')?.textContent?.trim() ||
          "Philippines";
        const salary =
          art.querySelector('[data-automation="jobSalary"]')?.textContent?.trim() || "";
        cards.push({
          anchorEl: link,
          externalId: link.href.split("?")[0],
          role,
          company,
          location,
          salary,
          jobUrl: link.href,
          jobDescription: (art.innerText || "").slice(0, 1000),
        });
      }
    } else if (SITE === "indeed") {
      const items = Array.from(
        document.querySelectorAll(".job_seen_beacon, li .cardOutline, div[data-jk]")
      );
      for (const item of items) {
        const link =
          item.querySelector("a.jcs-JobTitle") || item.querySelector("a[data-jk]");
        if (!link || !link.href) continue;
        const role = (link.textContent || "").trim();
        const company =
          item.querySelector('[data-testid="company-name"], .companyName')?.textContent?.trim() ||
          "Indeed Employer";
        const location =
          item.querySelector('[data-testid="text-location"], .companyLocation')?.textContent?.trim() ||
          "";
        cards.push({
          anchorEl: link,
          externalId: link.getAttribute("data-jk") || link.href.split("&")[0],
          role,
          company,
          location,
          salary:
            item.querySelector('[data-testid="attribute_snippet_testid"]')?.textContent?.trim() ||
            "",
          jobUrl: link.href,
          jobDescription: (item.innerText || "").slice(0, 1000),
        });
      }
    }

    return cards.slice(0, 20);
  }

  function renderMatchBadge(anchorEl, score, reason) {
    if (!anchorEl) return;
    const parent = anchorEl.parentElement || anchorEl;
    const existing = parent.querySelector(".resumake-match-badge");
    if (existing) existing.remove();

    const badge = document.createElement("span");
    badge.className = `resumake-match-badge ${
      score >= 80
        ? "resumake-match-high"
        : score >= 65
          ? "resumake-match-mid"
          : "resumake-match-low"
    }`;
    badge.textContent = `ResuMake ${score}%`;
    if (reason) badge.title = reason;
    anchorEl.insertAdjacentElement("afterend", badge);
  }

  async function scanPageMatches(setStatus) {
    const cards = collectJobCards();
    if (cards.length === 0) {
      setStatus("No job list cards detected on this page. Open a search results page.");
      return;
    }

    setStatus(`Scoring ${cards.length} jobs against your Master Resume...`);
    const res = await chrome.runtime.sendMessage({
      type: "API_REQUEST",
      method: "POST",
      path: "/api/jobs/ingest",
      body: {
        source: SITE === "ats" ? "indeed" : SITE,
        jobs: cards.map(({ anchorEl: _el, ...rest }) => rest),
      },
    });

    if (!res?.ok) {
      setStatus(res?.error || "Failed to score listings.");
      return;
    }

    const matches = res.data?.matches || [];
    const byUrl = new Map(matches.map((m) => [m.jobUrl, m]));
    let badged = 0;

    for (const card of cards) {
      const m = byUrl.get(card.jobUrl);
      if (m) {
        renderMatchBadge(card.anchorEl, m.matchScore, m.matchReason);
        badged++;
      }
    }

    setStatus(`Scored ${badged} jobs & synced them to your ResuMake Best Matches!`);
    showToast(`Scored ${badged} job matches & synced to ResuMake!`);
  }

  let lastTailoredContext = null;

  async function logCurrentApplication(statusOverride = "applied", setStatus) {
    const current = extractCurrentJobDetails();
    const payload = {
      company: lastTailoredContext?.company || current.company,
      role: lastTailoredContext?.role || current.role,
      platform: lastTailoredContext?.platform || current.platform,
      job_url: current.jobUrl,
      resume_id: lastTailoredContext?.resumeId || null,
      ats_score: lastTailoredContext?.atsScore ?? null,
      status: statusOverride,
    };

    const res = await chrome.runtime.sendMessage({
      type: "API_REQUEST",
      method: "POST",
      path: "/api/applications",
      body: payload,
    });

    if (res?.ok) {
      const msg = `Logged "${payload.role}" to ResuMake Tracker as Applied!`;
      if (setStatus) setStatus(msg);
      showToast(msg);
    } else if (setStatus) {
      setStatus(res?.error || "Failed to log application.");
    }
  }

  function hookSubmitAutoTracker(setStatus) {
    if (document.body.dataset.resumakeSubmitHooked) return;
    document.body.dataset.resumakeSubmitHooked = "true";

    document.addEventListener(
      "submit",
      () => {
        if (lastTailoredContext) {
          logCurrentApplication("applied", setStatus);
        }
      },
      true
    );

    document.addEventListener(
      "click",
      (e) => {
        if (!lastTailoredContext) return;
        const btn = e.target?.closest?.('button, input[type="submit"]');
        if (!btn) return;
        const label = (btn.innerText || btn.value || "").toLowerCase();
        if (
          label.includes("submit application") ||
          label.includes("send application") ||
          label.includes("apply now") ||
          label.includes("send email")
        ) {
          setTimeout(() => logCurrentApplication("applied", setStatus), 800);
        }
      },
      true
    );
  }

  // 3. Auto-Tailor Resume + Autofill Form + Attach Harvard PDF
  async function tailorAndAutofill(setStatus) {
    setStatus("1/3 Loading Master Resume & Profile...");
    const boot = await chrome.runtime.sendMessage({
      type: "API_REQUEST",
      method: "GET",
      path: "/api/extension/bootstrap",
    });

    if (!boot?.ok) {
      setStatus(boot?.error || "Connect ResuMake first in Profile -> Extension.");
      return;
    }

    const masterResume = boot.data?.masterResume;
    const profile = boot.data?.profile || {};
    if (!masterResume?.resume_id) {
      setStatus("No Master Resume found in ResuMake. Upload one first.");
      return;
    }

    const job = extractCurrentJobDetails();
    setStatus(`2/3 Tailoring Harvard ATS resume for "${job.role}"...`);

    const opt = await chrome.runtime.sendMessage({
      type: "API_REQUEST",
      method: "POST",
      path: "/api/optimize-resume",
      body: {
        resumeId: masterResume.resume_id,
        jobDescription: job.description,
        jobUrl: job.jobUrl,
        platform: job.platform,
      },
    });

    if (!opt?.ok) {
      setStatus(opt?.error || "Optimization failed.");
      return;
    }

    const savedResume = opt.data.savedResume;
    const tailoredResume = opt.data.tailoredResume;
    const pd = tailoredResume?.personalDetails || masterResume.personal_details || {};
    const shareUrl = `${opt.apiUrl}${opt.data.sharePath || ""}`;
    const fullPitch = `${opt.data.tailoredPitch || ""}${
      shareUrl ? `\n\nResume (Harvard ATS): ${shareUrl}` : ""
    }`.trim();

    lastTailoredContext = {
      resumeId: savedResume.resume_id,
      atsScore: opt.data.atsFeedback?.score ?? null,
      company: opt.data.extractedJob?.company || job.company,
      role: opt.data.extractedJob?.role || job.role,
      platform: opt.data.extractedJob?.platform || job.platform,
    };

    // Fetch pure-black vector Harvard PDF & attach to any file inputs
    setStatus("3/3 Attaching Harvard PDF & autofilling fields...");
    let pdfAttached = 0;
    const pdfRes = await chrome.runtime.sendMessage({
      type: "FETCH_PDF_BASE64",
      resumeId: savedResume.resume_id,
    });
    if (pdfRes?.ok && pdfRes.base64) {
      pdfAttached = attachPdfToInputs(pdfRes.base64, pdfRes.filename);
    }

    // Fill visible form fields
    const inputs = Array.from(document.querySelectorAll("input, textarea")).filter(
      (el) =>
        el.type !== "hidden" &&
        el.type !== "file" &&
        el.type !== "checkbox" &&
        el.type !== "radio" &&
        !el.disabled &&
        !el.readOnly
    );

    const customQa = Array.isArray(profile.custom_qa) ? profile.custom_qa : [];
    const nameParts = (pd.fullName || "").trim().split(/\s+/);
    const firstName = nameParts[0] || "";
    const lastName = nameParts.slice(1).join(" ") || "";

    let filledCount = 0;

    for (const el of inputs) {
      const label = getFieldLabelText(el);
      let val = "";

      if (label.includes("subject")) {
        val = `Application for ${lastTailoredContext.role} - ${pd.fullName || "Candidate"}`;
      } else if (
        el.tagName === "TEXTAREA" &&
        (label.includes("message") ||
          label.includes("cover") ||
          label.includes("pitch") ||
          label.includes("about") ||
          SITE === "onlinejobs")
      ) {
        val = fullPitch;
      } else if (label.includes("first name") || label.includes("firstname")) {
        val = firstName;
      } else if (label.includes("last name") || label.includes("lastname")) {
        val = lastName;
      } else if (label.includes("full name") || label === "name" || label.includes("your name")) {
        val = pd.fullName || "";
      } else if (label.includes("email")) {
        val = pd.email || "";
      } else if (label.includes("phone") || label.includes("mobile")) {
        val = pd.phone || "";
      } else if (label.includes("location") || label.includes("city") || label.includes("address")) {
        val = pd.location || "";
      } else if (label.includes("linkedin")) {
        val = profile.linkedin_url || "";
      } else if (label.includes("github")) {
        val = profile.github_url || "";
      } else if (label.includes("portfolio") || label.includes("website")) {
        val = profile.portfolio_url || pd.profileLink || "";
      } else if (label.includes("salary") || label.includes("compensation") || label.includes("rate")) {
        val = profile.expected_salary || "";
      } else if (label.includes("notice") || label.includes("start date") || label.includes("availability")) {
        val = profile.notice_period || "";
      } else if (label.includes("authorization") || label.includes("authorized")) {
        val = profile.work_authorization || "";
      } else {
        // Match custom Q&A bank by keyword overlap
        for (const qa of customQa) {
          if (!qa.question || !qa.answer) continue;
          const words = qa.question
            .toLowerCase()
            .split(/\W+/)
            .filter((w) => w.length >= 4);
          const hits = words.filter((w) => label.includes(w)).length;
          if (hits >= 2) {
            val = qa.answer;
            break;
          }
        }
      }

      if (val && setNativeValue(el, val)) {
        filledCount++;
      }
    }

    // Always copy pitch to clipboard as backup for OnlineJobs / multi-step modals
    try {
      await navigator.clipboard.writeText(fullPitch);
    } catch {
      // Clipboard may require focus
    }

    hookSubmitAutoTracker(setStatus);

    const summary = `Ready! ATS ${lastTailoredContext.atsScore ?? "--"}% · Filled ${filledCount} fields · Attached ${pdfAttached} PDF · Pitch copied. Review & click Submit!`;
    setStatus(summary);
    showToast(summary, 6000);
  }

  // 4. Floating Copilot Widget on Supported Job Boards
  if (["onlinejobs", "jobstreet", "indeed", "ats"].includes(SITE)) {
    const root = document.createElement("div");
    root.id = "resumake-copilot-widget";
    let collapsed = false;

    const renderWidget = () => {
      if (collapsed) {
        root.innerHTML = `<button class="resumake-pill" id="rm-expand">✨ ResuMake Copilot</button>`;
        root.querySelector("#rm-expand").onclick = () => {
          collapsed = false;
          renderWidget();
        };
        return;
      }

      root.innerHTML = `
        <div class="resumake-panel">
          <div class="resumake-header">
            <span class="resumake-brand">✨ ResuMake Copilot</span>
            <button class="resumake-toggle" id="rm-collapse" title="Minimize">×</button>
          </div>
          <div class="resumake-btn-stack">
            <button class="resumake-btn resumake-btn-primary" id="rm-autofill">
              Tailor & Autofill This Job
            </button>
            <button class="resumake-btn" id="rm-scan">
              Scan Page Best Matches
            </button>
            <button class="resumake-btn" id="rm-log">
              Log as Applied to Tracker
            </button>
          </div>
          <div class="resumake-status" id="rm-status">
            Ready on ${SITE}. Human-in-the-loop: review before clicking Submit.
          </div>
        </div>
      `;

      const statusEl = root.querySelector("#rm-status");
      const setStatus = (msg) => {
        if (statusEl) statusEl.textContent = msg;
      };

      root.querySelector("#rm-collapse").onclick = () => {
        collapsed = true;
        renderWidget();
      };

      root.querySelector("#rm-scan").onclick = async (e) => {
        e.currentTarget.disabled = true;
        try {
          await scanPageMatches(setStatus);
        } finally {
          e.currentTarget.disabled = false;
        }
      };

      root.querySelector("#rm-autofill").onclick = async (e) => {
        e.currentTarget.disabled = true;
        try {
          await tailorAndAutofill(setStatus);
        } finally {
          e.currentTarget.disabled = false;
        }
      };

      root.querySelector("#rm-log").onclick = async (e) => {
        e.currentTarget.disabled = true;
        try {
          await logCurrentApplication("applied", setStatus);
        } finally {
          e.currentTarget.disabled = false;
        }
      };
    };

    renderWidget();
    document.body.appendChild(root);

    // Allow Popup to trigger actions on the active tab
    chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
      const statusEl = root.querySelector("#rm-status");
      const setStatus = (text) => {
        if (statusEl) statusEl.textContent = text;
      };
      if (msg.type === "TRIGGER_SCAN") {
        scanPageMatches(setStatus).then(() => sendResponse({ ok: true }));
        return true;
      }
      if (msg.type === "TRIGGER_AUTOFILL") {
        tailorAndAutofill(setStatus).then(() => sendResponse({ ok: true }));
        return true;
      }
      if (msg.type === "TRIGGER_LOG_APPLIED") {
        logCurrentApplication("applied", setStatus).then(() => sendResponse({ ok: true }));
        return true;
      }
    });
  }
})();
