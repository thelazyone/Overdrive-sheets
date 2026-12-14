export type Point = [number, number];
export function roundedContour(input: Point[], radius: number, bounds?: { w: number; h: number; b: number }, sharpCorners: readonly number[] = []) {
  return contour(input,radius,bounds,sharpCorners,true);
}
export function roundedPolyline(input: Point[], radius: number) {
  return contour(input,radius,undefined,[],false);
}
function contour(input: Point[], radius:number, bounds: { w:number; h:number; b:number } | undefined, sharpCorners:readonly number[], closed:boolean) {
    const close=closed?'Z':'';
    const { w = 0, h = 0, b = 0 } = bounds || {};
    const points = input.filter((v, i) => !i || Math.hypot(v[0]-input[i-1][0], v[1]-input[i-1][1]) > .00001);
    if (closed && points.length > 1 && Math.hypot(points[0][0]-points[points.length-1][0], points[0][1]-points[points.length-1][1]) < .00001) points.pop();
    if (!radius) return points.map((v,i) => `${i ? 'L' : 'M'}${v.join(' ')}`).join('')+close;
    const corners = points.map((v, i) => {
      if (!closed && (i===0 || i===points.length-1)) return {a:v,b:v,cornerR:0,sweep:0};
      const prev = points[(i+points.length-1)%points.length], next = points[(i+1)%points.length];
      const before = Math.hypot(prev[0]-v[0], prev[1]-v[1]), after = Math.hypot(next[0]-v[0], next[1]-v[1]);
      const u = [(prev[0]-v[0])/before, (prev[1]-v[1])/before];
      const outgoing = [(next[0]-v[0])/after, (next[1]-v[1])/after];
      const angle = Math.acos(Math.max(-1, Math.min(1, u[0]*outgoing[0]+u[1]*outgoing[1])));
      // Circular fillets: a 135-degree corner needs less setback than a square one.
      const cornerR = sharpCorners.includes(i) || bounds && (v[0] <= -b+.00001 || v[0] >= w+b-.00001 || v[1] <= -b+.00001 || v[1] >= h+b-.00001) ? 0 : radius;
      const distance = cornerR/Math.tan(angle/2);
      const sweep = u[0]*outgoing[1]-u[1]*outgoing[0] < 0 ? 1 : 0;
      return { sweep, cornerR, a: [v[0]+u[0]*distance, v[1]+u[1]*distance], b: [v[0]+outgoing[0]*distance, v[1]+outgoing[1]*distance] };
    });
    return corners.map((c, i) => `${i ? 'L' : 'M'}${c.a.join(' ')}${c.cornerR ? `A${c.cornerR} ${c.cornerR} 0 0 ${c.sweep} ${c.b.join(' ')}` : ''}`).join('')+close;
  }
