import { setTimeout as delay } from 'node:timers/promises'

// No network, API keys or personal data. One hero and 24 cards, four workers.
// The same candidates are used in each pass. Every fifth one matches in the sparse run.
const page = 25
const latency = 125
async function measure(label, stages, stride = 1) {
  let requests = 0,
    hits = 0,
    next = 0
  const start = performance.now()
  async function worker() {
    while (hits < page && next < page * stride) {
      const index = next++
      for (let step = 0; step < stages; step++) {
        requests++
        await delay(latency)
      }
      if ((index + 1) % stride === 0) hits++
    }
  }
  await Promise.all(Array.from({ length: 4 }, worker))
  const seconds = (performance.now() - start) / 1000
  console.log(label, {
    candidates: next,
    requests,
    seconds: seconds.toFixed(2),
    perSecond: (requests / seconds).toFixed(1),
  })
}
await measure('Mapped IDs', 1)
await measure('Resolve ID then check offer', 2)
await measure('Resolve and check, 20% match', 2, 5)
