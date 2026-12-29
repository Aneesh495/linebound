const FIRST = '#f5bf68';
const SECOND = '#79d6d3';

function context(canvas) {
  const bounds = canvas.getBoundingClientRect();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const width = Math.max(1, Math.round(bounds.width * dpr));
  const height = Math.max(1, Math.round(bounds.height * dpr));
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  const ctx = canvas.getContext('2d', {alpha: false});
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return {ctx, width: bounds.width, height: bounds.height};
}

export class GridView {
  constructor(canvas, map, label, place) {
    this.canvas = canvas;
    this.map = map;
    this.label = label;
    this.place = place;
    this.pointers = new Map();
    new ResizeObserver(() => this.redraw()).observe(canvas);
    new ResizeObserver(() => this.redraw()).observe(map);
    this.bind();
  }

  setBoard(board) {
    // A gesture belongs to the board it began on. A replacement cannot
    // inherit an old release or an overview transform.
    this.pointers.clear();
    this.mapBounds = null;
    this.board = board;
    this.focus = [Math.floor(board.rules.rows / 2), Math.floor(board.rules.cols / 2)];
    this.cell = Math.min(108, Math.max(18, Math.min(
      (this.canvas.clientWidth - 48) / board.rules.cols,
      (this.canvas.clientHeight - 48) / board.rules.rows,
    )));
    this.witness = null;
    this.center();
  }

  center() {
    if (!this.board) return;
    this.origin = [
      this.canvas.clientWidth / 2 - this.board.rules.cols * this.cell / 2,
      this.canvas.clientHeight / 2 - this.board.rules.rows * this.cell / 2,
    ];
    this.redraw();
  }

  zoom(factor, x = this.canvas.clientWidth / 2, y = this.canvas.clientHeight / 2) {
    if (!this.board) return;
    const before = this.cell;
    this.cell = Math.max(10, Math.min(128, before * factor));
    this.origin = [x - (x - this.origin[0]) * this.cell / before, y - (y - this.origin[1]) * this.cell / before];
    this.redraw();
  }

  reveal(row, col) {
    const x = this.origin[0] + (col + .5) * this.cell;
    const y = this.origin[1] + (row + .5) * this.cell;
    if (x < 10 || x > this.canvas.clientWidth - 10) this.origin[0] += this.canvas.clientWidth / 2 - x;
    if (y < 10 || y > this.canvas.clientHeight - 10) this.origin[1] += this.canvas.clientHeight / 2 - y;
  }

