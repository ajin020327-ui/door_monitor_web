from datetime import datetime, timedelta, timezone

CST = timezone(timedelta(hours=8))
BEIJING_OFFSET_SEC = 8 * 60 * 60


def now_ts() -> int:
    return int(datetime.now(tz=timezone.utc).timestamp())


def unix_to_cst(value: int | None):
    if not value:
        return None
    return datetime.fromtimestamp(int(value), tz=timezone.utc).astimezone(CST)


def cst_now():
    return datetime.now(tz=CST)


def timestamp_to_beijing(value: int | None):
    if not value:
        return None
    dt = datetime.fromtimestamp(int(value) + BEIJING_OFFSET_SEC, tz=timezone.utc)
    return dt.strftime("%Y-%m-%d %H:%M:%S")


def beijing_to_timestamp(value: str | None):
    if not value:
        return None
    s = str(value).replace(" ", "T")
    for fmt in ("%Y-%m-%dT%H:%M:%S", "%Y-%m-%dT%H:%M"):
        try:
            parsed = datetime.strptime(s, fmt)
            utc_seconds = int(parsed.replace(tzinfo=timezone.utc).timestamp())
            return utc_seconds - BEIJING_OFFSET_SEC
        except ValueError:
            continue
    return int(datetime.fromisoformat(s).timestamp())
