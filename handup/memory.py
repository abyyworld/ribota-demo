"""The shared memory: who decided what, when, and which rule every robot learned from it.

The plain log is the record. The TuringDB graph is a copy of it for looking at, made once when the server starts.
It is not written on every decision: each commit leaves about 50 MB of files behind, which once filled a disk with 17 GB in a day of tests."""

import json
import shutil
import threading

from foreman.config import DATA_DIR

LOG = DATA_DIR / "handup-decisions.jsonl"
NEWEST = 500             # how many decisions go into the graph


def lit(v):
    if isinstance(v, bool):
        return "true" if v else "false"
    if isinstance(v, (int, float)):
        return repr(v)
    return "'" + str(v).replace("\\", "\\\\").replace("'", "\\'").replace("\n", " ") + "'"


def props(**kw):
    return "{" + ", ".join(f"{k}: {lit(v)}" for k, v in kw.items()) + "}"


class Memory:
    """Every decision goes to the plain log. The graph is made again from it at each start, so it never grows."""

    def __init__(self):
        DATA_DIR.mkdir(parents=True, exist_ok=True)
        self.db, self.why, self.lock = None, "", threading.Lock()
        try:
            from turingdb import TuringDB

            path = DATA_DIR / "turing-handup"
            shutil.rmtree(path / "graphs" / "handup", ignore_errors=True)   # only the copy. The log beside it stays
            path.mkdir(parents=True, exist_ok=True)
            db = TuringDB(type="embedded", data_dir=str(path))
            db.create_graph("handup")
            db.set_graph("handup")
            self.db = db
            self._copy(self.log()[-NEWEST:])
        except Exception as e:
            self.db, self.why = None, f"{type(e).__name__}: {str(e)[:160]}"
            print("memory: no graph, using the plain log.", self.why)

    def _copy(self, decisions):
        """All of them in one commit."""
        if not decisions:
            return
        self.db.checkout(change=self.db.new_change())
        try:
            for d in decisions:
                key, g = d.get("key", ""), d.get
                self.db.query(
                    f"CREATE (:Decision {props(id=key, who=g('who', ''), at=g('at', ''), home=g('home', ''), order=g('order', ''), thing=g('thing', ''), question=g('question', ''), shown_why=g('why', ''), answer=g('answer', ''), seconds=float(g('seconds') or 0))})"
                    f"-[:TAUGHT]->(:Rule {props(id='R-' + str(key), text=g('rule', ''), kind=g('kind', ''), place=g('place', ''), homes=len(g('homes') or []), kept_apart=len(g('apart') or []))})")
            self.db.query("COMMIT")
            self.db.query("CHANGE SUBMIT")
        finally:
            self.db.checkout()

    def decided(self, d):
        with self.lock, LOG.open("a") as f:
            f.write(json.dumps(d) + "\n")

    def log(self):
        out = []
        if LOG.exists():
            for line in LOG.open():
                try:
                    out.append(json.loads(line))
                except ValueError:
                    pass
        return out

    def rows(self, cypher):
        if not self.db:
            return []
        with self.lock:
            return json.loads(self.db.query(cypher).to_json(orient="records"))

    def past(self, kind):
        """What the record says about this kind of thing, in one line. Real counts from the decision log."""
        seen = self.log()
        same = [d for d in seen if d.get("kind") == kind]
        n = len(seen)
        head = f"Checked {n} past decision{'' if n == 1 else 's'}."
        if not same:
            return dict(line=f"{head} None fits this.", places=[])
        places = [d.get("place") for d in same]
        return dict(line=f"{head} {len(same)} similar, {'owners disagreed' if len(set(places)) > 1 else 'owners agreed'}.", places=places)

    def count(self):
        return sum(1 for _ in LOG.open()) if LOG.exists() else 0
