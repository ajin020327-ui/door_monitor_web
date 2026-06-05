from __future__ import annotations

from backend.repositories import dashboard_repo
from backend.utils.datetime import BEIJING_OFFSET_SEC, timestamp_to_beijing

DAY = 86400
OVERVIEW_TTL = 60000
TRAFFIC_TTL = 60000
CURRENT_IN_WINDOW = 7 * DAY

overview_cache = None
traffic_cache = {}


def beijing_day_start(offset_days=0):
    import time

    now_sec = int(time.time())
    day_index = (now_sec + BEIJING_OFFSET_SEC) // DAY - offset_days
    return day_index * DAY - BEIJING_OFFSET_SEC


def day_label(day_start_ts):
    return timestamp_to_beijing(day_start_ts)[5:10]


def beijing_hour(ts):
    return ((ts + BEIJING_OFFSET_SEC) % DAY) // 3600


def beijing_day_index(ts):
    return (ts + BEIJING_OFFSET_SEC) // DAY


def bucket_by_day(rows, days):
    import time

    today_index = beijing_day_index(int(time.time()))
    entries = {}
    buckets = []
    for i in range(days - 1, -1, -1):
        idx = today_index - i
        entry = {"date": day_label(idx * DAY - BEIJING_OFFSET_SEC), "in": 0, "out": 0}
        entries[idx] = entry
        buckets.append(entry)
    for row in rows:
        entry = entries.get(beijing_day_index(row["in_out_time"]))
        if not entry:
            continue
        if row["inout_flag"] == 0:
            entry["in"] += 1
        elif row["inout_flag"] == 1:
            entry["out"] += 1
    return buckets


def get_overview():
    import time

    global overview_cache
    if overview_cache and time.time() * 1000 - overview_cache["at"] < OVERVIEW_TTL:
        return overview_cache["data"]

    now = int(time.time())
    today_start = beijing_day_start(0)
    today_end = today_start + DAY - 1
    yesterday_start = beijing_day_start(1)
    yesterday_end = today_start - 1
    week_start = beijing_day_start(6)
    current_since = now - CURRENT_IN_WINDOW

    try:
        current_in = dashboard_repo.current_in_count(current_since)
    except Exception:
        current_in = None

    total_vehicles = dashboard_repo.count_vehicles()
    total_doors = dashboard_repo.count_doors()
    total_groups = dashboard_repo.count_groups()
    week_rows = dashboard_repo.flow_rows(week_start, today_end)
    recent_raw = dashboard_repo.recent_records(8)

    hourly = [{"hour": hour, "in": 0, "out": 0} for hour in range(24)]
    today_in = today_out = yesterday_in = yesterday_out = 0
    for row in week_rows:
        ts = row["in_out_time"]
        is_in = row["inout_flag"] == 0
        if today_start <= ts <= today_end:
            if is_in:
                today_in += 1
            else:
                today_out += 1
            bucket = hourly[beijing_hour(ts)]
            if is_in:
                bucket["in"] += 1
            else:
                bucket["out"] += 1
        elif yesterday_start <= ts <= yesterday_end:
            if is_in:
                yesterday_in += 1
            else:
                yesterday_out += 1

    recent = [
        {
            "plate_no": row["plate_no"],
            "in_out_time": timestamp_to_beijing(row["in_out_time"]),
            "inout_flag": "进" if row["inout_flag"] == 0 else "出",
            "door_name": row["door_name"],
        }
        for row in recent_raw
    ]

    data = {
        "stats": {
            "totalVehicles": total_vehicles,
            "totalDoors": total_doors,
            "totalGroups": total_groups,
            "currentIn": current_in,
            "todayIn": today_in,
            "todayOut": today_out,
            "yesterdayIn": yesterday_in,
            "yesterdayOut": yesterday_out,
        },
        "hourly": hourly,
        "daily": bucket_by_day(week_rows, 7),
        "recent": recent,
    }
    overview_cache = {"at": time.time() * 1000, "data": data}
    return data


def get_traffic(days):
    import time

    n = min(max(int(days or 7), 1), 90)
    cached = traffic_cache.get(n)
    if cached and time.time() * 1000 - cached["at"] < TRAFFIC_TTL:
        return cached["data"]

    start = beijing_day_start(n - 1)
    end = beijing_day_start(0) + DAY - 1
    rows = dashboard_repo.flow_rows(start, end)
    total_doors = dashboard_repo.count_doors()
    daily = bucket_by_day(rows, n)
    total_in = sum(item["in"] for item in daily)
    total_out = sum(item["out"] for item in daily)
    data = {
        "daily": daily,
        "summary": {
            "days": n,
            "totalIn": total_in,
            "totalOut": total_out,
            "avgPerDay": round((total_in + total_out) / n, 1),
            "totalDoors": total_doors,
        },
    }
    traffic_cache[n] = {"at": time.time() * 1000, "data": data}
    return data
