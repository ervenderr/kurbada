// Keeps the number of one-shot sounds bounded. A voice is { priority, until, stop }.
export function createVoices(limit) {
  let active = [];
  const prune = (now) => { active = active.filter((v) => v.until > now); };
  return {
    // False when everything playing matters more than the new sound.
    add(voice, now) {
      prune(now);
      if (active.length >= limit) {
        const least = active.reduce((a, b) => (b.priority < a.priority ? b : a)); // the oldest of equals
        if (least.priority > voice.priority) return false;
        least.stop();
        active = active.filter((v) => v !== least);
      }
      active.push(voice);
      return true;
    },
    count(now) {
      prune(now);
      return active.length;
    },
  };
}
