export class AegisCore {
  active = true;
  x = 640;
  y = 392;
  r = 46;
  hp = 300;
  maxHp = 300;
  hitFlash = 0;
  pulse = 0;
  hitGlow = 0;

  reset(hp: number): void {
    this.hp = hp;
    this.maxHp = hp;
    this.hitFlash = 0;
    this.hitGlow = 0;
    this.pulse = 0;
  }
}
