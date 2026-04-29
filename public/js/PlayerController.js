import { GROUND_Y, PLAYER_RADIUS_C, GRAVITY, JUMP_VELOCITY, MAX_WALK_SPEED, MAX_RUN_SPEED, ACCELERATION, FRICTION } from './MathUtils.js';
import { getSupportTop, resolveHorizontalPosition } from './Physics.js';

export class PlayerController {
  constructor() {
    this.position = [0, GROUND_Y, 5];
    this.velocity = [0, 0, 0];
    this.onGround = true;
    this.crouching = false;
    this.wallCollision = []; // Set by MapBuilder
    this.spawnPosition = [0, GROUND_Y, 5]; // For anti-fall reset
  }

  setCollisionData(walls) {
    this.wallCollision = walls;
  }

  update(dt, input, cameraYaw) {
    // Crouch
    this.crouching = input.isKeyDown('ControlLeft') || input.isKeyDown('ControlRight');

    // Determine max speed
    const sprinting = input.isKeyDown('ShiftLeft') || input.isKeyDown('ShiftRight');
    const maxSpeed = this.crouching ? MAX_WALK_SPEED * 0.5 : (sprinting ? MAX_RUN_SPEED : MAX_WALK_SPEED);

    // Calculate desired movement direction from WASD
    let moveX = 0;
    let moveZ = 0;

    if (input.isKeyDown('KeyW')) moveZ -= 1;
    if (input.isKeyDown('KeyS')) moveZ += 1;
    if (input.isKeyDown('KeyA')) moveX -= 1;
    if (input.isKeyDown('KeyD')) moveX += 1;

    // Normalize horizontal input
    const len = Math.sqrt(moveX * moveX + moveZ * moveZ);
    if (len > 0) {
      moveX /= len;
      moveZ /= len;
    }

    // Rotate movement direction by camera yaw
    const cos = Math.cos(cameraYaw);
    const sin = Math.sin(cameraYaw);
    const desiredX = moveX * cos + moveZ * sin;
    const desiredZ = -moveX * sin + moveZ * cos;

    // Apply acceleration
    this.velocity[0] += desiredX * ACCELERATION * dt;
    this.velocity[2] += desiredZ * ACCELERATION * dt;

    // Apply friction
    if (len === 0) {
      this.velocity[0] *= FRICTION;
      this.velocity[2] *= FRICTION;
    }

    // Clamp horizontal velocity
    const hSpeed = Math.sqrt(this.velocity[0] * this.velocity[0] + this.velocity[2] * this.velocity[2]);
    if (hSpeed > maxSpeed) {
      const scale = maxSpeed / hSpeed;
      this.velocity[0] *= scale;
      this.velocity[2] *= scale;
    }

    // Gravity
    if (!this.onGround) {
      this.velocity[1] -= GRAVITY * dt;
    }

    // Jump
    if (input.isKeyDown('Space') && this.onGround) {
      this.velocity[1] = JUMP_VELOCITY;
      this.onGround = false;
    }

    // Move and resolve collisions (feet-based)
    const nextPos = [
      this.position[0] + this.velocity[0] * dt,
      this.position[1] + this.velocity[1] * dt,
      this.position[2] + this.velocity[2] * dt,
    ];

    const afterX = resolveHorizontalPosition([nextPos[0], this.position[1], this.position[2]], this.wallCollision, PLAYER_RADIUS_C);
    this.position[0] = afterX[0];

    const afterZ = resolveHorizontalPosition([this.position[0], this.position[1], nextPos[2]], this.wallCollision, PLAYER_RADIUS_C);
    this.position[2] = afterZ[2];

    const supportTop = this.velocity[1] <= 0 ? getSupportTop([this.position[0], nextPos[1], this.position[2]], this.wallCollision, PLAYER_RADIUS_C) : null;
    if (this.velocity[1] <= 0 && supportTop !== null) {
      this.position[1] = supportTop;
      this.onGround = true;
      this.velocity[1] = 0;
    } else {
      this.position[1] = nextPos[1];
      this.onGround = false;
    }

    if (this.position[1] < GROUND_Y) {
      this.position[1] = GROUND_Y;
      this.onGround = true;
      this.velocity[1] = 0;
    }

    // Anti-fall protection: if player falls through the world, reset to spawn
    if (this.position[1] < -5) {
      console.warn('Player fell through world, resetting to spawn');
      this.resetPosition(this.spawnPosition);
    }

    return this.position;
  }

  // Server reconciliation: smoothly correct toward server position
  reconcile(serverPos, serverVel) {
    const dx = serverPos[0] - this.position[0];
    const dy = serverPos[1] - this.position[1];
    const dz = serverPos[2] - this.position[2];
    const error = Math.sqrt(dx * dx + dy * dy + dz * dz);

    if (error > 2.0) {
      // Large error: snap to server position
      this.position = [...serverPos];
      if (serverVel) this.velocity = [...serverVel];
    } else if (error > 0.05) {
      // Small error: lerp toward server
      const t = Math.min(0.3, error * 0.5);
      this.position[0] += dx * t;
      this.position[1] += dy * t;
      this.position[2] += dz * t;
      if (serverVel) {
        this.velocity[0] += (serverVel[0] - this.velocity[0]) * t;
        this.velocity[1] += (serverVel[1] - this.velocity[1]) * t;
        this.velocity[2] += (serverVel[2] - this.velocity[2]) * t;
      }
    }
  }

  resetPosition(pos) {
    this.position = [...pos];
    this.spawnPosition = [...pos];
    this.velocity = [0, 0, 0];
    this.onGround = true;
  }
}
