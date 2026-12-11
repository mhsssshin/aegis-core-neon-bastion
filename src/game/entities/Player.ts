export class Player {
  active = true;
  x = 640;
  y = 470;
  r = 16;
  hp = 100;
  maxHp = 100;
  speed = 240;
  dashCdMax = 2.5;
  dashCd = 0;
  dashTime = 0;
  dashDirX = 0;
  dashDirY = 0;
  invuln = 0;
  angle = -Math.PI / 2;
  hitFlash = 0;
  moving = false;
  trailTimer = 0;
  /** 0..1 animation phase for the engine glow. */
  thrust = 0;

  reset(hp: number, speed: number, dashCdMax: number): void {
    this.x = 640;
    this.y = 470;
    this.hp = hp;
    this.maxHp = hp;
    this.speed = speed;
    this.dashCdMax = dashCdMax;
    this.dashCd = 0;
    this.dashTime = 0;
    this.invuln = 0;
    this.hitFlash = 0;
    this.angle = -Math.PI / 2;
  }
}
