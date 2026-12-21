"""Builds the public page: plain files, no server, for any host and any folder on it.   .venv/bin/python tools/public.py OUT_DIR [https://where.it/will/live/]
The address is only for the picture that shows up when somebody shares the link."""
import json, pathlib, shutil, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from handup.homes import FORUM, HOMES, PAST, TALK, Things, child, forum  # noqa: E402

out, home = pathlib.Path(sys.argv[1]).resolve(), sys.argv[2].rstrip("/") + "/" if len(sys.argv) > 2 else ""
if out.exists() and any(out.iterdir()) and not (out / "web/ribota/alone.json").exists():
    sys.exit(f"{out} has other files in it. Give an empty or new folder.")
if out.exists():  # only what an earlier build made; a .git folder stays
    for p in out.iterdir():
        if p.name != ".git":
            shutil.rmtree(p) if p.is_dir() else p.unlink()
shutil.copytree(ROOT / "web/ribota", out / "web/ribota", ignore=shutil.ignore_patterns(".DS_Store"), dirs_exist_ok=True)
(out / "web/ribota/alone.json").write_text(json.dumps(dict(homes=[dict({k: h.get(k) for k in ("id", "name", "people", "rule", "game")}, child=child(i) if h.get("game") else None) for i, h in HOMES.items()], cars=Things().having("castle"),
                                                           chat=PAST["h03"], talk=TALK, forum=[dict({k: v for k, v in p.items() if k != "at"}, ago=f[2]) for p, f in zip(forum(0), FORUM)])))
share = f'<meta property="og:image" content="{home}web/ribota/media/share.jpg"><meta property="og:url" content="{home}"><meta name="twitter:card" content="summary_large_image">' if home else ""
for page in ("index.html", "phone.html"):
    text = (out / "web/ribota" / page).read_text().replace('<meta charset="utf-8">', '<meta charset="utf-8"><meta name="ribota-alone" content="1">' + (share if page == "index.html" else ""))
    (out / page).write_text(text)
    (out / "web/ribota" / page).unlink()
(out / ".nojekyll").write_text("")
(out / "README.md").write_text("""---
title: Ribota
emoji: 🧸
colorFrom: yellow
colorTo: gray
sdk: static
app_file: index.html
fullWidth: true
header: mini
short_description: A robot that knows when to ask
---

# Ribota

Ribota is software that lets a home robot stop and call its owner when it is not sure. It is meant for robots other people make.

This is an early demo. Pip is animated and the 36 homes are made up. It runs in your own browser with written questions, nothing you tap is sent anywhere, and it has not run on a real robot yet.

Robot model: Unitree G1 from MuJoCo Menagerie (BSD 3-Clause, `web/ribota/g1.LICENSE.txt`). Ribota is not connected to Unitree. Film made in Blender with Poly Haven materials (CC0). Font: Gantari (SIL Open Font License).
""")
print(sum(f.stat().st_size for f in out.rglob("*") if f.is_file() and ".git" not in f.parts) // 1024, "KB")
