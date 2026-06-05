from queue import Empty, Full, Queue


class EventBus:
    def __init__(self):
        self._subscribers = set()

    def subscribe(self):
        queue = Queue(maxsize=100)
        self._subscribers.add(queue)
        return queue

    def unsubscribe(self, queue):
        self._subscribers.discard(queue)

    def publish(self, message):
        for queue in list(self._subscribers):
            try:
                queue.put_nowait(message)
            except Full:
                try:
                    queue.get_nowait()
                    queue.put_nowait(message)
                except Exception:
                    pass

    def poll(self, timeout=25):
        queue = self.subscribe()
        try:
            try:
                return queue.get(timeout=timeout)
            except Empty:
                return None
        finally:
            self.unsubscribe(queue)


event_bus = EventBus()
