"""Garmin gear metadata and photo palette."""
import base64
import io
import time
from urllib.parse import urlparse

import httpx
from PIL import Image

photos = {}


def photo_fields(detail):
    candidates = detail.get("images") or []
    if isinstance(candidates, dict):
        candidates = list(candidates.values())
    candidates = list(candidates) + [detail.get(k) for k in ("imageUrl", "imageNameLarge", "imageNameMedium", "imageNameSmall")]
    for item in candidates:
        if isinstance(item, dict):
            item = next((item.get(k) for k in ("url", "imageUrl", "largeUrl", "mediumUrl") if item.get(k)), None)
        if not isinstance(item, str):
            continue
        parsed = urlparse(item)
        host = (parsed.hostname or "").lower()
        if parsed.scheme != "https" or parsed.port not in (None, 443) or not any(
            host == domain or host.endswith("." + domain) for domain in ("garmin.com", "garmin.cn", "garmincdn.com", "garmincdn.cn")
        ):
            continue
        cached = photos.get(item)
        if cached and cached[0] > time.monotonic():
            return cached[1]
        try:
            with httpx.stream("GET", item, timeout=10, follow_redirects=False) as response:
                response.raise_for_status()
                raw = bytearray()
                for chunk in response.iter_bytes():
                    raw.extend(chunk)
                    if len(raw) > 6_000_000:
                        raise ValueError("Photo too large")
            with Image.open(io.BytesIO(raw)) as original:
                original.thumbnail((256, 256))
                image = Image.new("RGB", original.size, "white")
                rgba = original.convert("RGBA")
                image.paste(rgba, mask=rgba.getchannel("A"))
            rgb = image.copy()
            rgb.thumbnail((48,48))
            palette = rgb.quantize(colors=12).convert("RGB").getcolors(2304) or []
            visible = [(n,c) for n,c in palette if max(c)-min(c)>25 and 35<sum(c)/3<235]
            color = max(visible or palette, key=lambda pair:pair[0])[1]
            output = io.BytesIO()
            image.save(output,format="JPEG",quality=85)
            result = {"image_uri":"data:image/jpeg;base64,"+base64.b64encode(output.getvalue()).decode(),
                      "dominant_color":"#%02x%02x%02x" % color}
            if len(photos)>100:
                photos.clear()
            photos[item] = (time.monotonic()+3600,result)
            return result
        except (httpx.HTTPError, ValueError, OSError, Image.DecompressionBombError):
            continue
    return {}


def fetch_gear(client):
    items = []
    start = 0
    while True:
        batch = client.get_gear_list(start=start,limit=100,gear_statuses=["ACTIVE"])
        if not isinstance(batch,list):
            raise ValueError("Unexpected gear response")
        for row in batch:
            if row.get("status") != "ACTIVE":
                continue
            try:
                detail = client.get_gear_details(row["uuid"])
            except Exception:
                detail = row
            kind = str(detail.get("gearType") or "")
            meters = float(detail.get("distanceUsedMeters") or 0)
            maximum = float(detail.get("maxUsageDistanceMeters") or 0)
            sport = "running" if kind in ("SHOES","RUNNING_SHOES") else "cycling" if kind in ("BIKE","BICYCLE") else None
            items.append({"uuid":detail["uuid"],"name":detail.get("name") or detail.get("model") or "运动装备",
                          "type":kind,"sport":sport,"distance_km":round(meters/1000,1),
                          "max_km":round(maximum/1000,1) if maximum else None,
                          "percent_used":min(100,round(meters/maximum*100)) if maximum else None,
                          "activities_count":detail.get("numActivitiesLinked") or 0, **photo_fields(detail)})
        if len(batch)<100:
            return items
        start += len(batch)
