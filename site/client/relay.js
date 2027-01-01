// Reads from one relay. It only ever sends REQ and CLOSE.
const SUBSCRIPTION = "site";
const MAX_EVENTS = 1200;

// Resolves to true when the relay answered in full. Never rejects: a broken relay is ignored.
// With onLive the connection stays open, and onLive is called after each event that comes later.
export function readRelay(url, filters, onEvent, { timeout = 6000, onLive } = {}) {
  return new Promise((resolve) => {
    let socket;
    let received = 0;
    let live = false;
    const finish = (answered) => {
      clearTimeout(timer);
      if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(["CLOSE", SUBSCRIPTION]));
      socket?.close();
      resolve(answered);
    };
    const timer = setTimeout(() => finish(false), timeout);

    try {
      socket = new WebSocket(url);
    } catch {
      finish(false);
      return;
    }
    socket.onopen = () => socket.send(JSON.stringify(["REQ", SUBSCRIPTION, ...filters]));
    socket.onerror = () => finish(false);
    socket.onclose = () => finish(false);
    socket.onmessage = ({ data }) => {
      let message;
      try {
        message = JSON.parse(data);
      } catch {
        return;
      }
      if (!Array.isArray(message) || message[1] !== SUBSCRIPTION) return;
      if (message[0] === "EVENT" && received++ < MAX_EVENTS) {
        onEvent(message[2]);
        if (live) onLive();
      }
      if (message[0] === "EOSE" && onLive) {
        live = true;
        clearTimeout(timer);
        resolve(true);
      } else if (message[0] === "EOSE") finish(true);
      if (message[0] === "CLOSED") finish(false);
    };
  });
}
