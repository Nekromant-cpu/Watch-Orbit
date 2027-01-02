// Multiple intercepted requests can complete in one WebSocket read. Keep a
// listener installed while an evaluation waits for those requests to finish.
export function bidi(socket) {
  const pending = new Map()
  let serial = 0
  socket.addEventListener('message', ({ data }) => {
    const reply = JSON.parse(data)
    const request = pending.get(reply.id)
    if (!request) return
    pending.delete(reply.id)
    if (reply.error) request.reject(Error(request.method + ' · ' + reply.message))
    else request.resolve(reply.result)
  })
  socket.addEventListener('close', () => {
    for (const request of pending.values()) request.reject(Error('Connection closed during ' + request.method))
    pending.clear()
  })
  function command(method, params = {}) {
    const id = ++serial
    const response = Promise.withResolvers()
    pending.set(id, { method, ...response })
    socket.send(JSON.stringify({ id, method, params }))
    return response.promise
  }
  return { command, waiting: () => [...pending.values()].map((request) => request.method).join(', ') }
}
