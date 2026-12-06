// Конфеті на CSS (без бібліотек). Не показується при prefers-reduced-motion.
export function confetti(count = 36) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const box = document.createElement("div");
  box.className = "confetti"; box.setAttribute("aria-hidden", "true");
  const colors = ["var(--accent)", "var(--ok)", "#f59e0b", "#ec4899", "#0ea5e9"];
  for (let i = 0; i < count; i++) {
    const s = document.createElement("span");
    s.style.cssText = `left:${Math.random() * 100}%;background:${colors[i % colors.length]};animation-delay:${(Math.random() * 0.6).toFixed(2)}s;animation-duration:${(1.8 + Math.random() * 1.4).toFixed(2)}s;--dx:${Math.round(Math.random() * 160 - 80)}px;--rot:${Math.round(Math.random() * 720)}deg`;
    box.append(s);
  }
  document.body.append(box);
  setTimeout(() => box.remove(), 3600);
}
