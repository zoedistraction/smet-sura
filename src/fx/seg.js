// Segmented control with a sliding pill.
export function initSeg(seg, onChange) {
  const pill = seg.querySelector(".seg__pill");
  const buttons = [...seg.querySelectorAll("button")];

  function place() {
    const active = seg.querySelector("button.is-active") || buttons[0];
    pill.style.width = `${active.offsetWidth}px`;
    pill.style.transform = `translateX(${active.offsetLeft}px)`;
  }

  buttons.forEach((b) =>
    b.addEventListener("click", () => {
      if (b.classList.contains("is-active")) return;
      buttons.forEach((x) => x.classList.toggle("is-active", x === b));
      place();
      onChange?.(b);
    })
  );

  place();
  window.addEventListener("resize", place);
  document.fonts?.ready.then(place);
  new ResizeObserver(place).observe(seg);
  return { place };
}

// Single-select chip group. Returns getter for active element.
export function initChips(group, onChange) {
  group.addEventListener("click", (e) => {
    const chip = e.target.closest("button");
    if (!chip || !group.contains(chip)) return;
    group.querySelectorAll("button").forEach((c) => c.classList.toggle("is-active", c === chip));
    onChange?.(chip);
  });
  return () => group.querySelector("button.is-active");
}
