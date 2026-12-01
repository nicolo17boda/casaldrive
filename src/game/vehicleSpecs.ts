/** Sources and inferred calibration are recorded in docs/vehicle-a45s.md. */
export const A45S = {
  mass: 1680, // kg, published kerb weight of the selected market specification
  wheelbase: 2.729,
  wheelRadius: (19 * 0.0254 + 2 * 0.245 * 0.35) / 2, // 245/35 R19, nominal
  maxPower: 310000,
  maxTorque: 500,
  redline: 7200,
  topSpeedKmh: 270,
  // Effective engine-to-wheel reductions, adapted from the related CLA45 8G DCT.
  // They already include axle reduction: do NOT multiply by another final drive.
  ratios: [15.94, 11.18, 7.34, 5.15, 3.74, 2.93, 2.29, 1.81] as readonly number[],
  reverseRatio: 13.39,
  // Engineering estimates, not factory ECU/tire/aero data.
  efficiency: 0.88,
  dragArea: 0.78,
  rollingResistance: 0.012,
  grip: 1.05,
  brakeDeceleration: 10.2,
  reverseLimit: 8,
  idle: 850,
  launchRpm: 3000,
};

// Published anchors: 500 Nm at 5000–5250; 310 kW at 6750; 7200 rpm ceiling.
// Other points are interpolation estimates, not a measured dyno curve.
const torqueCurve = [[850, 120], [1500, 200], [2500, 350], [3300, 430],
  [4000, 470], [5000, 500], [5250, 500], [6000, 480],
  [6750, A45S.maxPower / (6750 * Math.PI / 30)], [7200, 390]];
export function engineTorque(rpm: number) {
  if (rpm < torqueCurve[0][0]) return torqueCurve[0][1];
  if (rpm > A45S.redline) return 0;
  for (let i = 1; i < torqueCurve.length; i++) {
    const [r1, t1] = torqueCurve[i - 1], [r2, t2] = torqueCurve[i];
    if (rpm <= r2) return Math.min(t1 + (t2 - t1) * (rpm - r1) / (r2 - r1),
      A45S.maxPower / (rpm * Math.PI / 30));
  }
  return 0;
}
export const wheelRpm = (speed: number) => Math.abs(speed) * 60 / (Math.PI * 2 * A45S.wheelRadius);
