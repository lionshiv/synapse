const http = require('http');

function test(url, headers, name) {
  return new Promise((resolve) => {
    const req = http.request(url, { headers }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        console.log(`[${name}] Status: ${res.statusCode}, Content-Type: ${res.headers['content-type'] || 'none'}, Length: ${data.length}`);
        resolve({ status: res.statusCode, body: data, headers: res.headers });
      });
    });
    req.on('error', (err) => {
      console.error(`[${name}] Error: ${err.message}`);
      resolve({ error: err.message });
    });
    req.end();
  });
}

const { getActiveLanIp } = require('./detect-lan');

async function run() {
  const lanIp = getActiveLanIp();
  if (!lanIp) {
    console.error('No LAN IP detected, skipping LAN dev origin test.');
    return;
  }
  console.log(`=== Testing LAN Access from IP: ${lanIp} ===\n`);

  // 1. Regular page request
  const pageRes = await test(`http://${lanIp}:3000/login`, {
    'Host': `${lanIp}:3000`,
    'User-Agent': 'Mozilla/5.0'
  }, '1. /login page request');

  // 2. Turbopack HMR request
  const hmrRes = await test(`http://${lanIp}:3000/_next/hmr`, {
    'Host': `${lanIp}:3000`,
    'Origin': `http://${lanIp}:3000`,
    'Connection': 'Upgrade',
    'Upgrade': 'websocket'
  }, '2. /_next/hmr with Origin header');

  // 3. Dev resource font request (no-cors, cross-site, referer from LAN)
  const fontRes = await test(`http://${lanIp}:3000/__nextjs_font/geist-latin.woff2`, {
    'Host': `${lanIp}:3000`,
    'Referer': `http://${lanIp}:3000/login`,
    'sec-fetch-mode': 'no-cors',
    'sec-fetch-site': 'cross-site'
  }, '3. /__nextjs_font/* with LAN Referer');

  console.log('\n=== Summary ===');
  console.log(`Page: ${pageRes.status === 200 ? 'PASS (200)' : 'FAIL (' + pageRes.status + ')'}`);
  // HMR will either upgrade or return 400/404 if not a real ws handshake, but must NOT return 403 Forbidden!
  console.log(`HMR: ${hmrRes.status !== 403 ? 'PASS (Not 403 Forbidden - got ' + hmrRes.status + ')' : 'FAIL (Blocked with 403 Forbidden)'}`);
  // Dev font should NOT be 403 Forbidden
  console.log(`Font: ${fontRes.status !== 403 ? 'PASS (Not 403 Forbidden - got ' + fontRes.status + ')' : 'FAIL (Blocked with 403 Forbidden)'}`);
}

run();
