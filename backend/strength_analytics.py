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


# These regions represent primary muscle participation inferred from Garmin exercise labels.
# Specific names take precedence over their broader category.
REGION_RULES = [
    (("WRIST_CURL", "FOREARM"), ("forearm",)),
    (("TRICEPS", "TRICEP", "BENCH_DIP", "DIP"), ("triceps",)),
    (("BICEPS", "BICEP", "CHIN_UP"), ("biceps",)),
    (("REVERSE_FLY", "REAR_DELT", "BENT_OVER_LATERAL_RAISE"), ("deltoids",)),
    (("SHRUG",), ("trapezius",)),
    (("LATERAL_RAISE", "SHOULDER_PRESS", "OVERHEAD_PRESS", "MILITARY_PRESS", "FRONT_RAISE", "Y_RAISE"), ("deltoids",)),
    (("BENCH_PRESS", "CHEST_PRESS", "CHEST", "PUSH_UP", "PUSHUP", "FLYE", "FLY", "CABLE_CROSSOVER"), ("chest",)),
    (("BACK_EXTENSION", "HYPEREXTENSION"), ("lower-back",)),
    (("PULLDOWN", "PULL_DOWN", "LAT_PULL", "PULL_UP", "ROW"), ("upper-back",)),
    (("RUSSIAN_TWIST", "SIDE_PLANK", "SIDE_BEND", "OBLIQUE"), ("obliques",)),
    (("CRUNCH", "SIT_UP", "SITUP", "PLANK", "LEG_RAISE", "ABS"), ("abs",)),
    (("CALF",), ("calves",)),
    (("TIBIALIS",), ("tibialis",)),
    (("HIP_ADDUCTION", "ADDUCTOR", "ADDUCTION"), ("adductors",)),
    (("LEG_CURL", "HAMSTRING"), ("hamstring",)),
    (("LEG_EXTENSION",), ("quadriceps",)),
    (("HIP_THRUST", "HIP_RAISE", "GLUTE", "HIP_ABDUCTION"), ("gluteal",)),
    (("DEADLIFT", "GOOD_MORNING"), ("hamstring", "gluteal", "lower-back")),
    (("SQUAT", "LUNGE", "LEG_PRESS", "STEP_UP"), ("quadriceps", "gluteal")),
    (("CURL",), ("biceps",)),
]


def muscle_regions(category, name):
    for text in (str(name or "").upper(), str(category or "").upper()):
        for words, regions in REGION_RULES:
            if any(word in text for word in words):
                return regions
    return ()


