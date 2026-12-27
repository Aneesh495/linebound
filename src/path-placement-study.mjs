// Standalone finite path placement game (Node Kayles).
// This is not the alignment engine: a move removes one available cell and
// its immediately adjacent available cells. Rows are disjoint games.
export const MAX_ROW = 256;
export const MAX_CELLS = 4096;

export function validateRows(rows) {
  if (!Array.isArray(rows) || rows.length > MAX_CELLS ||
      Array.from(rows).some(row => typeof row !== 'string' || row.length > MAX_ROW || /[^.#]/.test(row)) ||
      rows.reduce((n,row) => n + row.length, 0) > MAX_CELLS) {
    throw new RangeError('Expected bounded rows of available dots and blocked hashes');
  }
}

function mex(values) {
  let g = 0;
  while (values.has(g)) g++;
  return g;
}

/** Native exact recurrence. A move at i splits a run into two disjoint runs. */
export function pathGrundy(maxLength) {
  if (!Number.isInteger(maxLength) || maxLength < 0 || maxLength > MAX_ROW) {
    throw new RangeError('Invalid path length');
  }
  const table = [0];
  for (let n=1; n<=maxLength; n++) {
    const options = new Set();
    for (let i=0; i<n; i++) {
      options.add(table[Math.max(0,i-1)] ^ table[Math.max(0,n-i-2)]);
    }
    table.push(mex(options));
  }
  return table;
}

export function availableRuns(rows) {
  validateRows(rows);
  const runs = [];
  for (let r=0; r<rows.length; r++) {
    const row=rows[r];
    for (let i=0; i<row.length;) {
      if (row[i] === '#') { i++; continue; }
      const start=i;
      while (i<row.length && row[i] === '.') i++;
      runs.push({row:r,start,length:i-start});
    }
  }
  return runs;
}

export function movePosition(rows,row,column) {
  validateRows(rows);
  if (!Number.isInteger(row) || !Number.isInteger(column) ||
      row < 0 || row >= rows.length || column < 0 || rows[row][column] !== '.') {
    throw new RangeError('Expected available placement cell');
  }
  const out=rows.slice(), cells=Array.from(out[row]);
  for (let i=Math.max(0,column-1);i<=Math.min(cells.length-1,column+1);i++) cells[i]='#';
  out[row]=cells.join('');
  return out;
}

/** An exact normal-play result and every winning move in canonical row order. */
export function analyzePathPosition(rows) {
  const runs=availableRuns(rows);
  const table=pathGrundy(Math.max(0,...runs.map(run=>run.length)));
  const components=runs.map(run=>({...run,grundy:table[run.length]}));
  const nim=components.reduce((value,run)=>value^run.grundy,0);
  const moves=[];
  for (const run of components) {
    for (let i=0;i<run.length;i++) {
      const left=Math.max(0,i-1), right=Math.max(0,run.length-i-2);
      const child=nim ^ run.grundy ^ table[left] ^ table[right];
      if (child===0) moves.push({row:run.row,column:run.start+i,left,right,childGrundy:child});
    }
  }
  return {nim,outcome:nim===0?'lose':'win',components,winningMoves:moves,
    legalMoves:components.reduce((n,run)=>n+run.length,0)};
}
