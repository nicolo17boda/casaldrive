import type { Controls } from './physics';
import { A45S, engineTorque, wheelRpm } from './vehicleSpecs';

const RATIOS = A45S.ratios;
export const REDLINE = A45S.redline;
const IDLE = A45S.idle;

/** Shared powertrain: advanced only by fixed physics ticks, read by HUD and audio. */
export class EngineModel {
  rpm = IDLE;
  gear = 0;
  load = 0;
  shiftRemaining = 0;
  revMatch = 0;
  private downshifting = false;
  private revMatchRpm = IDLE;
  boost = 0;
  blowoff = 0;
  shiftPulse = 0;
  private wasAccelerating = false;
  private cooldown = 0;
  private reverse = false;
  driveForce = 0;
  engineBrakeForce = 0;

  update(speed: number, controls: Controls, delta: number) {
    if (!Number.isFinite(delta) || delta <= 0) return this;
    const dt = Math.max(0, Math.min(delta, 0.1));
    const reverse = speed < -0.3 || (speed <= 0.3 && controls.brake && !controls.throttle);
    const accelerating = reverse
      ? controls.brake && !controls.throttle
      : controls.throttle && !controls.brake;
    this.blowoff *= Math.exp(-dt * 9);
    this.shiftPulse *= Math.exp(-dt * 22);
    if (this.wasAccelerating && !accelerating && this.rpm > 2500) this.blowoff = this.boost;
    this.wasAccelerating = accelerating;
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.shiftRemaining = Math.max(0, this.shiftRemaining - dt);
    if (Math.abs(speed) < 0.5 || reverse !== this.reverse) {
      this.gear = 0;
      this.shiftRemaining = 0;
      this.downshifting = false;
      this.cooldown = 0;
    }
    this.reverse = reverse;
    const coupled = wheelRpm(speed) * RATIOS[this.gear];
    if (!reverse && Math.abs(speed) >= 0.5 && this.shiftRemaining === 0
      && (this.cooldown === 0 || coupled < 1400 || coupled >= REDLINE)) {
      const previous = this.gear;
      if ((coupled >= REDLINE || !controls.brake && coupled > (accelerating ? 6900 : 3200)) && this.gear < RATIOS.length - 1) this.gear++;
      else if (this.gear > 0 && coupled < (controls.brake ? 4200 : accelerating ? 4300 : 1800)
        && wheelRpm(speed) * RATIOS[this.gear - 1] < (accelerating ? 6200 : REDLINE - 300)) this.gear--;
      if (this.gear !== previous) {
        this.downshifting = this.gear < previous;
        this.shiftRemaining = this.downshifting ? 0.24 : 0.12;
        // A braking downshift has no pedal load: give it its own audible pulse.
        this.shiftPulse = this.downshifting ? 0.8 : this.load;
        this.revMatchRpm = Math.min(REDLINE - 200, wheelRpm(speed) * RATIOS[this.gear] + 180);
        this.cooldown = this.downshifting ? 0.26 : 0.45;
      }
    }
    const shifting = this.shiftRemaining > 0;
    // Throttle blip during the disengaged part of a downshift; RPM targets the
    // next ratio at the current road speed, rather than an arbitrary rev spike.
    const blipElapsed = 0.24 - this.shiftRemaining;
    this.revMatch = shifting && this.downshifting
      ? (blipElapsed < 0.025 ? 0.2 + 0.8 * blipElapsed / 0.025
        : Math.max(0, 1 - (blipElapsed - 0.025) / 0.215)) : 0;
    const targetLoad = this.revMatch * 0.7 + (accelerating && !shifting ? 1 : 0);
    this.load += (targetLoad - this.load) * (1 - Math.exp(-dt * 12));
    // Clutch slip lets the engine rise off idle during launch, including reverse.
    const launch = accelerating && (reverse || this.gear === 0)
      ? (reverse ? 1500 : A45S.launchRpm) : IDLE;
    const target = Math.min(REDLINE, Math.max(launch,
      wheelRpm(speed) * (reverse ? A45S.reverseRatio : RATIOS[this.gear]),
      // Hold the blip target through initial clutch disengagement even while
      // heavy braking rapidly reduces wheel RPM; then recouple to road speed.
      this.revMatch > 0 ? IDLE + (this.revMatchRpm - IDLE) * Math.min(1, this.revMatch * 2) : IDLE));
    this.rpm += (target - this.rpm) * (1 - Math.exp(-dt * (shifting ? (this.downshifting ? 24 : 15) : 8)));
    const targetBoost = accelerating && !shifting
      ? Math.max(0, Math.min(1, (this.rpm - 1600) / 2300)) : 0;
    this.boost += (targetBoost - this.boost) * (1 - Math.exp(-dt * (targetBoost > this.boost ? 3 : 11)));
    const ratio = reverse ? A45S.reverseRatio : RATIOS[this.gear];
    const limiter = wheelRpm(speed) * ratio >= REDLINE ? 0 : 1;
    // Smooth clutch re-engagement instead of a 25% -> 100% torque step.
    const shiftDuration = this.downshifting ? 0.24 : 0.12;
    const recovery = Math.max(0, Math.min(1, (1 - this.shiftRemaining / shiftDuration - 0.25) / 0.75));
    const clutch = shifting ? 0.25 + 0.75 * recovery * recovery * (3 - 2 * recovery) : 1;
    this.driveForce = accelerating ? engineTorque(this.rpm) * ratio * A45S.efficiency /
      A45S.wheelRadius * (0.8 + this.boost * 0.2) * clutch * limiter : 0;
    // Estimated pumping/friction torque; clutch opens near standstill.
    this.engineBrakeForce = !accelerating && !shifting && Math.abs(speed) > 1
      ? (18 + this.rpm * 0.004) * ratio * A45S.efficiency / A45S.wheelRadius : 0;
    return this;
  }
}
