from backend.app import create_app
from backend.ws.browser_events import register_socket_routes
from backend.ws.camera_ingest import start_all
from backend.ws.event_bus import event_bus
from backend.ws.extensions import sock

app = create_app()
register_socket_routes(sock, event_bus)
with app.app_context():
    start_all()

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=3001, debug=True)
