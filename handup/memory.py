"""The shared memory in TuringDB: who decided what, when, and which rule every robot learned from it."""

import json
import threading

from foreman.config import DATA_DIR

LOG = DATA_DIR / "handup-decisions.jsonl"


def lit(v):
    if isinstance(v, bool):
        return "true" if v else "false"
    if isinstance(v, (int, float)):
        return repr(v)
    return "'" + str(v).replace("\\", "\\\\").replace("'", "\\'").replace("\n", " ") + "'"


def props(**kw):
    return "{" + ", ".join(f"{k}: {lit(v)}" for k, v in kw.items()) + "}"


class Memory:
    """Writes to TuringDB, and to a plain log so no visitor's decision is lost if the database is busy."""

    def __init__(self):
        DATA_DIR.mkdir(parents=True, exist_ok=True)
        self.db, self.why, self.lock = None, "", threading.Lock()
        try:
            from turingdb import TuringDB

            path = DATA_DIR / "turing-handup"
            path.mkdir(parents=True, exist_ok=True)
            db = TuringDB(type="embedded", data_dir=str(path))
            if "handup" not in db.list_available_graphs():
                db.create_graph("handup")
            elif "handup" not in db.list_loaded_graphs():  # on disk from an earlier start
                db.load_graph("handup")
            db.set_graph("handup")
            self.db = db
        except Exception as e:
            self.why = f"{type(e).__name__}: {str(e)[:160]}"
            print("memory: no graph, using the plain log.", self.why)

    def decided(self, d):
        with LOG.open("a") as f:
            f.write(json.dumps(d) + "\n")
        if not self.db:
            return
        key = d["key"]
        with self.lock:
            ch = self.db.new_change()
            self.db.checkout(change=ch)
            try:
                for s in (
                    f"CREATE (:Decision {props(id=key, who=d['who'], at=d['at'], home=d['home'], order=d['order'], thing=d['thing'], question=d['question'], shown_why=d['why'], answer=d['answer'], seconds=float(d['seconds']))})",
                    f"CREATE (:Rule {props(id='R-' + key, text=d['rule'], kind=d['kind'], place=d['place'], homes=len(d['homes']), kept_apart=len(d['apart']))})",
                    f"MATCH (d:Decision {{id: {lit(key)}}}), (r:Rule {{id: {lit('R-' + key)}}}) CREATE (d)-[:TAUGHT]->(r)",
                ):
                    self.db.query(s)
                    self.db.query("COMMIT")
                self.db.query("CHANGE SUBMIT")
            finally:
                self.db.checkout()

    def rows(self, cypher):
        if not self.db:
            return []
        with self.lock:
            return json.loads(self.db.query(cypher).to_json(orient="records"))

    def past(self, kind):
        """What the record says about this kind of thing, in one line. Real counts from the decision log."""
        seen = []
        if LOG.exists():
            for line in LOG.open():
                try:
                    seen.append(json.loads(line))
                except ValueError:
                    pass
        same = [d for d in seen if d.get("kind") == kind]
        n = len(seen)
        head = f"Checked {n} past decision{'' if n == 1 else 's'}."
        if not same:
            return dict(line=f"{head} None fits this.", places=[])
        places = [d.get("place") for d in same]
        return dict(line=f"{head} {len(same)} similar, {'owners disagreed' if len(set(places)) > 1 else 'owners agreed'}.", places=places)

    def count(self):
        return sum(1 for _ in LOG.open()) if LOG.exists() else 0