  redraw() {
    if (!this.board || this.frame) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      this.draw();
    });
  }

  draw() {
    const {board, cell, focus} = this;
    const {rows, cols} = board.rules;
    const {ctx, width, height} = context(this.canvas);
    const [left, top] = this.origin;
    const right = left + cols * cell;
    const bottom = top + rows * cell;
    ctx.fillStyle = '#101820';
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#17232e';
    ctx.fillRect(left, top, cols * cell, rows * cell);
    const minRow = Math.max(0, Math.floor(-top / cell));
    const minCol = Math.max(0, Math.floor(-left / cell));
    const maxRow = Math.min(rows, Math.ceil((height - top) / cell));
    const maxCol = Math.min(cols, Math.ceil((width - left) / cell));
    ctx.beginPath();
    for (let row = minRow; row <= maxRow; row++) {
      const y = Math.round(top + row * cell) + .5;
      ctx.moveTo(Math.max(left, 0), y);
      ctx.lineTo(Math.min(right, width), y);
    }
    for (let col = minCol; col <= maxCol; col++) {
      const x = Math.round(left + col * cell) + .5;
      ctx.moveTo(x, Math.max(top, 0));
      ctx.lineTo(x, Math.min(bottom, height));
    }
    ctx.strokeStyle = cell < 16 ? '#202e39' : '#334451';
    ctx.stroke();
    const focusId = board.id(...focus);
    const latest = board.history.at(-1)?.id;
    for (let row = minRow; row < maxRow; row++) {
      for (let col = minCol; col < maxCol; col++) {
        const id = row * cols + col;
        const value = board.get(id);
        const x = left + (col + .5) * cell;
        const y = top + (row + .5) * cell;
        if (value === 3) {
          ctx.fillStyle = '#3b4a59';
          ctx.fillRect(x - cell * .3, y - cell * .3, cell * .6, cell * .6);
        }
        if (value === 1 || value === 2) {
          ctx.beginPath();
          ctx.arc(x, y, cell * .31, 0, Math.PI * 2);
          ctx.fillStyle = value === 1 ? FIRST : SECOND;
          ctx.fill();
          if (id === latest) {
            ctx.beginPath();
            ctx.arc(x, y, Math.max(1, cell * .07), 0, Math.PI * 2);
            ctx.fillStyle = '#17232e';
            ctx.fill();
          }
        }
        if (id === focusId || id === this.witness) {
          ctx.strokeStyle = id === this.witness ? '#fff0cb' : '#91a9bd';
          ctx.strokeRect(x - cell / 2 + 2, y - cell / 2 + 2, cell - 4, cell - 4);
        }
      }
    }
    for (const line of board.lines) {
      const [r1, c1] = board.xy(line.start);
      const [r2, c2] = board.xy(line.end);
      ctx.beginPath();
      ctx.moveTo(left + (c1 + .5) * cell, top + (r1 + .5) * cell);
      ctx.lineTo(left + (c2 + .5) * cell, top + (r2 + .5) * cell);
      ctx.strokeStyle = '#fff1ca';
      ctx.lineWidth = Math.max(2, cell * .1);
      ctx.stroke();
      ctx.lineWidth = 1;
    }
    const values = ['empty', 'X', 'O', 'blocked'];
    this.label.textContent = (focus[0] + 1) + ', ' + (focus[1] + 1) + ' · ' + values[board.get(focusId)];
    this.drawMap(width, height);
  }

  drawMap(viewWidth, viewHeight) {
    const {ctx, width, height} = context(this.map);
    const {board, cell} = this;
    const {cols, rows} = board.rules;
    const scale = Math.min((width - 8) / cols, (height - 8) / rows);
    if (scale <= 0) return;
    const x = (width - cols * scale) / 2;
    const y = (height - rows * scale) / 2;
    this.mapBounds = {x, y, scale};
    ctx.fillStyle = '#0f171e';
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#243543';
    ctx.fillRect(x, y, cols * scale, rows * scale);
    const size = Math.max(1, scale);
    for (const [id, value] of board.stones) {
      ctx.fillStyle = value === 1 ? FIRST : SECOND;
      ctx.fillRect(x + (id % cols) * scale, y + Math.floor(id / cols) * scale, size, size);
    }
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, cols * scale, rows * scale);
    ctx.clip();
    ctx.strokeStyle = '#eef0e6';
    ctx.strokeRect(x - this.origin[0] / cell * scale, y - this.origin[1] / cell * scale,
      viewWidth / cell * scale, viewHeight / cell * scale);
    ctx.restore();
  }

  bind() {
    const element = this.canvas;
    element.addEventListener('keydown', event => {
      if (!this.board) return;
      const shifts = {ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1]};
      if (event.key in shifts) {
        event.preventDefault();
        const [dy, dx] = shifts[event.key];
        const {rows, cols} = this.board.rules;
        this.focus = [Math.max(0, Math.min(rows - 1, this.focus[0] + dy)), Math.max(0, Math.min(cols - 1, this.focus[1] + dx))];
        this.reveal(...this.focus);
        this.redraw();
      } else if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        this.place(this.board.id(...this.focus));
      } else if (event.key === '+' || event.key === '-') {
        this.zoom(event.key === '+' ? 1.25 : .8);
      }
    });
    element.addEventListener('wheel', event => {
      if (!this.board) return;
      event.preventDefault();
      this.zoom(event.deltaY < 0 ? 1.12 : 1 / 1.12, event.offsetX, event.offsetY);
    }, {passive: false});
    element.addEventListener('pointerdown', event => {
      if (!this.board || event.button !== 0) return;
      element.setPointerCapture(event.pointerId);
      this.pointers.set(event.pointerId, {x: event.offsetX, y: event.offsetY, moved: false});
      if (this.pointers.size > 1) for (const point of this.pointers.values()) point.moved = true;
    });
    element.addEventListener('pointermove', event => {
      const point = this.pointers.get(event.pointerId);
      if (!point) return;
      const x = event.offsetX;
      const y = event.offsetY;
      const peer = [...this.pointers.values()].find(item => item !== point);
      if (peer) {
        const past = Math.hypot(point.x - peer.x, point.y - peer.y);
        const current = Math.hypot(x - peer.x, y - peer.y);
        if (past > 0 && current > 0) this.zoom(current / past, (x + peer.x) / 2, (y + peer.y) / 2);
      } else if (point.moved || Math.hypot(x - point.x, y - point.y) > 4) {
        this.origin[0] += x - point.x;
        this.origin[1] += y - point.y;
        point.moved = true;
        this.redraw();
      } else return;
      point.x = x;
      point.y = y;
    });
    element.addEventListener('pointerup', event => {
      const point = this.pointers.get(event.pointerId);
      this.pointers.delete(event.pointerId);
      // The last pointermove may be coalesced or absent. Check the actual
      // release displacement before treating this gesture as a tap.
      if (!this.board || !point || point.moved || Math.hypot(event.offsetX - point.x, event.offsetY - point.y) > 4) return;
      const col = Math.floor((event.offsetX - this.origin[0]) / this.cell);
      const row = Math.floor((event.offsetY - this.origin[1]) / this.cell);
      const id = this.board.id(row, col);
      if (id < 0) return;
      this.focus = [row, col];
      this.redraw();
      this.place(id);
    });
    for (const name of ['pointercancel', 'lostpointercapture']) {
      element.addEventListener(name, event => this.pointers.delete(event.pointerId));
    }
    this.map.addEventListener('click', event => {
      if (!this.mapBounds) return;
      const {x, y, scale} = this.mapBounds;
      const {rows, cols} = this.board.rules;
      // The overview uses letterboxing for non-square boards. Padding
      // is not a coordinate in the board and must not pan the view off it.
      if (event.offsetX < x || event.offsetX >= x + cols * scale ||
          event.offsetY < y || event.offsetY >= y + rows * scale) return;
      this.origin = [element.clientWidth / 2 - (event.offsetX - x) / scale * this.cell,
        element.clientHeight / 2 - (event.offsetY - y) / scale * this.cell];
      this.redraw();
    });
    this.map.addEventListener('keydown', event => {
      if (event.key === 'Enter') this.center();
    });
  }
}
