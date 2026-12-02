"""Distance-boundary splits from original FIT record samples, never lap averages."""
from datetime import datetime
from io import BytesIO
import math
import zipfile


def number(value):
    return isinstance(value, (int, float)) and math.isfinite(value)


def timestamp(value):
    return value.timestamp() if isinstance(value, datetime) else float(value)


def record_splits(records, events=(), expected_meters=None):
    samples = []
    for row in records:
        if not number(row.get("distance")) or row.get("timestamp") is None:
            continue
        samples.append({**row, "t": timestamp(row["timestamp"]), "d": float(row["distance"])})
    if len(samples) < 2 or samples[0]["d"] > 30 or samples[0]["d"] < 0:
        raise ValueError("缺少起始距离或连续采样记录")
    if expected_meters and abs(samples[-1]["d"] - expected_meters) > max(100, expected_meters * .015):
        raise ValueError("原始记录距离与活动总距离不一致")
    timers = sorted((timestamp(e["timestamp"]), e.get("event_type")) for e in events
                    if e.get("event") == "timer" and e.get("timestamp") is not None)
    def active_seconds(a, b):
        if not timers:
            return b-a
        running = True
        cursor = a
        total = 0
        for t, kind in timers:
            if t <= a:
                running = kind == "start"
            elif t < b:
                if running:
                    total += t-cursor
                cursor = t
                running = kind == "start"
            else:
                break
        return total + (b-cursor if running else 0)
    buckets = {}
    for left, right in zip(samples, samples[1:]):
        dd = right["d"]-left["d"]
        dt = right["t"]-left["t"]
        if dd < 0 or dt < 0:
            raise ValueError("原始距离或时间发生倒退")
        if dt == 0:
            if dd > 1:
                raise ValueError("距离变化缺少有效时间")
            continue
        active = active_seconds(left["t"], right["t"])
        if dd <= 0:
            if active > 0:
                k = int(left["d"]//1000)
                b = buckets.setdefault(k, {"meters": 0., "seconds": 0., "invalid": False, "hr": 0., "hw": 0., "cad": 0., "cw": 0.})
                b["seconds"] += active
                for field, total, weight in (("heart_rate", "hr", "hw"), ("cadence", "cad", "cw")):
                    a, z = left.get(field), right.get(field)
                    if number(a) and number(z) and a >= 0 and z >= 0 and (field != "heart_rate" or (a > 0 and z > 0)):
                        b[total] += (a+z)/2*active
                        b[weight] += active
            continue
        distance = left["d"]
        while distance < right["d"] - 1e-7:
            k = int(distance//1000)
            part = min(right["d"], (k+1)*1000)-distance
            b = buckets.setdefault(k, {"meters": 0., "seconds": 0., "invalid": False, "hr": 0., "hw": 0., "cad": 0., "cw": 0.})
            duration = active*part/dd
            b["meters"] += part
            b["seconds"] += duration
            # Boundary interpolation is between fine samples only; sparse intervals are not fabricated.
            b["invalid"] |= active <= 0 or active > 30 or dd > 500
            for field, total, weight in (("heart_rate", "hr", "hw"), ("cadence", "cad", "cw")):
                a, z = left.get(field), right.get(field)
                if number(a) and number(z) and a >= 0 and z >= 0 and (field != "heart_rate" or (a > 0 and z > 0)):
                    mid = ((distance-left["d"])+part/2)/dd
                    b[total] += (a+(z-a)*mid)*duration
                    b[weight] += duration
            distance += part
    rows = []
    for k, b in sorted(buckets.items()):
        if b["meters"] < 1:
            continue
        valid = not b["invalid"] and b["seconds"] > 0 and (k > 0 or samples[0]["d"] < .5)
        rows.append({"lap_no": k+1, "distance_km": round(b["meters"]/1000, 4),
                     "duration_sec": round(b["seconds"], 3) if valid else 0,
                     "speed_kmh": round(b["meters"]/b["seconds"]*3.6, 3) if valid else None,
                     "avg_hr": round(b["hr"]/b["hw"]) if valid and b["hw"] else None,
                     "cycling_cadence": round(b["cad"]/b["cw"]) if valid and b["cw"] else None,
                     "valid": valid, "pace_sec": None, "pace_text": "--"})
    if not rows:
        raise ValueError("没有足够距离采样生成分段")
    return rows, "timer" if timers else "elapsed"


def fetch_cycling_splits(client, activity_id, expected_meters):
    from garminconnect import Garmin
    from garmin_fit_sdk import Decoder, Stream
    blob = client.download_activity(activity_id, dl_fmt=Garmin.ActivityDownloadFormat.ORIGINAL)
    if not blob or len(blob) > 50_000_000:
        raise ValueError("原始 FIT 文件不可用或过大")
    if zipfile.is_zipfile(BytesIO(blob)):
        with zipfile.ZipFile(BytesIO(blob)) as archive:
            files = [f for f in archive.infolist() if f.filename.lower().endswith(".fit")]
            if len(files) != 1 or files[0].file_size > 50_000_000:
                raise ValueError("原始压缩包未包含单个有效 FIT 活动")
            blob = archive.read(files[0])
    messages, errors = Decoder(Stream.from_byte_array(bytearray(blob))).read()
    if errors:
        raise ValueError("FIT 文件校验未通过")
    return record_splits(messages.get("record_mesgs", []), messages.get("event_mesgs", []), expected_meters)
