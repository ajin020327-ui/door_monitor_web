from flask import session


def register_socket_routes(sock, event_bus):
    @sock.route('/api/camera/events')
    def camera_events(ws):
        if not session.get('authenticated'):
            try:
                ws.close(1008, 'unauthorized')
            except Exception:
                pass
            return

        queue = event_bus.subscribe()
        try:
            while True:
                message = queue.get()
                try:
                    ws.send(message)
                except Exception:
                    break
        finally:
            event_bus.unsubscribe(queue)
