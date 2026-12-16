// Keep the face / dish, caption, and small travel badge clear of other symbols.
// Placed markers have priority in order of importance, starting with the chosen table.
type Bounds = { left: number; right: number; top: number; bottom: number };
const intersects = (a: Bounds, b: Bounds) =>
  a.left < b.right && b.left < a.right && a.bottom > b.top && b.bottom > a.top;
export function placer(
  width: number,
  height: number,
  mobile: boolean,
  wide = false,
  credit = false,
  anchors: number[][] = [],
  addressWidth = 0,
) {
  const used: Bounds[] = [
    ...(addressWidth
      ? [{ left: width - addressWidth, right: width, top: height - 62, bottom: height }]
      : []),
    ...anchors.map(([x, y, r = 7]) => ({ left: x - r, right: x + r, top: y - r, bottom: y + r })),
    { left: 0, right: wide ? 282 : 120, top: 0, bottom: 48 },
    { left: 0, right: width, top: height - (credit || wide ? 22 : 10), bottom: height },
    {
      left: width - 43,
      right: width + 8,
      top: mobile ? 0 : height / 2 - 96,
      bottom: mobile ? 168 : height / 2 + 96,
    },
  ];
  return function place(
    sx: number,
    sy: number,
    r: number,
    text: string,
    labelWidth = 0,
    labelHeight = 0,
    plateWidth = 0,
  ) {
    const outside = sx < 0 || sy < 0 || sx > width || sy > height;
    if (outside) return { x: sx, y: sy, sx, sy, caption: false, outside };
    const half = Math.max(
      r + 6,
      labelWidth / 2 || Math.min(76, text.length * (mobile ? 3 : 3.5) + 11),
    );
    // The nearest open position is either the anchor or on an obstacle edge.
    // Consider corners too, so a narrow gap can be used without moving a plate
    // to a different neighbourhood. Never drop the photo bounds with the label.
    const top = r + 5;
    const noLabelCost = (labelWidth ? 190 : mobile ? 105 : 145) ** 2;
    let best: { x: number; y: number; caption: boolean; bounds: Bounds } | undefined;
    let cost = Infinity;
    for (const caption of [true, false]) {
      const xPad = Math.max(plateWidth / 2, caption ? half : r + 6);
      const bottom = r + (caption ? labelHeight || (mobile ? 34 : 42) : 4);
      if (xPad * 2 > width || top + bottom > height) continue;
      const xs = [Math.max(xPad, Math.min(width - xPad, sx))];
      const ys = [Math.max(top, Math.min(height - bottom, sy))];
      for (const b of used) {
        xs.push(b.left - xPad - 1, b.right + xPad + 1);
        ys.push(b.top - bottom - 1, b.bottom + top + 1);
      }
      for (const x of xs) {
        if (x < xPad || x > width - xPad) continue;
        for (const y of ys) {
          if (y < top || y > height - bottom) continue;
          const score = (x - sx) ** 2 + (y - sy) ** 2 + (caption ? 0 : noLabelCost);
          if (score >= cost) continue;
          const bounds = { left: x - xPad, right: x + xPad, top: y - top, bottom: y + bottom };
          if (used.some((b) => intersects(bounds, b))) continue;
          best = { x, y, caption, bounds };
          cost = score;
        }
      }
      if (cost <= noLabelCost) break;
    }
    if (best) {
      used.push(best.bounds);
      return { x: best.x, y: best.y, sx, sy, caption: best.caption, outside };
    }
    return { x: sx, y: sy, sx, sy, caption: false, outside };
  };
}
