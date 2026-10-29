/**
 * SYNAPSE — NEXT.JS DEV SERVER LAN NETWORK HOST PATCH
 *
 * Automatically patches Next.js internal network host resolution so that when running:
 *   npm run dev -- -H 0.0.0.0
 * Next.js displays the actual usable LAN IPv4 address (e.g. http://192.168.103.105:3000)
 * instead of the bind address (http://0.0.0.0:3000).
 *
 * This script is safe, idempotent, uses only Node.js built-ins, and does not hardcode any IP.
 */

const fs = require('fs');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const nextDir = path.join(rootDir, 'node_modules', 'next');

if (!fs.existsSync(nextDir)) {
  console.log('[synapse-lan-patch] node_modules/next not found, skipping patch.');
  process.exit(0);
}

// 1. Patch start-server.js (CJS & ESM)
function patchStartServer(filePath, isEsm = false) {
  if (!fs.existsSync(filePath)) return;
  let content = fs.readFileSync(filePath, 'utf8');

  // Check if already patched
  if (content.includes('synapse_lan_patch')) {
    return;
  }

  const originalTarget = isEsm
    ? `const networkHostname = hostname ?? getNetworkHost(isIPv6(actualHostname) ? 'IPv6' : 'IPv4');
            const protocol = selfSignedCertificate ? 'https' : 'http';
            const networkUrl = networkHostname ? \`\${protocol}://\${formatHostname(networkHostname)}:\${port}\` : null;`
    : `const networkHostname = hostname ?? (0, _getnetworkhost.getNetworkHost)((0, _isipv6.isIPv6)(actualHostname) ? 'IPv6' : 'IPv4');
            const protocol = selfSignedCertificate ? 'https' : 'http';
            const networkUrl = networkHostname ? \`\${protocol}://\${(0, _formathostname.formatHostname)(networkHostname)}:\${port}\` : null;`;

  const patchedReplacement = isEsm
    ? `/* synapse_lan_patch */
            const isWildcardHost = !hostname || hostname === '0.0.0.0' || hostname === '::' || hostname === '[::]';
            const detectedHost = getNetworkHost(isIPv6(actualHostname) ? 'IPv6' : 'IPv4');
            const networkHostname = isWildcardHost ? detectedHost : hostname;
            const protocol = selfSignedCertificate ? 'https' : 'http';
            const networkUrl = networkHostname ? \`\${protocol}://\${formatHostname(networkHostname)}:\${port}\` : (isWildcardHost ? 'Unable to detect LAN address' : null);`
    : `/* synapse_lan_patch */
            const isWildcardHost = !hostname || hostname === '0.0.0.0' || hostname === '::' || hostname === '[::]';
            const detectedHost = (0, _getnetworkhost.getNetworkHost)((0, _isipv6.isIPv6)(actualHostname) ? 'IPv6' : 'IPv4');
            const networkHostname = isWildcardHost ? detectedHost : hostname;
            const protocol = selfSignedCertificate ? 'https' : 'http';
            const networkUrl = networkHostname ? \`\${protocol}://\${(0, _formathostname.formatHostname)(networkHostname)}:\${port}\` : (isWildcardHost ? 'Unable to detect LAN address' : null);`;

  if (content.includes(originalTarget)) {
    content = content.replace(originalTarget, patchedReplacement);
    fs.writeFileSync(filePath, content, 'utf8');
    console.log(`[synapse-lan-patch] Patched: ${path.relative(rootDir, filePath)}`);
  }
}

// 2. Patch get-network-host.js (CJS & ESM)
function patchGetNetworkHost(filePath, isEsm = false) {
  if (!fs.existsSync(filePath)) return;
  let content = fs.readFileSync(filePath, 'utf8');

  if (content.includes('synapse_lan_patch_hosts')) {
    return;
  }

  const marker = isEsm ? 'export function getNetworkHost(family) {' : 'function getNetworkHost(family) {';

  const injection = `
/* synapse_lan_patch_hosts */
function getActiveSynapseLanHost() {
    try {
        if (process.platform === 'win32') {
            const cp = require('child_process');
            const routeOut = cp.execSync('route print 0.0.0.0', {
                encoding: 'utf8',
                stdio: ['pipe', 'pipe', 'ignore'],
                timeout: 1500
            });
            const match = routeOut.match(/0\\.0\\.0\\.0\\s+0\\.0\\.0\\.0\\s+[^\\s]+\\s+([0-9]+\\.[0-9]+\\.[0-9]+\\.[0-9]+)/);
            if (match && match[1] && match[1] !== '127.0.0.1' && match[1] !== '0.0.0.0' && !match[1].startsWith('169.254.')) {
                return match[1];
            }
        }
    } catch (_) {}

    const osModule = ${isEsm ? 'os' : '(_os.default || _os)'};
    const interfaces = osModule.networkInterfaces();
    const candidates = [];
    for (const [name, addrs] of Object.entries(interfaces)) {
        if (!addrs) continue;
        const lowerName = name.toLowerCase();
        const isVirtual = /virtual|vbox|vmware|wsl|vethernet|docker|teredo|hyper-v|loopback|pseudo/i.test(lowerName);
        const isPreferred = /wi-fi|wifi|wireless|ethernet|eth|en\\d|lan|wlan/i.test(lowerName);

        for (const addr of addrs) {
            const isIpv4 = addr.family === 'IPv4' || addr.family === 4;
            if (!isIpv4 || addr.internal) continue;
            const ip = addr.address;
            if (ip === '127.0.0.1' || ip === '0.0.0.0' || ip.startsWith('169.254.')) continue;

            let score = 0;
            if (isPreferred) score += 50;
            if (isVirtual) score -= 100;
            if (ip.startsWith('192.168.')) score += 30;
            else if (ip.startsWith('10.')) score += 20;
            else if (/^172\\.(1[6-9]|2\\d|3[01])\\./.test(ip)) score += 10;

            candidates.push({ address: ip, score });
        }
    }
    if (candidates.length > 0) {
        candidates.sort((a, b) => b.score - a.score);
        return candidates[0].address;
    }
    return null;
}
`;

  const oldFunction = isEsm
    ? `export function getNetworkHost(family) {
    const hosts = getNetworkHosts(family);
    return hosts[0] ?? null;
}`
    : `function getNetworkHost(family) {
    const hosts = getNetworkHosts(family);
    return hosts[0] ?? null;
}`;

  const newFunction = isEsm
    ? `export function getNetworkHost(family) {
    if (family === 'IPv4') {
        const lan = getActiveSynapseLanHost();
        if (lan) return lan;
    }
    const hosts = getNetworkHosts(family);
    return hosts[0] ?? null;
}`
    : `function getNetworkHost(family) {
    if (family === 'IPv4') {
        const lan = getActiveSynapseLanHost();
        if (lan) return lan;
    }
    const hosts = getNetworkHosts(family);
    return hosts[0] ?? null;
}`;

  if (content.includes(oldFunction)) {
    content = content.replace(oldFunction, injection + newFunction);
    fs.writeFileSync(filePath, content, 'utf8');
    console.log(`[synapse-lan-patch] Patched: ${path.relative(rootDir, filePath)}`);
  }
}

// Run patches
patchStartServer(path.join(nextDir, 'dist', 'server', 'lib', 'start-server.js'), false);
patchStartServer(path.join(nextDir, 'dist', 'esm', 'server', 'lib', 'start-server.js'), true);
patchGetNetworkHost(path.join(nextDir, 'dist', 'lib', 'get-network-host.js'), false);
patchGetNetworkHost(path.join(nextDir, 'dist', 'esm', 'lib', 'get-network-host.js'), true);
