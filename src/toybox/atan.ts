// atan and atan2 in single precision, step for step as fdlibm does them, because Garmin's simulator gives fdlibm's
// last digit: fixtures/semantics atan. After fdlibm's s_atanf.c and e_atan2f.c:
// Copyright (C) 1993 by Sun Microsystems, Inc. All rights reserved. Developed at SunPro, a Sun Microsystems, Inc.
// business. Permission to use, copy, modify, and distribute this software is freely granted, provided that this
// notice is preserved.

const f = Math.fround;
const singles = (...xs: number[]) => xs.map(f);

const ANGLE = singles(4.6364760399e-1, 7.8539812565e-1, 9.8279368877e-1, 1.5707962513);
const ANGLE_REST = singles(5.0121582440e-9, 3.7748947079e-8, 3.4473217170e-8, 7.5497894159e-8);
const EVEN = singles(3.3333334327e-1, 1.4285714924e-1, 9.0908870101e-2, 6.6610731184e-2, 4.9768779427e-2, 1.6285819933e-2);
const ODD = singles(-2.0000000298e-1, -1.1111110449e-1, -7.6918758452e-2, -5.8335702866e-2, -3.6531571299e-2);
const PI = f(3.1415927410), PI_REST = f(-8.7422776573e-8);

const polynomial = (coefficients: number[], w: number) => coefficients.reduceRight((sum, c) => f(c + f(w * sum)));

function reduced(x: number): [step: number, x: number] {
  if (x < 0.4375) return [-1, x];
  if (x < 0.6875) return [0, f(f(f(2 * x) - 1) / f(2 + x))];
  if (x < 1.1875) return [1, f(f(x - 1) / f(x + 1))];
  if (x < 2.4375) return [2, f(f(x - 1.5) / f(1 + f(1.5 * x)))];
  return [3, f(-1 / x)];
}

export function singleAtan(whole: number): number {
  if (whole < 0) return -singleAtan(-whole);
  if (Number.isNaN(whole) || whole < 2 ** -29) return whole;
  if (whole >= 2 ** 25) return f(ANGLE[3]! + ANGLE_REST[3]!);
  const [step, x] = reduced(whole);
  const z = f(x * x), w = f(z * z);
  const bend = f(x * f(f(z * polynomial(EVEN, w)) + f(w * polynomial(ODD, w))));
  return step < 0 ? f(x - bend) : f(ANGLE[step]! - f(f(bend - ANGLE_REST[step]!) - x));
}

const exponent = (x: number) => Math.floor(Math.log2(Math.abs(x)));

export function singleAtan2(y: number, x: number): number {
  if (x === 1) return singleAtan(y);
  if (y === 0 || x === 0 || !Number.isFinite(x) || !Number.isFinite(y)) return f(Math.atan2(y, x));
  const steepness = exponent(y) - exponent(x);
  const angle = steepness > 60 ? f(PI / 2) : x < 0 && steepness < -60 ? 0 : singleAtan(Math.abs(f(y / x)));
  if (x > 0) return y > 0 ? angle : -angle;
  const folded = f(angle - PI_REST);
  return y > 0 ? f(PI - folded) : f(folded - PI);
}
