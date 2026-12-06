const DEFAULT_API_URL = "http://localhost:3000";

async function getStoredConfig() {
  const data = await chrome.storage.local.get(["apiUrl", "accessToken"]);
  return {
    apiUrl: (data.apiUrl || DEFAULT_API_URL).replace(/\/+$/, ""),
    accessToken: data.accessToken || "",
  };
}

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  (async () => {
    try {
      if (message.type === "SAVE_CONFIG") {
        await chrome.storage.local.set({
          apiUrl: (message.apiUrl || DEFAULT_API_URL).replace(/\/+$/, ""),
          accessToken: message.accessToken || "",
        });
        sendResponse({ ok: true });
        return;
      }

      if (message.type === "GET_CONFIG") {
        const config = await getStoredConfig();
        sendResponse({ ok: true, config });
        return;
      }

      if (message.type === "API_REQUEST") {
        const { apiUrl, accessToken } = await getStoredConfig();
        if (!accessToken) {
          sendResponse({
            ok: false,
            error: "Not connected to ResuMake. Open ResuMake Profile -> Connect Extension.",
          });
          return;
        }

        const res = await fetch(`${apiUrl}${message.path}`, {
          method: message.method || "GET",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${accessToken}`,
          },
          body: message.body ? JSON.stringify(message.body) : undefined,
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          sendResponse({
            ok: false,
            status: res.status,
            error: data.error || `Request failed (${res.status})`,
          });
          return;
        }

        sendResponse({ ok: true, data, apiUrl });
        return;
      }

      if (message.type === "FETCH_PDF_BASE64") {
        const { apiUrl, accessToken } = await getStoredConfig();
        if (!accessToken) {
          sendResponse({ ok: false, error: "Not connected to ResuMake." });
          return;
        }

        const qs = message.resumeId
          ? `?resumeId=${encodeURIComponent(message.resumeId)}`
          : "";
        const res = await fetch(`${apiUrl}/api/extension/pdf${qs}`, {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        });

        if (!res.ok) {
          sendResponse({ ok: false, error: `PDF fetch failed (${res.status})` });
          return;
        }

        const buffer = await res.arrayBuffer();
        const filename = res.headers.get("X-Resume-Filename") || "ResuMake_ATS.pdf";
        sendResponse({
          ok: true,
          base64: arrayBufferToBase64(buffer),
          filename,
        });
        return;
      }

      sendResponse({ ok: false, error: "Unknown message type" });
    } catch (err) {
      sendResponse({
        ok: false,
        error: err instanceof Error ? err.message : "Extension background error",
      });
    }
  })();

  return true;
});
