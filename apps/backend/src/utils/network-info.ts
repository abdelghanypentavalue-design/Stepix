import os from 'os';

export interface LanNetworkInfo {
  addresses: string[];
  primary?: string;
}

/** IPv4 addresses on local LAN (for IoT MQTT_HOST configuration). */
export function getLanAddresses(): LanNetworkInfo {
  const addresses: string[] = [];

  for (const ifaces of Object.values(os.networkInterfaces())) {
    if (!ifaces) continue;
    for (const iface of ifaces) {
      if (iface.family !== 'IPv4' || iface.internal) continue;
      addresses.push(iface.address);
    }
  }

  const unique = [...new Set(addresses)];
  const primary =
    unique.find((a) => a.startsWith('192.168.')) ??
    unique.find((a) => a.startsWith('10.')) ??
    unique[0];

  return { addresses: unique, primary };
}
