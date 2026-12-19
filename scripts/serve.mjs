import {createServer} from 'node:http';
import {createReadStream} from 'node:fs';
import {stat} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {extname, resolve, sep} from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const mime = {'.html': 'text/html', '.mjs': 'text/javascript', '.css': 'text/css'};
const configuredPort = process.env.LINEBOUND_PORT ?? '4173';
const port = Number(configuredPort);
if (!/^\d+$/.test(configuredPort) || !Number.isInteger(port) || port > 65535) {
  console.error('LINEBOUND_PORT must be an integer from 0 to 65535.');
  process.exit(1);
}
const base = resolve(root);
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/') {
      res.writeHead(302, {Location: '/web/'}).end();
      return;
    }
    const pathname = url.pathname === '/web/' ? '/web/index.html' : decodeURIComponent(url.pathname);
    const path = resolve(root, '.' + pathname);
    if (!['GET', 'HEAD'].includes(req.method) ||
        !['web', 'src'].some(dir => path.startsWith(base + sep + dir + sep)) ||
        !mime[extname(path)] || !(await stat(path)).isFile()) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, {'Content-Type': mime[extname(path)] + '; charset=utf-8', 'Cache-Control': 'no-store'});
    if (req.method === 'HEAD') res.end();
    else createReadStream(path).on('error', () => res.destroy()).pipe(res);
  } catch {
    res.writeHead(404).end();
  }
});
server.on('error', error => {
  if (error.code === 'EADDRINUSE') {
    console.error('Port ' + port + ' is already in use. Choose another LINEBOUND_PORT.');
  } else {
    console.error('Could not start Linebound on port ' + port + ': ' + error.message);
  }
  process.exitCode = 1;
});
server.listen(port, '127.0.0.1', () => console.log('Linebound at http://127.0.0.1:' + server.address().port + '/web/'));
