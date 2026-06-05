import { onBeforeUnmount, ref } from 'vue'
import { apiGet } from '../services/api'

export function useCameraEvents() {
  const events = ref([])
  const connected = ref(false)
  let socket = null
  let retryTimer = null
  let polling = false
  let stopped = false
  let pollController = null

  function makeUrl() {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
    return `${proto}//${window.location.host}/api/camera/events`
  }

  function pushEvent(payload) {
    events.value = [{ ...payload, _localTs: Date.now() }, ...events.value].slice(0, 50)
  }

  function connect() {
    if (socket || stopped || polling) return
    try {
      socket = new WebSocket(makeUrl())
    } catch (error) {
      startPolling()
      return
    }
    socket.onopen = () => {
      connected.value = true
    }
    socket.onmessage = (msg) => {
      let payload
      try {
        payload = JSON.parse(msg.data)
      } catch (e) {
        return
      }
      pushEvent(payload)
    }
    socket.onclose = () => {
      connected.value = false
      socket = null
      startPolling()
    }
    socket.onerror = () => {
      if (socket) socket.close()
    }
  }

  async function pollOnce() {
    if (stopped || socket) return
    polling = true
    connected.value = true
    pollController = new AbortController()
    let shouldContinue = false
    try {
      const response = await apiGet('/api/camera/events/poll', {
        signal: pollController.signal,
        timeout: 30000
      })
      const items = response.data.events || []
      items.forEach((item) => {
        try {
          pushEvent(typeof item === 'string' ? JSON.parse(item) : item)
        } catch (e) {}
      })
      shouldContinue = !stopped && !socket
    } catch (error) {
      if (stopped) return
      connected.value = false
      polling = false
      scheduleRetry()
    } finally {
      pollController = null
      if (shouldContinue) pollOnce()
    }
  }

  function startPolling() {
    if (polling || stopped) return
    pollOnce()
  }

  function scheduleRetry() {
    if (retryTimer || stopped) return
    retryTimer = window.setTimeout(() => {
      retryTimer = null
      connect()
    }, 3000)
  }

  function disconnect() {
    stopped = true
    polling = false
    if (retryTimer) {
      window.clearTimeout(retryTimer)
      retryTimer = null
    }
    if (socket) {
      socket.onclose = null
      socket.close()
      socket = null
    }
    if (pollController) {
      pollController.abort()
      pollController = null
    }
    connected.value = false
  }

  connect()
  onBeforeUnmount(disconnect)

  return { events, connected, disconnect }
}
