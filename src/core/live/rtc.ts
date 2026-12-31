// Tells each side its own address on the internet, so that the two can reach each other. It carries no picture.
const SERVERS: RTCConfiguration = { iceServers: [{ urls: 'stun:stun.cloudflare.com:3478' }] };
const GATHER_MS = 3000;
const ALL = 4_000_000;      // bits per second for all viewers together: what most homes can send
const BEST = 1_500_000;
const LEAST = 250_000;

export const newConnection = (): RTCPeerConnection => new RTCPeerConnection(SERVERS);

// What one viewer gets: each has a stream of their own, so more viewers mean less for each
export const videoBits = (viewers: number): number => Math.round(Math.min(BEST, Math.max(LEAST, ALL / Math.max(1, viewers))));

// The call with all the ways to reach this side, or with those found in time
export function readyCall(pc: RTCPeerConnection): Promise<string> {
  const call = () => pc.localDescription?.sdp ?? '';
  if (pc.iceGatheringState === 'complete') return Promise.resolve(call());
  return new Promise(resolve => {
    const done = () => {
      if (pc.iceGatheringState !== 'complete') return;
      finish();
    };
    const finish = () => {
      clearTimeout(timer);
      pc.removeEventListener('icegatheringstatechange', done);
      resolve(call());
    };
    const timer = setTimeout(finish, GATHER_MS);
    pc.addEventListener('icegatheringstatechange', done);
  });
}
