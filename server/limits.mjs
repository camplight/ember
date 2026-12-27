// limits.mjs — how much one address may ask of the public fire. Session keys are free to invent, addresses are not.
import net from 'node:net';

/** One household: an IPv4 address, or the /64 an IPv6 visitor can move around in. */
export function network(ip) {
  const v4 = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip);
  if (v4) return v4[1];
  if (!net.isIPv6(ip)) return ip;
  const [head, tail] = ip.split('%')[0].split('::'),
    a = head ? head.split(':') : [],
    b = tail ? tail.split(':') : [],
    full = tail === undefined ? a : [...a, ...Array(Math.max(0, 8 - a.length - b.length)).fill('0'), ...b];
  return full
    .slice(0, 4)
    .map((h) => parseInt(h, 16).toString(16))
    .join(':');
}
/** Who is asking. A proxy appends the address it saw, so only the last entry can be believed. */
export function addressOf(req, trustProxy) {
  const said = trustProxy
    ? String(req.headers['x-forwarded-for'] || '')
        .split(',')
        .at(-1)
        .trim()
    : '';
  return network(net.isIP(said) ? said : req.socket.remoteAddress || '');
}
/** A token bucket per key: `rate` a second, `burst` at once. */
export function bucket(rate, burst) {
  const held = new Map();
  return {
    take(key, now = Date.now()) {
      const p = held.get(key) || { n: burst, at: now };
      p.n = Math.min(burst, p.n + ((now - p.at) * rate) / 1000);
      p.at = now;
      held.set(key, p);
      if (p.n < 1) return false;
      p.n--;
      return true;
    },
    /** Forget whoever has been quiet long enough to be full again. */
    sweep(now = Date.now()) {
      for (const [key, p] of held) if (p.n + ((now - p.at) * rate) / 1000 >= burst) held.delete(key);
    },
  };
}
