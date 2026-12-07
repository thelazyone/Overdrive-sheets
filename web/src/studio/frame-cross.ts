/** Rail junction used by cards and recap sheets: a detached plus with arm-shaped clearance. */
export function frameCross(x: number, y: number, arm: number, gap: number, line: number, background: string, foreground: string, leftArm = true, topArm = true, bottomArm = true) {
  const path = `M${leftArm ? x-arm : x} ${y}H${x+arm}M${x} ${topArm ? y-arm : y}V${bottomArm ? y+arm : y}`;
  return `<path d="${path}" fill="none" stroke="${background}" stroke-width="${line+2*gap}" stroke-linecap="square"/><path d="${path}" fill="none" stroke="${foreground}" stroke-width="${line}"/>`;
}
