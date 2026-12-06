import dns from 'node:dns';

const configuredServers = dns.getServers();
const loopbackServers = new Set(['127.0.0.1', '::1']);

if (configuredServers.length === 1 && loopbackServers.has(configuredServers[0])) {
  dns.setServers(['1.1.1.1', '8.8.8.8']);
}
