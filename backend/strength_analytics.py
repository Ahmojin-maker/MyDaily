"""Strength set summaries from Garmin's recorded ACTIVE sets."""
import json
import time
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone, timedelta
from tempfile import NamedTemporaryFile

GROUPS = [
    ("小腿", ("CALF",)),
    ("手臂", ("CURL", "TRICEPS", "TRICEP", "BICEPS", "BICEP", "FOREARM")),
    ("胸部", ("BENCH_PRESS", "CHEST", "PUSH_UP", "PUSHUP", "FLY")),
    ("背部", ("ROW", "PULL_UP", "PULLUP", "PULL_DOWN", "PULLDOWN", "LAT_", "BACK_EXTENSION")),
    ("肩部", ("SHOULDER", "LATERAL_RAISE", "FRONT_RAISE", "OVERHEAD_PRESS", "MILITARY_PRESS", "SHRUG")),
    ("核心", ("CRUNCH", "SIT_UP", "SITUP", "PLANK", "RUSSIAN_TWIST", "LEG_RAISE", "AB_", "ABS")),
    ("臀腿", ("SQUAT", "LUNGE", "DEADLIFT", "LEG_", "HIP_", "GLUTE", "STEP_UP", "GOOD_MORNING")),
]


def muscle(category, name):
    text = str(category or "") + " " + str(name or "")
    return next((group for group, words in GROUPS if any(word in text.upper() for word in words)), "未分类")


def enrich_strength(client, workouts, translate):
    folder = Path(__file__).parent / "data" / "strength_analytics"
    folder.mkdir(parents=True, exist_ok=True)
    recent = (datetime.now(timezone(timedelta(hours=8))).date() - timedelta(days=7)).isoformat()

    def fetch(item):
        path = folder / (str(int(item["id"])) + ".json")
        try:
            if path.exists() and (time.time() - path.stat().st_mtime < (86400 if item["date"] < recent else 900)):
                raw = json.loads(path.read_text(encoding="utf8"))
            else:
                raw = client.get_activity_exercise_sets(item["id"])
                if not isinstance(raw, dict) or not isinstance(raw.get("exerciseSets"), list):
                    raise ValueError("No strength sets response")
                with NamedTemporaryFile(mode="w", encoding="utf8", dir=folder, delete=False) as tmp:
                    json.dump(raw, tmp)
                Path(tmp.name).replace(path)
            counts = {}
            exercises = {}
            volume = 0
            unweighted = 0
            for row in raw["exerciseSets"]:
                if row.get("setType") != "ACTIVE" or not row.get("repetitionCount"):
                    continue
                reps = int(row["repetitionCount"])
                if reps < 1:
                    continue
                ex = (row.get("exercises") or [{}])[0]
                category, name = ex.get("category"), ex.get("name")
                identity = str(category or "") + ":" + str(name or "UNKNOWN")
                group = muscle(category, name)
                counts[group] = counts.get(group, 0) + 1
                weight = float(row.get("weight") or 0) / 1000
                if weight <= 0:
                    unweighted += 1
                else:
                    volume += weight * reps
                    if not name and category in (None, "UNKNOWN"):
                        continue
                    old = exercises.get(identity)
                    if not old or weight > old["weight_kg"]:
                        exercises[identity] = {"id":identity, "name":translate(name, category),
                            "weight_kg":round(weight,2), "reps":reps, "activity_id":item["id"], "date":item["date"]}
            item.update(volume_kg=round(volume,1), muscle_sets=counts, unweighted_sets=unweighted, sets_available=True)
            return list(exercises.values())
        except Exception:
            item.update(volume_kg=None, muscle_sets={}, unweighted_sets=0, sets_available=False)
            return []

    best = {}
    with ThreadPoolExecutor(max_workers=4) as pool:
        for records in pool.map(fetch, workouts):
            for record in records:
                old = best.get(record["id"])
                if not old or (record["weight_kg"],record["date"]) > (old["weight_kg"],old["date"]):
                    best[record["id"]] = record
    return sorted(best.values(), key=lambda row: (-row["weight_kg"],row["name"]))
