// A steady beat that browsers do not slow down in hidden tabs, to keep the connection alive.
setInterval(() => self.postMessage(0), 25);
