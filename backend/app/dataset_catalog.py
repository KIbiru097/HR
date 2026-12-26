import csv
from functools import lru_cache
from pathlib import Path


CATALOG_PATH = Path(__file__).resolve().parents[2] / "data" / "onet_31_1_it_skill_suggestions.csv"


@lru_cache(maxsize=1)
def rows() -> tuple[dict[str, str], ...]:
    with CATALOG_PATH.open(encoding="utf-8", newline="") as source:
        return tuple(csv.DictReader(source))


def occupations() -> list[dict[str, str]]:
    seen: dict[str, dict[str, str]] = {}
    for row in rows():
        seen[row["onet_soc_code"]] = {
            "project_role": row["project_role"],
            "onet_soc_code": row["onet_soc_code"],
            "onet_occupation": row["onet_occupation"],
        }
    return sorted(seen.values(), key=lambda item: item["project_role"])


def skills_for(code: str) -> list[dict[str, str]]:
    return [row for row in rows() if row["onet_soc_code"] == code]
