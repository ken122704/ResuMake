const apiUrlEl = document.getElementById("api-url");
const tokenEl = document.getElementById("token-input");
const saveBtn = document.getElementById("save-btn");
const scanBtn = document.getElementById("scan-btn");
const autofillBtn = document.getElementById("autofill-btn");
const logBtn = document.getElementById("log-btn");
const badgeEl = document.getElementById("conn-badge");
const userInfoEl = document.getElementById("user-info");
const feedbackEl = document.getElementById("feedback");

function updateLinks(baseUrl) {
  const clean = (baseUrl || "http://localhost:3000").replace(/\/+$/, "");
  document.getElementById("link-jobs").href = `${clean}/jobs`;
  document.getElementById("link-tracker").href = `${clean}/tracker`;
  document.getElementById("link-profile").href = `${clean}/profile#extension`;
}

async function refreshConnectionStatus() {
  const { config } = await chrome.runtime.sendMessage({ type: "GET_CONFIG" });
  apiUrlEl.value = config.apiUrl || "http://localhost:3000";
  tokenEl.value = config.accessToken || "";
  updateLinks(apiUrlEl.value);

  if (!config.accessToken) {
    badgeEl.textContent = "Disconnected";
    badgeEl.className = "badge badge-off";
    userInfoEl.textContent = "Open ResuMake -> Profile -> Connect Extension.";
    return;
  }

  const boot = await chrome.runtime.sendMessage({
    type: "API_REQUEST",
    method: "GET",
    path: "/api/extension/bootstrap",
  });

  if (boot?.ok) {
    badgeEl.textContent = "Connected";
    badgeEl.className = "badge badge-on";
    const masterTitle = boot.data?.masterResume?.title || "No Master Resume yet";
    userInfoEl.textContent = `${boot.data.user.email} · Master: ${masterTitle}`;
  } else {
    badgeEl.textContent = "Token Expired";
    badgeEl.className = "badge badge-off";
    userInfoEl.textContent = boot?.error || "Reconnect from Profile page.";
  }
}

async function sendToActiveTab(type) {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) {
    feedbackEl.textContent = "No active tab found.";
    return;
  }
  try {
    await chrome.tabs.sendMessage(tab.id, { type });
    feedbackEl.textContent = "Action triggered on active tab!";
  } catch {
    feedbackEl.textContent =
      "Open OnlineJobs.ph, JobStreet, Indeed, or a supported ATS page first.";
  }
}

saveBtn.addEventListener("click", async () => {
  await chrome.runtime.sendMessage({
    type: "SAVE_CONFIG",
    apiUrl: apiUrlEl.value.trim() || "http://localhost:3000",
    accessToken: tokenEl.value.trim(),
  });
  feedbackEl.textContent = "Saved! Checking connection...";
  await refreshConnectionStatus();
});

scanBtn.addEventListener("click", () => sendToActiveTab("TRIGGER_SCAN"));
autofillBtn.addEventListener("click", () => sendToActiveTab("TRIGGER_AUTOFILL"));
logBtn.addEventListener("click", () => sendToActiveTab("TRIGGER_LOG_APPLIED"));

refreshConnectionStatus();
