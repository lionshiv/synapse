const os = require('os');
const cp = require('child_process');

/**
 * Detects the active LAN IPv4 address.
 * Prioritizes active physical adapters (Wi-Fi, Ethernet) and verifies against
 * the OS routing table (default gateway) on Windows.
 * Filters out virtual adapters (VirtualBox, VMware, WSL, Docker, Hyper-V, loopback).
 */
function getActiveLanIp() {
  // Strategy 1: Check Windows default route (route print 0.0.0.0)
  // This identifies the exact interface Windows uses for external LAN traffic.
  if (process.platform === 'win32') {
    try {
      const routeOut = cp.execSync('route print 0.0.0.0', {
        encoding: 'utf8',
        stdio: ['pipe', 'pipe', 'ignore'],
        timeout: 2000,
      });
      const match = routeOut.match(/0\.0\.0\.0\s+0\.0\.0\.0\s+[^\s]+\s+([0-9]+\.[0-9]+\.[0-9]+\.[0-9]+)/);
      if (match && match[1]) {
        const ip = match[1];
        if (ip !== '127.0.0.1' && ip !== '0.0.0.0' && !ip.startsWith('169.254.')) {
          return ip;
        }
      }
    } catch (_) {}
  }

  // Strategy 2: Intelligent ranking of os.networkInterfaces()
  const interfaces = os.networkInterfaces();
  const candidates = [];

  for (const [name, addrs] of Object.entries(interfaces)) {
    if (!addrs) continue;
    const lowerName = name.toLowerCase();

    const isVirtual = /virtual|vbox|vmware|wsl|vethernet|docker|teredo|hyper-v|loopback|pseudo/i.test(lowerName);
    const isPreferred = /wi-fi|wifi|wireless|ethernet|eth|en\d|lan|wlan/i.test(lowerName);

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
      else if (/^172\.(1[6-9]|2\d|3[01])\./.test(ip)) score += 10;

      candidates.push({ address: ip, name, score });
    }
  }

  if (candidates.length > 0) {
    candidates.sort((a, b) => b.score - a.score);
    return candidates[0].address;
  }

  return null;
}

/**
 * Returns all active physical LAN IPv4 addresses.
 * Primary IP is first, followed by other active physical interfaces.
 */
function getAllLanIps() {
  const primary = getActiveLanIp();
  const ips = new Set();
  if (primary) ips.add(primary);

  const interfaces = os.networkInterfaces();
  for (const [name, addrs] of Object.entries(interfaces)) {
    if (!addrs) continue;
    const lowerName = name.toLowerCase();
    const isVirtual = /virtual|vbox|vmware|wsl|vethernet|docker|teredo|hyper-v|loopback|pseudo/i.test(lowerName);
    if (isVirtual) continue;

    for (const addr of addrs) {
      const isIpv4 = addr.family === 'IPv4' || addr.family === 4;
      if (!isIpv4 || addr.internal) continue;
      const ip = addr.address;
      if (ip === '127.0.0.1' || ip === '0.0.0.0' || ip.startsWith('169.254.')) continue;
      ips.add(ip);
    }
  }

  return Array.from(ips);
}

if (require.main === module) {
  const ip = getActiveLanIp();
  if (ip) {
    console.log(`Active LAN IPv4 Address: ${ip}`);
    console.log(`Local:   http://localhost:3000`);
    console.log(`Network: http://${ip}:3000`);
  } else {
    console.log('Network: Unable to detect LAN address');
  }
}

module.exports = { getActiveLanIp, getAllLanIps };

