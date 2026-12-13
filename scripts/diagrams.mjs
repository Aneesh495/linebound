import {readdirSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';

const directory = 'docs/diagrams';
for (const file of readdirSync(directory).filter(name => name.endsWith('.dot')).sort()) {
  const source = join(directory, file);
  execFileSync(process.env.LINEBOUND_DOT ?? 'dot', ['-Tsvg', source, '-o', source.replace(/\.dot$/, '.svg')]);
}
