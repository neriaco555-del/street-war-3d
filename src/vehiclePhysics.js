// Bicycle-model vehicle dynamics: per-axle tyre forces with a friction limit,
// weight transfer, slip angles and a handbrake that breaks rear traction.
// Large enough to feel like a sim, small enough to read in one sitting.
const G = 9.81;

export class CarDynamics {
  constructor(stats) {
    const s = stats;
    this.mass = s.mass;
    this.a = s.a;                       // CoG -> front axle
    this.b = s.b;                       // CoG -> rear axle
    this.wheelR = s.wheelR;
    this.iz = this.mass * (this.a + this.b) ** 2 * 0.19;
    this.cf = this.mass * 42;           // front cornering stiffness
    this.cr = this.mass * 52;
    this.mu = 1.18;
    this.maxForce = s.maxForce;
    this.topSpeed = s.topSpeed;
    this.drag = s.drag;
    this.rollRes = this.mass * 0.22;
    this.brakeForce = this.mass * 11;
    this.handbrakeForce = this.mass * 5.5;
    this.maxSteer = 0.6;
    this.gear = 1;
    this.rpm = 900;

    // state
    this.x = 0;
    this.z = 0;
    this.yaw = 0;
    this.vLong = 0;
    this.vLat = 0;
    this.yawRate = 0;
    this.steerAngle = 0;
    this.ax = 0;
    this.ay = 0;
    this.wheelSpin = 0;
  }

  reset(x, z, yaw) {
    this.x = x; this.z = z; this.yaw = yaw;
    this.vLong = 0; this.vLat = 0; this.yawRate = 0;
    this.steerAngle = 0;
  }

  get speed() { return Math.hypot(this.vLong, this.vLat); }
  get speedKmh() { return this.speed * 3.6; }
  get kmhLong() { return Math.abs(this.vLong) * 3.6; }

  _gearForSpeed(v) {
    const gears = [3.6, 2.16, 1.5, 1.15, 0.94, 0.8];
    const finalDrive = 3.42;
    let best = 0;
    for (let i = 0; i < gears.length; i++) {
      const rpm = (Math.abs(v) * gears[i] * finalDrive / this.wheelR) * 9.549;
      if (rpm < 6200) best = i;
      if (rpm > 1500 && rpm < 6200) { best = i; break; }
    }
    this.gear = best + 1;
    return (Math.abs(v) * gears[best] * finalDrive / this.wheelR) * 9.549;
  }

  step(dt, input) {
    const sub = 6;
    const h = dt / sub;
    const throttle = Math.max(-1, Math.min(1, input.throttle || 0));
    const steerIn = Math.max(-1, Math.min(1, input.steer || 0));
    const brake = !!input.brake;
    const handbrake = !!input.handbrake;

    // speed-sensitive steering lock: tiny inputs at highway speed, full lock in a car park
    const speedFactor = Math.min(1, this.speed / 32);
    const targetSteer = steerIn * this.maxSteer * (1 - 0.87 * speedFactor);
    this.steerAngle += (targetSteer - this.steerAngle) * Math.min(1, dt * 9);

    for (let i = 0; i < sub; i++) {
      const v = this.vLong;
      const vx = Math.max(1.4, Math.abs(v));
      const dir = v >= 0 ? 1 : -1;

      // static axle loads with a light transfer term
      const L = this.a + this.b;
      const transfer = Math.max(-0.35, Math.min(0.35, (this.ax * 0.055)));
      const fzF = this.mass * G * (this.b / L) * (1 - transfer);
      const fzR = this.mass * G * (this.a / L) * (1 + transfer);

      const slipF = Math.atan2(this.vLat + this.yawRate * this.a, vx) - this.steerAngle * dir;
      const slipR = Math.atan2(this.vLat - this.yawRate * this.b, vx);

      const gripR = this.mu * (handbrake ? 0.55 : 1);
      let fyF = Math.max(-this.mu * fzF, Math.min(this.mu * fzF, -this.cf * slipF));
      let fyR = Math.max(-gripR * fzR, Math.min(gripR * fzR, -this.cr * slipR));

      // engine / brakes along the body axis
      const vAbs = Math.abs(this.vLong);
      let drive = 0;
      if (throttle > 0 && this.vLong > -0.5) {
        const fade = Math.max(0, 1 - Math.pow(Math.min(1, vAbs / this.topSpeed), 1.6) * 0.92);
        drive = throttle * this.maxForce * fade;
        // traction limit on the driven axle
        drive = Math.min(drive, this.mu * fzR);
      } else if (throttle < 0) {
        drive = throttle * this.brakeForce * 0.55;
      } else {
        // engine braking when you lift off
        drive = -Math.sign(this.vLong) * this.maxForce * 0.055 * Math.min(1, Math.abs(this.vLong) / 3);
      }

      let brakeF = 0;
      if (brake) brakeF = this.brakeForce;
      if (handbrake) brakeF += this.handbrakeForce;
      brakeF = Math.min(brakeF, Math.abs(this.vLong) * this.mass / h * 0.5);

      const dragF = this.drag * this.vLong * Math.abs(this.vLong);
      const rollF = this.rollRes * Math.sign(this.vLong) * Math.min(1, Math.abs(this.vLong));
      const dragTotal = dragF + rollF;

      const fx = drive - dragTotal - (brakeF * Math.sign(this.vLong)) - fyF * Math.sin(this.steerAngle * dir);
      const fy = fyF * Math.cos(this.steerAngle * dir) + fyR;
      const mz = this.a * fyF * Math.cos(this.steerAngle * dir) - this.b * fyR;

      this.ax = fx / this.mass;
      this.ay = fy / this.mass;

      this.vLong += (this.ax + this.yawRate * this.vLat) * h;
      this.vLat += (this.ay - this.yawRate * this.vLong) * h;
      this.yawRate += (mz / this.iz) * h;

      // stability assist: the body may slip, but never into a spin
      const spd = Math.max(4, Math.abs(this.vLong));
      const driftAllow = handbrake ? 2.4 : 1;
      const maxYaw = Math.min(2.6, (1.45 * G / spd) * driftAllow);
      this.yawRate = Math.max(-maxYaw, Math.min(maxYaw, this.yawRate));
      const maxLat = (handbrake ? 0.55 : 0.3) * Math.abs(this.vLong) * driftAllow + 1.2;
      this.vLat = Math.max(-maxLat, Math.min(maxLat, this.vLat));
      if (Math.abs(this.vLong) < 0.05 && Math.abs(throttle) < 0.05) {
        this.vLong = 0; this.vLat = 0; this.yawRate *= 0.5;
      }
      this.yaw += this.yawRate * h;
      // body -> world: forward = (sin, cos), left = (cos, -sin)
      this.x += (this.vLong * Math.sin(this.yaw) + this.vLat * Math.cos(this.yaw)) * h;
      this.z += (this.vLong * Math.cos(this.yaw) - this.vLat * Math.sin(this.yaw)) * h;
    }

    this.rpm = this._gearForSpeed(this.vLong);
    this.wheelSpin += this.vLong * dt * 2.2;
    return this;
  }
}
