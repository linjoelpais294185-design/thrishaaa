export class GestureController {
  constructor() {
    this.last = -Infinity;
    this.x = this.y = 0;
  }

  tap(x, y, time) {
    const doubleTap = time - this.last < 0.36 && Math.hypot(x - this.x, y - this.y) < 34;
    this.last = doubleTap ? -Infinity : time;
    this.x = x;
    this.y = y;
    return doubleTap;
  }
}