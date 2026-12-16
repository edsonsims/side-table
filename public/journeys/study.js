const $ = (s, root = document) => root.querySelector(s);
const byId = (round, id) => round.entries.find((p) => p.id === id);
const dialog = $("dialog"),
  play = $("#play");
const lab = location.hostname === "127.0.0.1" || location.hostname === "localhost";
const labels = {
  lea: ["$18 → $18 each", "Keep individual prices beside the dishes."],
  marc: ["One subtotal → all five", "Show every food subtotal for the party."],
  ines: ["Buried source → labeled price", "Label restaurant and delivery prices separately."],
};
function link(el, path) {
  if (!lab) {
    el.remove();
    return;
  }
  el.href = "http://127.0.0.1:4321/projects/side-table-montreal/" + path;
  el.target = "_blank";
  el.rel = "noopener noreferrer";
}
function tag(name, text) {
  const node = document.createElement(name);
  node.textContent = text;
  return node;
}
// Coordinates within the original 1360 × 850 Chrome screenshot.
// The full, unmodified frame is one click away.
function focus(frame, phase, id) {
  if (frame === "list") return phase === "before" ? [1006, 279, 340] : [977, 232, 382];
  if (frame === "detail") return id === "marc" ? [12, 171, 425] : [30, 408, 525];
  if (frame === "panel") return [0, 473, 592];
  if (frame === "source") return [34, 339, 359];
  if (frame === "intent") return [0, 343, 454];
  return [0, 200, 1360];
}
function arc(track, entry, phase, seek) {
  const n = entry.steps.length;
  const dots = entry.steps.map((s, i) => ({ x: (100 * (i + 0.5)) / n, y: 38 - 14 * s.score }));
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 100 76");
  svg.setAttribute("preserveAspectRatio", "none");
  svg.setAttribute("aria-hidden", "true");
  const path = (d, dash = false) => {
    const p = document.createElementNS(svg.namespaceURI, "path");
    p.setAttribute("d", d);
    p.setAttribute("stroke", dash ? "#ffffff40" : "currentColor");
    if (dash) p.setAttribute("stroke-dasharray", "3 5");
    p.setAttribute("stroke-width", dash ? 1 : 2);
    p.setAttribute("vector-effect", "non-scaling-stroke");
    p.setAttribute("fill", "none");
    svg.append(p);
  };
  path("M0 38 H100", true);
  path(
    dots
      .map(({ x, y }, i) => {
        if (!i) return "M" + x + " " + y;
        const prev = dots[i - 1],
          mid = (x + prev.x) / 2;
        return "C" + mid + " " + prev.y + " " + mid + " " + y + " " + x + " " + y;
      })
      .join(" "),
  );
  track.setAttribute("aria-label", phase + " simulated reactions");
  track.append(svg);
  entry.steps.forEach((s, i) => {
    const node = tag("button", s.label);
    node.style.setProperty("--point", dots[i].y + "px");
    node.style.left = dots[i].x + "%";
    node.style.width = 100 / n + "%";
    node.title = s.label + " · " + s.mood;
    node.setAttribute("aria-label", phase + " · " + node.title);
    node.onclick = () => seek(i);
    track.append(node);
  });
}
async function start() {
  const result = await fetch("./study.json");
  if (!result.ok) throw Error("Missing study");
  const data = await result.json();
  document.querySelectorAll("[data-lab]").forEach((a) => link(a, a.dataset.lab));
  $("#builds").textContent =
    "UI " +
    data.before.bundle.slice(0, 10) +
    " → " +
    data.after.bundle.slice(0, 10) +
    " · Catalog " +
    data.before.catalog.slice(0, 10);
  let lanes = [],
    timer = null,
    cursor = 2;
  function stop() {
    clearInterval(timer);
    timer = null;
    play.textContent = "▶  Replay both";
  }
  function draw(i) {
    cursor = i;
    for (const { el, phase, entry } of lanes) {
      const pos = Math.min(i, entry.steps.length - 1),
        step = entry.steps[pos];
      const button = $(".capture", el),
        img = $("img", button);
      const [x, y, width] = focus(step.frame, phase, entry.id);
      img.src = "./evidence/" + step.image;
      img.alt = step.observation;
      img.style.width = (1360 / width) * 100 + "%";
      img.style.transform = "translate(" + (-x / 1360) * 100 + "%," + (-y / 850) * 100 + "%)";
      // Link directly to the same moment on the native JourneyLab timeline.
      const timeMs = pos * 3000 + 125;
      const nativeLink = $(".run", el);
      if (nativeLink)
        link(
          nativeLink,
          "runs/" + entry.run + "?tab=journey&mode=original&at=" + timeMs + "&signal=" + pos,
        );
      const caption = entry.name + " · " + phase + " · " + step.label;
      button.setAttribute("aria-label", "Open full screenshot for " + caption);
      button.onclick = () => {
        stop();
        $("#photo-title").textContent = caption;
        const photo = $("img", dialog);
        photo.src = img.src;
        photo.alt = img.alt;
        dialog.showModal();
      };
      $(".fact", el).textContent = step.observation;
      $(".mood strong", el).textContent = step.mood;
      $("blockquote", el).textContent = "“" + step.reaction + "”";
      el.querySelectorAll(".arc button").forEach((b, j) =>
        b.setAttribute("aria-pressed", String(j === pos)),
      );
    }
  }
  function select(id) {
    stop();
    const before = byId(data.before, id),
      after = byId(data.after, id);
    $("#goal").textContent = before.name + " · " + before.goal;
    $("#finding").textContent = labels[id][1];
    $("#reason").textContent = before.interpretation + " " + after.interpretation;
    document
      .querySelectorAll(".profiles button")
      .forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.profile === id)));
    lanes = [before, after].map((entry, index) => {
      const phase = index ? "after" : "before";
      const el = $("#lane").content.firstElementChild.cloneNode(true);
      $("h3", el).textContent = index ? "After" : "Before";
      $(".route", el).textContent =
        entry.steps.length === 3
          ? "On the shortlist"
          : id === "marc"
            ? "Select another dish"
            : "Open menu & sources";

      arc($(".arc", el), entry, phase, (i) => {
        stop();
        draw(i);
      });
      return { el, phase, entry };
    });
    $("#lanes").replaceChildren(...lanes.map((l) => l.el));
    draw(2);
  }
  for (const entry of data.before.entries) {
    const button = tag("button", "");
    button.dataset.profile = entry.id;
    button.append(
      tag("b", entry.name),
      tag("span", entry.segment),
      tag("small", labels[entry.id][0]),
    );
    button.onclick = () => {
      if (location.hash === "#" + entry.id) select(entry.id);
      else location.hash = entry.id;
    };
    $(".profiles").append(button);
  }
  const route = () => select(byId(data.before, location.hash.slice(1))?.id ?? "ines");
  window.addEventListener("hashchange", route);
  route();
  play.disabled = false;
  play.onclick = () => {
    if (timer) {
      stop();
      return;
    }
    draw(0);
    play.textContent = "Ⅱ  Stop replay";
    timer = setInterval(() => {
      if (cursor + 1 >= Math.max(...lanes.map((l) => l.entry.steps.length))) {
        stop();
        return;
      }
      draw(cursor + 1);
    }, 3000);
  };
  $("#dismiss").onclick = () => dialog.close();
  dialog.onclick = (e) => {
    if (e.target === dialog) dialog.close();
  };
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stop();
  });
}
start().catch(() => {
  $("#goal").textContent = "Couldn’t load the study. Reload this page to retry.";
});
