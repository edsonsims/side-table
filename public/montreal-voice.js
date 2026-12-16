(() => {
  const byId = (id) => document.getElementById(id);
  function status(id, description, ok = false) {
    const field = byId(id);
    field.textContent = description;
    field.dataset.ok = String(ok);
  }
  let active = null;
  const button = byId("check");
  async function refresh() {
    try {
      const res = await fetch("/api/mtl/config", { cache: "no-store" });
      if (!res.ok) throw Error();
      const config = await res.json();
      const state = config.voiceState;
      const configured = !!state && state !== "disabled";
      status(
        "keys",
        configured ? "Present" : state ? "Not configured" : "Restart needed",
        configured,
      );
      status(
        "worker",
        {
          local: "Realtime on demand",
          online: "Connected",
          starting: "Connecting…",
          external: "Managed separately",
          disabled: config.deviceSpeech ? "Local voice" : "Browser dictation",
          unavailable: "Offline",
        }[state] || "Older server",
        state === "online" || !!config.deviceSpeech,
      );
      byId("realtime").hidden = !config.realtimeTest;
      byId("guided").hidden = config.conciergeProtocol !== 2;
      if (config.realtimeTest && config.conciergeProtocol !== 2)
        status(
          "notice",
          "This server predates guided menus. Run ./Open-Montreal.command --realtime in Terminal to open the updated map.",
        );
      byId("device").hidden = !config.deviceSpeech || !!config.realtimeTest;
      byId("setup").hidden = !!config.voice || !!config.deviceSpeech;
      byId("probe").hidden = !configured;
      button.hidden = !configured;
      byId("model").textContent = config.voiceModel || "";
      button.disabled = !configured || !window.LivekitClient || !!active;
      if (!state) status("notice", "Open Side Table with the updated launcher to use this check.");
      if (["starting", "unavailable", "online"].includes(state))
        setTimeout(refresh, state === "starting" ? 2000 : 10000);
    } catch {
      button.disabled = true;
      status("keys", "Unavailable");
      status("worker", "Unavailable");
      byId("realtime").hidden = true;
      byId("device").hidden = true;
      byId("setup").hidden = false;
      status("notice", "Start the Side Table server and reload this page.");
    }
  }
  button.onclick = async () => {
    if (active) return;
    const room = (active = new window.LivekitClient.Room());
    button.disabled = true;
    status("room", "Connecting…");
    status("notice", "");
    try {
      const response = await fetch("/api/table/voice?city=montreal&probe=1", {
        method: "POST",
        cache: "no-store",
        signal: AbortSignal.timeout(5000),
      });
      if (!response.ok) throw Error();
      const access = await response.json();
      await room.connect(access.url, access.token, {
        autoSubscribe: false,
        maxRetries: 0,
        websocketTimeout: 10000,
        peerConnectionTimeout: 12000,
      });
      status("room", "Connected", true);
      await room.disconnect();
      status("room", "Verified", true);
      status(
        "notice",
        "The room accepted the local token and disconnected. The concierge has a separate connection.",
      );
    } catch {
      status("room", "Couldn’t connect");
      status("notice", "Check the local server, network and LiveKit project credentials.");
    } finally {
      await room.disconnect().catch(() => {});
      active = null;
      button.disabled = false;
    }
  };
  window.addEventListener("pagehide", () => active?.disconnect());
  void refresh();
})();