# Canonical labels are used only to group personal records. Preserve equipment and angle variants.
RECORD_NAMES = {
    "BENCH_PRESS": "平板杠铃卧推",
    "BARBELL_BENCH_PRESS": "平板杠铃卧推",
    "FLAT_BARBELL_BENCH_PRESS": "平板杠铃卧推",
    "DUMBBELL_BENCH_PRESS": "平板哑铃卧推",
    "INCLINE_BENCH_PRESS": "上斜杠铃卧推",
    "INCLINE_BARBELL_BENCH_PRESS": "上斜杠铃卧推",
    "INCLINE_DUMBBELL_BENCH_PRESS": "上斜哑铃卧推",
    "DECLINE_BARBELL_BENCH_PRESS": "下斜杠铃卧推",
    "DECLINE_DUMBBELL_BENCH_PRESS": "下斜哑铃卧推",
    "SQUAT": "杠铃深蹲",
    "WEIGHTED_SQUAT": "杠铃深蹲",
    "BARBELL_SQUAT": "杠铃深蹲",
    "BACK_SQUAT": "杠铃深蹲",
    "FRONT_SQUAT": "杠铃前蹲",
    "GOBLET_SQUAT": "高脚杯深蹲",
    "LAT_PULLDOWN": "高位下拉",
    "WIDE_GRIP_LAT_PULLDOWN": "高位下拉",
    "LAT_PULL_DOWN": "高位下拉",
    "SEATED_DUMBBELL_SHOULDER_PRESS": "哑铃肩推",
    "DUMBBELL_SHOULDER_PRESS": "哑铃肩推",
    "BARBELL_BICEPS_CURL": "杠铃弯举",
    "CURL": "杠铃弯举",
    "BICEPS_CURL": "杠铃弯举",
    "CABLE_BICEPS_CURL": "绳索弯举",
    "REVERSE_GRIP_WRIST_CURL": "反握腕弯举",
    "DUMBBELL_FLYE": "哑铃飞鸟",
    "DECLINE_DUMBBELL_FLYE": "下斜哑铃飞鸟",
    "CABLE_CROSSOVER": "绳索夹胸",
    "BENCH_DIP": "凳上臂屈伸",
    "BARBELL_DEADLIFT": "传统杠铃硬拉",
    "CONVENTIONAL_DEADLIFT": "传统杠铃硬拉",
    "DEADLIFT": "传统杠铃硬拉",
    "STRAIGHT_LEG_DEADLIFT": "直腿硬拉",
    "ONE_ARM_ONE_LEG_DEADLIFT": "单臂单腿硬拉",
    "ONE_ARM_ONE_LEG_ROW": "单臂单腿划船",
    "UPRIGHT_ROW": "直立划船",
    "BARBELL_BULGARIAN_SPLIT_SQUAT": "杠铃保加利亚分腿蹲",
    "DUMBBELL_BULGARIAN_SPLIT_SQUAT": "哑铃保加利亚分腿蹲",
    "BENT_OVER_LATERAL_RAISE": "俯身侧平举",
    "WALL_SLIDE": "墙滑",
    "KNEELING_PUSH_UP": "跪姿俯卧撑",
    "CHEST_PRESS_WITH_BAND": "弹力带推胸",
}
RECORD_ALIASES = {"卧推":"平板杠铃卧推", "杠铃卧推":"平板杠铃卧推", "深蹲":"杠铃深蹲"}


def record_name(category, name, translate):
    key = str(name or category or "").upper()
    label = RECORD_NAMES.get(key) or translate(name, category)
    return RECORD_ALIASES.get(label, label)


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
            regions = {}
            group_volumes = {}
            region_volumes = {}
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
                identity = record_name(category, name, translate)
                group = muscle(category, name)
                counts[group] = counts.get(group, 0) + 1
                for region in muscle_regions(category, name):
                    regions[region] = regions.get(region, 0) + 1
                weight = float(row.get("weight") or 0) / 1000
                if weight <= 0:
                    unweighted += 1
                else:
                    volume += weight * reps
                    group_volumes[group] = group_volumes.get(group, 0) + weight * reps
                    for region in muscle_regions(category, name):
                        region_volumes[region] = region_volumes.get(region, 0) + weight * reps
                    if not name and category in (None, "UNKNOWN"):
                        continue
                    old = exercises.get(identity)
                    if not old or weight > old["weight_kg"]:
                        exercises[identity] = {"id":identity, "name":identity,
                            "weight_kg":round(weight,2), "reps":reps, "activity_id":item["id"], "date":item["date"]}
            item.update(volume_kg=round(volume,1), muscle_sets=counts, muscle_regions=regions, muscle_volumes=group_volumes, region_volumes=region_volumes, unweighted_sets=unweighted, sets_available=True)
            return list(exercises.values())
        except Exception:
            item.update(volume_kg=None, muscle_sets={}, muscle_regions={}, muscle_volumes={}, region_volumes={}, unweighted_sets=0, sets_available=False)
            return []

    best = {}
    with ThreadPoolExecutor(max_workers=4) as pool:
        for records in pool.map(fetch, workouts):
            for record in records:
                old = best.get(record["id"])
                if not old or (record["weight_kg"],record["date"]) > (old["weight_kg"],old["date"]):
                    best[record["id"]] = record
    return sorted(best.values(), key=lambda row: (-row["weight_kg"],row["name"]))
