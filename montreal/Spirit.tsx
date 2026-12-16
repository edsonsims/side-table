import { useEffect, useRef, type RefObject } from "react";
import { AudioLines, Square } from "lucide-react";

type Voice = {
  state: "off" | "connecting" | "listening" | "speaking";
  energy: RefObject<number>;
  toggle: () => void;
};

// Nested luminous filaments on a gently deforming sphere. Animate in a small,
// high-DPI canvas independently of React and the city camera.
export function Spirit({ voice, fr, locked }: { voice: Voice; fr: boolean; locked: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const current = useRef(voice.state);
  current.current = voice.state;
  useEffect(() => {
    const node = canvas.current!;
    const ctx = node.getContext("2d");
    if (!ctx) return;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)");
    const tau = Math.PI * 2;
    let frame = 0,
      last = -100,
      energy = 0,
      time = 0;
    const paint = (now: number) => {
      if (document.hidden) return;
      const state = current.current;
      const active = state !== "off";
      if (!reduce.matches) frame = requestAnimationFrame(paint);
      if (now - last < (active ? 22 : 39)) return;
      const dt = Math.min(65, now - last);
      last = now;
      const target = active ? voice.energy.current : 0;
      energy += (target - energy) * (energy < target ? 0.52 : 0.18);
      time += dt * (state === "connecting" ? 0.0036 : active ? 0.0017 + energy * 0.002 : 0.00064);
      const t = time;
      ctx.setTransform(2, 0, 0, 2, 220, 220);
      ctx.clearRect(-110, -110, 220, 220);
      ctx.globalCompositeOperation = "lighter";
      const cool = state === "listening";
      const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 108);
      glow.addColorStop(0, cool ? "#67ffe73a" : "#ff622633");
      glow.addColorStop(0.53, cool ? "#32cebd40" : "#ef552533");
      glow.addColorStop(1, "#e8774400");
      ctx.fillStyle = glow;
      ctx.fillRect(-110, -110, 220, 220);
      for (let ring = 0; ring < 3; ring++) {
        const gradient = ctx.createLinearGradient(-66, -42, 60, 44);
        const colors = cool
          ? ["#bffaea", "#54d8c2", "#8fb9ff"]
          : ring === 0
            ? ["#ff7c36", "#ffb746", "#ef3b50"]
            : ring === 1
              ? ["#fff1a6", "#ff913e", "#f56130"]
              : ["#ffbf6a", "#ff6641", "#fe94ae"];
        colors.forEach((c, i) => gradient.addColorStop(i * 0.5, c));
        ctx.strokeStyle = gradient;
        for (let j = 0; j < 19; j++) {
          const u = j / 18,
            drift = t * (ring % 2 ? -1 : 1) + ring * 2.2;
          ctx.globalAlpha = j === 0 ? 0.8 : 0.09 + (1 - u) * 0.17;
          ctx.lineWidth = j === 0 ? 0.85 : 0.54;
          ctx.beginPath();
          for (let n = 0; n <= 108; n++) {
            const a = (n * tau) / 108;
            const r =
              64 +
              6 * Math.sin(a * 3 + drift + u * 2) +
              4 * Math.cos(a * 2 - drift * 1.4) +
              (4 + energy * 11) * Math.sin(5 * a + u + drift * 1.8) -
              u * (14 + 10 * Math.cos(2 * a + drift)) +
              2.7 * Math.sin(t * 2) +
              energy * 8;
            ctx.lineTo(r * Math.cos(a), r * Math.sin(a));
          }
          ctx.closePath();
          ctx.stroke();
        }
      }
      for (let i = 0; i < 122; i++) {
        const phase = (i * 0.791 + t * 0.09) % 1,
          a = i * 2.4 + t * 0.22;
        const r = 60 + phase * 44;
        ctx.globalAlpha = Math.sin(phase * Math.PI) * 0.85;
        ctx.fillStyle = i % 3 ? "#ffd789" : "#fff5de";
        ctx.beginPath();
        ctx.arc(r * Math.cos(a), r * Math.sin(a), i % 5 ? 0.56 : 1.04, 0, tau);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    };
    const start = () => {
      cancelAnimationFrame(frame);
      last = -100;
      paint(performance.now());
    };
    start();
    reduce.addEventListener("change", start);
    document.addEventListener("visibilitychange", start);
    return () => {
      cancelAnimationFrame(frame);
      reduce.removeEventListener("change", start);
      document.removeEventListener("visibilitychange", start);
    };
  }, [voice.energy]);
  const label =
    voice.state === "off"
      ? fr
        ? "Parler à la conciergerie"
        : "Talk to the concierge"
      : fr
        ? "Arrêter"
        : "Stop voice";
  return (
    <button
      type="button"
      className={"voice-orb " + voice.state}
      disabled={locked}
      onClick={voice.toggle}
      aria-label={label}
      title={label}
      aria-pressed={voice.state !== "off"}
    >
      <span className="core" />
      <canvas aria-hidden="true" ref={canvas} width={440} height={440} />
      {voice.state === "off" ? <AudioLines /> : <Square fill="currentColor" />}
    </button>
  );
}
