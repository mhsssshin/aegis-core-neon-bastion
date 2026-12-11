export class DamageText {
  active = false;
  x = 0;
  y = 0;
  vy = -46;
  life = 0.8;
  maxLife = 0.8;
  text = '';
  color = '#FFFFFF';
  size = 18;
  crit = false;

  reset(x: number, y: number, text: string, color: string, size: number, crit: boolean): void {
    this.x = x + (Math.random() * 14 - 7);
    this.y = y - 8;
    this.vy = crit ? -70 : -46;
    this.life = crit ? 0.85 : 0.65;
    this.maxLife = this.life;
    this.text = text;
    this.color = color;
    this.size = size;
    this.crit = crit;
  }
}
