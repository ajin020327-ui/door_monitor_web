from queue import Empty, Queue

from flask import Blueprint, Response, request, stream_with_context

from backend.services.camera_cgi import capture, get_config, get_device_info, open_gate, query_capture_images
from backend.services.camera_service import get_record_snapshots, get_recent_plate_by_door, get_snapshot, get_streams, save_uploaded_snapshot
from backend.services.onvif_service import debug_emit, get_replay_uri, mark_status, subscribe_frames
from backend.utils.auth import login_required
from backend.utils.response import failure, success
from backend.ws.event_bus import event_bus

bp = Blueprint("camera", __name__)
BOUNDARY = "parkflowframe"


@bp.get("/api/camera/streams")
@login_required
def camera_streams():
    return success(**get_streams())


@bp.get("/api/camera/<int:door_id>/snapshot")
@login_required
def camera_snapshot(door_id: int):
    result = get_snapshot(door_id)
    status = "offline" if result.get("offline") else "online"
    return result.get("data") or b"", 200, {"Content-Type": result.get("mime", "image/jpeg"), "X-Camera-Status": status}


@bp.get("/api/camera/<int:door_id>/stream.mjpeg")
@login_required
def camera_mjpeg_stream(door_id: int):
    def generate():
        frame_queue = Queue(maxsize=2)

        def on_frame(frame):
            if frame_queue.full():
                try:
                    frame_queue.get_nowait()
                except Exception:
                    pass
            frame_queue.put(frame)

        unsubscribe = subscribe_frames(door_id, on_frame)
        if not unsubscribe:
            return
        try:
            while True:
                try:
                    frame = frame_queue.get(timeout=12)
                except Empty:
                    mark_status(door_id, "offline")
                    break
                yield f"--{BOUNDARY}\r\n".encode()
                yield b"Content-Type: image/jpeg\r\n"
                yield b"Cache-Control: no-store\r\n"
                yield f"Content-Length: {len(frame)}\r\n\r\n".encode()
                yield frame
                yield b"\r\n"
        finally:
            unsubscribe()

    return Response(
        stream_with_context(generate()),
        mimetype=f"multipart/x-mixed-replace; boundary={BOUNDARY}",
        headers={"Cache-Control": "no-store", "X-Accel-Buffering": "no"},
    )


@bp.get("/api/camera/events/poll")
@login_required
def camera_events_poll():
    message = event_bus.poll(timeout=25)
    if not message:
        return success(events=[])
    return success(events=[message])


@bp.get("/api/camera/<int:door_id>/playback")
@login_required
def camera_playback(door_id: int):
    ts = int(request.args.get("ts", 0) or 0)
    return success(**get_replay_uri(door_id, ts))


@bp.post("/api/events/snapshot")
@login_required
def save_snapshot():
    return success(**save_uploaded_snapshot(request))


@bp.get("/api/camera/_debug/emit")
@login_required
def camera_debug_emit():
    door_id = int(request.args.get("door_id", 0) or 0)
    event_type = request.args.get("type", "door_state")
    extra = {}
    if request.args.get("door_open") is not None:
        extra["door_open"] = request.args.get("door_open") == "true"
    if request.args.get("plate_no"):
        extra["plate_no"] = request.args.get("plate_no")
    return success(emitted=debug_emit(event_type, door_id, extra))


@bp.get("/api/camera/record-snapshots/<int:log_id>")
@login_required
def record_snapshots(log_id: int):
    return success(snapshots=get_record_snapshots(log_id))


@bp.get("/api/camera/recent-plate/<int:door_id>")
@login_required
def recent_plate(door_id: int):
    return success(plate_no=get_recent_plate_by_door(door_id))


@bp.post("/api/camera/<int:door_id>/capture")
@login_required
def capture_route(door_id: int):
    return success(result=capture(door_id))


@bp.post("/api/camera/<int:door_id>/open-gate")
@login_required
def open_gate_route(door_id: int):
    return success(result=open_gate(door_id))


@bp.get("/api/camera/<int:door_id>/device-info")
@login_required
def device_info(door_id: int):
    return success(info=get_device_info(door_id))


@bp.get("/api/camera/<int:door_id>/config")
@login_required
def camera_config(door_id: int):
    key = request.args.get("key")
    if not key:
        return failure("缺少 key 参数")
    return success(key=key, data=get_config(door_id, key))


@bp.get("/api/camera/<int:door_id>/capture-images")
@login_required
def capture_images(door_id: int):
    start = request.args.get("start")
    end = request.args.get("end")
    plate = request.args.get("plate", "")
    if not start or not end:
        return failure("缺少 start/end 参数 (YYYY-MM-DD HH:mm:ss)")
    return success(data=query_capture_images(door_id, start, end, plate))
