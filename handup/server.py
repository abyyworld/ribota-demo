"""Web server for the big screen and the phone. Everything is decided here; screens only show it."""

import asyncio
import contextvars
import datetime
import hashlib
import json
import os
import random
import re
import socket
import time

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, HTMLResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from foreman import llm
from foreman.config import ROOT

from . import agents, hard
from .homes import EVERYDAY, HOMES, ITEMS, PAST, TALK, Things, forum as first_posts, small_child
from .memory import Memory

app = FastAPI(title="Ribota", docs_url=None, redoc_url=None, openapi_url=None)  # visitors do not need the list of addresses
memory = Memory()
PACE = float(os.environ.get("HANDUP_PACE", "9"))  # average seconds a robot rests between jobs
LOOK = 2.0  # seconds a robot needs to drive over and pick something up


# Every visitor gets a room of their own (?room=...), so strangers on the public page never answer each other's robots.
# The names below (st, TRUST, CHAT and so on) always mean "in the room this request came from". No room means "main".
ROOM = contextvars.ContextVar("room", default="main")
ROOMS, MOST = {}, 300  # room -> when it was last used


class Here:
    def __init__(self, make):
        self.__dict__.update(make=make, by={})
        HERE.append(self)

    def now(self):
        r = ROOM.get()
        if r not in self.by:
            self.by[r] = self.make()
        return self.by[r]

    def __getattr__(self, k): return getattr(self.now(), k)
    def __setattr__(self, k, v): setattr(self.now(), k, v)
    def __getitem__(self, k): return self.now()[k]
    def __setitem__(self, k, v): self.now()[k] = v
    def __contains__(self, k): return k in self.now()
    def __iter__(self): return iter(self.now())


HERE = []


class Rooms:
    """Reads ?room= before anything else runs. Tasks started in a request stay in its room."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] == "http" and scope["path"].startswith("/api/"):
            m = re.search(rb"(?:^|&)room=([a-z0-9]{4,16})(?:&|$)", scope.get("query_string", b""))
            r = m.group(1).decode() if m else "main"
            ROOM.set(r)
            ROOMS[r] = time.time()
            if len(ROOMS) > MOST:  # the room nobody has used for longest goes first
                for old in sorted(ROOMS, key=ROOMS.get)[:len(ROOMS) - MOST]:
                    if old != "main":
                        ROOMS.pop(old)
                        for h in HERE:
                            h.by.pop(old, None)
        await self.app(scope, receive, send)


app.add_middleware(Rooms)


class State:
    def __init__(self):
        self.listeners, self.n, self.log, self.tasks, self.run, self.busy = set(), 0, [], set(), 0, False
        self.fresh()

    def fresh(self):
        self.run += 1
        self.t0, self.things, self.rules, self.ask = time.time(), Things(), [], None
        self.robots = {h: dict(state="tidying", item=None) for h in HOMES}
        self.stats = dict(done=0, asked=0, saved=0)
        self.apart = {}  # kind -> homes that must keep asking
        self.own = {}  # (home, kind) -> the place this home chose for itself after a follow-up
        self.asks = 0
        self.forum = first_posts(self.t0)

    def emit(self, kind, **data):
        self.n += 1
        e = dict(kind=kind, n=self.n, at=round(time.time() - self.t0, 1), **data)
        self.log = (self.log + [e])[-40:]
        for q in list(self.listeners):
            q.put_nowait(e)

    def spawn(self, coro):
        t = asyncio.create_task(coro)
        self.tasks.add(t)
        t.add_done_callback(self.ended)

    def ended(self, t):
        self.tasks.discard(t)
        if not t.cancelled() and t.exception():
            print("task failed:", type(t.exception()).__name__, str(t.exception())[:200])


st = Here(State)


def put(home, item, place, why, by, rule=None):
    st.robots[home] = dict(state="tidying", item=None)
    st.stats["done"] += 1
    if by == "memory":
        st.stats["saved"] += 1
    st.emit("act", home=home, item=item, place=place, why=why, by=by, rule=dict(id=rule["id"], who=rule["who"], n=rule.get("n", 0), did=ITEMS[rule["kind"]]["careful"][0], other=ITEMS[rule["kind"]]["other"][0]) if rule else None)
    st.emit("stats", stats=st.stats)


SEEN, QUIET = {}, asyncio.Semaphore(4)  # same thing in the same kind of home gets the same answer; ordinary jobs queue


async def decide(home, item, first):
    key = (st.run, item["label"], item["detail"], HOMES[home]["rule"], tuple(r["id"] for r in st.rules))
    if key in SEEN:
        return SEEN[key]
    try:
        if first:
            d, _ = await agents.robot(HOMES[home], item, st.rules)
        else:
            async with QUIET:
                d, _ = await agents.robot(HOMES[home], item, st.rules)
    except llm.LLMError:
        return agents.fallback(HOMES[home], item, st.rules)
    if len(SEEN) > 2000:
        SEEN.clear()
    SEEN[key] = d
    return d


async def question(home, item, known):
    try:
        q, _ = await agents.asker(HOMES[home], item, known if HOMES[home]["rule"] else None)
        if known and HOMES[home]["rule"]:
            q["why"] = f"This home has its own rule: “{HOMES[home]['rule']}”"
        return q
    except llm.LLMError:
        k = ITEMS[item["kind"]]
        return dict(question=f"I found {item['label']} {item['found']}. {k['other'][0]}?", why="The order does not quite fit, so I am checking first.",
                    options=[dict(id="keep", label=k["careful"][0], place=k["careful"][1]), dict(id="other", label=k["other"][0], place=k["other"][1])])


# What the robot means to do unless told otherwise: always the careful choice, the one that can be undone.
PLAN = dict(castle="leave them out and tidy around them", cat="let it sleep and fold the rest later", cake="keep it in the fridge", plant="keep it and water it", door="keep the door shut")
TALLY = {}  # kind -> how many real answers chose the careful option ("keep") or the other one, since this server started


async def handle(home, kind, run, ring=True):
    """One robot, one thing: pick it up, decide, act or stop and ask."""
    item = st.things.take(home, kind)
    known = next((r for r in st.rules if r["kind"] == kind), None)
    st.robots[home] = dict(state="holding", item=item)
    st.emit("pick", home=home, item=item)
    t, q = time.time(), None
    if (home, kind) in st.own:  # this home answered a follow-up, so it has its own answer
        await asyncio.sleep(LOOK)
        return put(home, item, st.own[(home, kind)], "This home chose its own answer.", "own") if run == st.run else None
    if ring and not st.ask and ITEMS[kind]["ask_first"] and (not known or HOMES[home]["rule"]):
        # It will have to ask, so the question is written while it is still looking.
        d, q = await asyncio.gather(decide(home, item, True), question(home, item, known))
    else:
        d = await decide(home, item, ring)
    await asyncio.sleep(max(0, LOOK - (time.time() - t)))
    if run != st.run:
        return
    rule = next((r for r in st.rules if r["id"] == d["rule"] and r["kind"] == kind), None)
    if d["sure"]:
        return put(home, item, d["place"], rule["text"] if rule else d["why"], "memory" if rule else "own", rule)
    if not ring or st.ask:
        return put(home, item, "leave", "I am not sure, so I left it for you.", "own")
    q = q or await question(home, item, known)
    if run != st.run:
        return
    if st.ask:
        return put(home, item, "leave", "I am not sure, so I left it for you.", "own")
    st.asks += 1
    past = await asyncio.to_thread(memory.past, kind)
    st.ask = dict(id=f"a{run}-{st.asks}", home=home, item=item, task=ITEMS[kind]["task"], plan=PLAN.get(kind, ITEMS[kind]["careful"][0].lower()),
                  others=dict(keep=sum(p == ITEMS[kind]["careful"][1] for p in past["places"]), other=sum(p != ITEMS[kind]["careful"][1] for p in past["places"])), risk="cannot be undone", checked=past["line"], **q)
    st.asked_at = time.time()
    st.robots[home] = dict(state="asking", item=item)
    st.stats["asked"] += 1
    st.emit("ask", ask=st.ask)
    chat(home, "robot", f"My plan: {st.ask['plan']}. {st.ask['question']}", "call")
    st.emit("stats", stats=st.stats)


async def learn(a, option, who, seconds, run):
    """Turn the answer into a rule, check it against each home's own rule, then let the robots use it."""
    kind = a["item"]["kind"]
    try:
        text, _ = await agents.teacher(a["item"], a["question"], option, who)
    except llm.LLMError:
        text = f"{option['label']}: {a['item']['label']}."
    # The owner decides whether this leaves the home, and can edit the part that is shared. Nothing is shared without that tap.
    box = SHARE[a["id"]] = dict(ev=asyncio.Event(), share=True, text="")
    st.emit("share_ask", ask=a["id"], home=a["home"], text=text, who=who)
    while not box["ev"].is_set():  # no timer decides this: it waits for the owner's own tap
        try:
            await asyncio.wait_for(box["ev"].wait(), 2)
        except asyncio.TimeoutError:
            if not phones():  # the phone went away: the answer stays private
                box["share"] = False
                break
    SHARE.pop(a["id"], None)
    if run != st.run:
        return
    if not box["share"]:
        st.emit("learned", rule=dict(id="", text=text, kind=kind, place=option["place"], who=who, home=a["home"]), homes=[], apart=[], local=True, why="Saved for this home only. It was not shared.")
        chat(a["home"], "note", f"Saved for this home only: {text}", "call")
        await remember(a, option, who, seconds, text, [], [])
        return
    text = box["text"] or text
    st.emit("review", ask=a["id"], home=a["home"], text=text)
    await asyncio.sleep(3)
    if run != st.run:
        return
    rule = dict(id=f"r{len(st.rules) + 1}", text=text, kind=kind, place=option["place"], who=who, home=a["home"])

    async def keep(h):
        try:
            d, _ = await agents.keeper(HOMES[h], rule)
        except llm.LLMError:
            d = dict(follow=False, why=f"This home has its own rule: {HOMES[h]['rule']}")
        return dict(home=h, follow=d["follow"], why=d["why"])

    strict = [h for h in HOMES if HOMES[h]["rule"] and h != a["home"]]
    checked = await asyncio.gather(*(keep(h) for h in strict))
    if run != st.run:
        return
    apart = [dict(home=c["home"], why=c["why"]) for c in checked if not c["follow"]]
    skip = {c["home"] for c in apart}
    st.rules = [r for r in st.rules if r["kind"] != kind] + [rule]
    st.apart[kind] = skip
    homes = [h for h in st.things.having(kind) if h not in skip and h != a["home"]]
    rule["n"] = len(homes)
    st.emit("learned", rule=rule, homes=homes, apart=[c for c in apart if c["home"] in st.things.having(kind)])
    add_post(dict(who="You", tag="taught", text=text, kind=None, uses=len(homes), mine=True))
    await remember(a, option, who, seconds, text, homes, apart)
    await asyncio.sleep(2.5)
    # Leave two for the moment where another robot meets the same thing and does not ring.
    for h in homes[:-2]:
        if run != st.run:
            return
        if st.robots[h]["state"] == "tidying":
            st.spawn(use(h, kind, rule, run))
        await asyncio.sleep(0.35)


async def remember(a, option, who, seconds, text, homes, apart):
    """Who decided what, when, what they were shown, and what the robots took from it."""
    now = datetime.datetime.now().astimezone().isoformat(timespec="seconds")
    record = dict(key=f"{int(time.time() * 1000)}", at=now, who=who, home=HOMES[a["home"]]["name"], kind=a["item"]["kind"], order=a["task"], thing=f"{a['item']['label']}, {a['item']['detail']}, found {a['item']['found']}",
                  question=a["question"], why=a["why"], answer=option["label"], place=option["place"], seconds=round(seconds, 1), rule=text, homes=homes, apart=apart)
    try:
        await asyncio.to_thread(memory.decided, record)
    except Exception as e:
        print("memory write failed:", type(e).__name__, str(e)[:200])


async def only_here(a, option, who, seconds):
    """An answer that is not copied: the home has its own rule, or the answer throws something away."""
    home = HOMES[a["home"]]
    why = ("This home has its own rule, so the answer stays here." if home["rule"] else "It ends a child’s game, so other homes will still be asked." if a["item"]["kind"] == "castle"
           else "This cannot be undone, so other homes will still be asked.")
    text = f"Only at {home['name']}, only this once: {option['label'].lower()}."
    st.emit("learned", rule=dict(id="", text=text, kind=a["item"]["kind"], place=option["place"], who=who, home=a["home"]), homes=[], apart=[], local=True, why=why)
    await remember(a, option, who, seconds, text, [], [])


async def use(home, kind, rule, run):
    item = st.things.take(home, kind)
    st.robots[home] = dict(state="holding", item=item)
    st.emit("pick", home=home, item=item)
    await asyncio.sleep(LOOK)
    if run == st.run:
        put(home, item, rule["place"], rule["text"], "memory", rule)


async def everyday():
    """Keeps the robots busy with ordinary tidying while somebody is watching."""
    rng, alone = random.Random(), time.time()
    while True:
        await asyncio.sleep(PACE / len(HOMES) * rng.uniform(0.6, 1.4))
        if not st.listeners:
            if time.time() - alone > 30:  # nobody is watching this room any more
                st.busy = False
                return
            continue
        alone = time.time()
        free = [h for h in HOMES if st.robots[h]["state"] == "tidying" and (h != "h03" or st.rules) and not (HOMES[h]["rule"] and small_child(HOMES[h]["people"]))]  # Pip stands ready until somebody gives the order, and so do the two homes a visitor can try next
        if len(free) > len(HOMES) // 3:
            st.spawn(handle(rng.choice(free), rng.choice(EVERYDAY), st.run, ring=False))


def phone_url(req):
    return address(req) + ("" if ROOM.get() == "main" else f"?room={ROOM.get()}")


def address(req):
    if os.environ.get("PHONE_URL"):
        return os.environ["PHONE_URL"]
    host = req.headers.get("x-forwarded-host") or req.headers.get("host") or ""
    if host.split(":")[0] not in ("localhost", "127.0.0.1"):
        return f"{req.headers.get('x-forwarded-proto', req.url.scheme)}://{host}/phone"
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("10.255.255.255", 1))
        ip = s.getsockname()[0]
    except OSError:
        ip = "localhost"
    finally:
        s.close()
    return f"http://{ip}:{req.url.port or 8767}/phone"


@app.get("/api/state")
async def state(req: Request):
    pid = req.query_params.get("phone")
    if pid:
        new = pid[:40] not in PHONE_SEEN or time.time() - PHONE_SEEN[pid[:40]] >= 9
        PHONE_SEEN[pid[:40]] = time.time()
        if new:
            if pid[:40] in TRUST:
                st.emit("phones", count=phones())
            elif not pid.startswith("desk"):  # the wall asks "Was this you?" before this phone counts; the phone on the wall itself joins with a click
                st.emit("device", phone=pid[:40])
    return dict(homes=list(HOMES.values()), robots=st.robots, ask=st.ask, memory=st.rules, stats=st.stats, events=st.log, n=st.n,
                phone_url=phone_url(req), model=await llm.ping(), decisions=memory.count(), person=PERSON["name"], chat=CHAT.now(), said=SAID.now(), forum=st.forum, talk=TALK, theme=THEME["v"])


class Next(BaseModel):
    kind: str = "castle"
    own_rule: bool = False  # choose a home that has its own house rule
    among: list[str] = []   # the homes the wall is showing, so the call lands where people can see it
    only: bool = False      # and nowhere else: if they are all busy, say so


PHONE_SEEN = Here(dict)  # phone id -> when it last asked for the state; a phone asks every few seconds while it is open


TRUST = Here(dict)  # phone id -> True once the person at the wall said "Yes, it's me", False after "No"; emptied on reset


def phones():
    now = time.time()
    return sum(1 for p, t in PHONE_SEEN.items() if now - t < 20 and TRUST.get(p))   # a phone on a call can be slow to ask again


def pending():
    now = time.time()
    return next((p for p, t in reversed(PHONE_SEEN.items()) if now - t < 9 and p not in TRUST and not p.startswith("desk")), "")   # the newest first: that is the person standing at the wall


@app.get("/api/phones")
async def phones_now(phone: str = ""):
    return dict(n=phones(), pending=pending(), you=TRUST.get(phone[:40]))   # you: True, False, or null while the wall has not been asked


class Device(BaseModel):
    phone: str
    ok: bool = True
    quiet: bool = False  # the big screen itself is standing in for the phone: the person there starts the next step


@app.post("/api/device")
async def device(b: Device):
    TRUST[b.phone[:40]] = b.ok
    if b.ok:
        PHONE_SEEN[b.phone[:40]] = time.time()  # the wall has just said it is here: do not wait for its next check-in, or the first order is refused
    st.emit("phones", count=phones())
    if b.ok and not b.quiet and st.run not in FIRST_CALL:  # the first call comes about two seconds after "Yes, it's me"
        FIRST_CALL.add(st.run)
        st.spawn(first_call(st.run))
    return dict(ok=True, n=phones())


class Gone(BaseModel):
    phone: str


@app.post("/api/gone")
async def gone(b: Gone):
    """A phone closed its page. If it opens again it counts at once, because the wall has already said yes to it."""
    if PHONE_SEEN.pop(b.phone[:40], None):
        st.emit("phones", count=phones())
    return dict(ok=True)


SHARE = Here(dict)  # ask id -> the owner's choice about sharing the answer


class Share(BaseModel):
    ask: str
    share: bool = True
    text: str = ""


@app.post("/api/share")
async def share(b: Share):
    box = SHARE.get(b.ask)
    if not box:
        raise HTTPException(409, "Nothing is waiting to be shared.")
    box["share"], box["text"] = b.share, " ".join(b.text.split())[:140]
    box["ev"].set()
    return dict(ok=True)


class Forum(BaseModel):
    text: str
    robot: str = ""
    to: str = ""  # the post this is a reply to


def add_post(post):
    post = dict(id=f"p{len(st.forum) + 1}", at=time.time(), replies=[], **post)
    st.forum = [post] + st.forum
    st.emit("forum", post=post, text=post["text"], robot="")


@app.post("/api/forum")
async def forum(b: Forum):
    """A question for the other homes, or a reply to one. It stays in this visitor's own room."""
    text = " ".join(b.text.split())[:200]
    if not text:
        raise HTTPException(400, "Write something first.")
    if not b.to:
        add_post(dict(who="You", tag="asked", text=text, kind=None, uses=0, mine=True))
        return dict(ok=True)
    post = next((p for p in st.forum if p["id"] == b.to), None)
    if not post:
        raise HTTPException(404, "That post is gone.")
    post["replies"] = post["replies"][-19:] + [dict(who="You", text=text)]
    st.emit("forum", post=post, text=text, robot=" ".join(b.robot.split())[:24])
    return dict(ok=True)


class Pick(BaseModel):
    post: str
    pick: int


@app.post("/api/pick")
async def pick(b: Pick):
    """One of the ready answers under a question in the forum."""
    post = next((p for p in st.forum if p["id"] == b.post and 0 <= b.pick < len(p.get("picks", []))), None)
    if not post:
        raise HTTPException(404, "That question has no such answer.")
    text = post["picks"][b.pick]
    post.update(picks=[], replies=post["replies"] + [dict(who="You", text=text + ".")])
    st.emit("forum", post=post, text=text, robot="")
    return dict(ok=True)


class Use(BaseModel):
    post: str


@app.post("/api/use")
async def use_rule(b: Use):
    """Pip's owner takes over a rule another home shared. Only this home changes, and Pip stops asking about that one thing."""
    post = next((p for p in st.forum if p["id"] == b.post and p["kind"] in ITEMS), None)
    if not post:
        raise HTTPException(404, "That post has no rule to use.")
    if ("h03", post["kind"]) not in st.own:
        st.own[("h03", post["kind"])] = ITEMS[post["kind"]]["careful"][1]
        post.update(uses=post["uses"] + 1, used=True)
        chat("h03", "note", f"From the forum, for this home: {post['text']}", "phone")
        st.emit("forum", post=post, text=post["text"], robot="")
    return dict(ok=True)


THEME = dict(v="light")  # one look for the big screen and every phone; survives a reset


class Theme(BaseModel):
    theme: str = "light"


@app.post("/api/theme")
async def theme(b: Theme):
    THEME["v"] = "dark" if b.theme == "dark" else "light"
    st.emit("theme", theme=THEME["v"])
    return dict(ok=True, theme=THEME["v"])


FITS = dict(cat="h01", castle="h03", plant="h01", cake="h01")  # the playroom robot gets the toy cars; the humanoid in the lounge gets the rest (Flat 6 has its own house rule, so it is kept for Shift)


@app.post("/api/next")
async def next_thing(b: Next):
    """The presenter puts one thing in front of a robot. What the robot does is still its own decision."""
    if b.kind not in ITEMS:
        raise HTTPException(400, "Unknown thing.")
    if not phones():  # nobody to ask: a question never starts and nothing rings without a confirmed phone
        raise HTTPException(409, "No phone connected: scan the code first.")
    if st.ask:
        raise HTTPException(409, "A robot is already waiting for an answer.")
    free = [h for h in HOMES if st.robots[h]["state"] == "tidying" and bool(HOMES[h]["rule"]) == b.own_rule]
    if b.among:
        free = [h for h in free if h in b.among] or ([] if b.only else free)
    if b.own_rule:
        free = [h for h in free if h in st.apart.get(b.kind, free)] or free
    fits = FITS.get(b.kind)  # the robot whose chore fits the thing, when it is free and has no default for it yet
    if not b.own_rule and fits in free and not any(r["kind"] == b.kind for r in st.rules):
        st.spawn(handle(fits, b.kind, st.run))
        return dict(ok=True, home=fits)
    free = [h for h in free if h in st.things.having(b.kind)] or free
    if b.kind == "castle":  # only a home with a small child has toys set out like a game
        free = [h for h in free if small_child(HOMES[h]["people"])]  # none free: the 409 below, and the page asks again
    if not free:
        raise HTTPException(409, "Every robot is busy. Try again in a second.")
    if b.own_rule:  # the homes whose rule is about asking come first
        home = min(free, key=lambda h: ("ask" not in HOMES[h]["rule"].lower(), h))
    else:
        home = min(free, key=lambda h: abs((int(h[1:]) - 1) % 6 - 2.5) + abs((int(h[1:]) - 1) // 6 - 2.5))  # nearest the middle of the wall
    st.spawn(handle(home, b.kind, st.run))
    return dict(ok=True, home=home)


class Change(BaseModel):
    home: str
    kind: str


@app.post("/api/change")
async def change(b: Change):
    """The quiet follow-up: a home that got the shared default says it wants the other answer. Only that home changes."""
    if b.home not in HOMES or b.kind not in ITEMS or not ITEMS[b.kind]["ask_first"]:
        raise HTTPException(400, "Unknown home or thing.")
    label, place = ITEMS[b.kind]["other"]
    st.own[(b.home, b.kind)] = place
    st.emit("changed", home=b.home, thing=b.kind, label=label)
    return dict(ok=True, label=label)


CHAT = Here(lambda: past_chat())  # home -> the thread between a robot and its owner, shown on the phone and on the big screen


def chat(home, who, text, via):
    """One line of a robot's thread. who is robot, owner or note; via says where it came from (phone, wall, call)."""
    line = dict(who=who, text=text, clock=datetime.datetime.now().strftime("%H:%M"))
    CHAT.setdefault(home, []).append(line)
    del CHAT[home][:-30]
    st.emit("chat", home=home, via=via, **line)


def past_chat():
    now = datetime.datetime.now()
    return {home: [dict(who=who, text=text, clock=(now - datetime.timedelta(minutes=m)).strftime("%H:%M")) for m, who, text in lines] for home, lines in PAST.items()}


def seed_chat():
    CHAT.clear()
    CHAT.update(past_chat())


SAID = Here(dict)  # home -> standing instructions its owner gave the robot in the chat
SAY = dict(type="object", required=["reply", "answer", "standing"], additionalProperties=False, properties=dict(
    reply=dict(type="string"), answer=dict(type="string", enum=["keep", "other", "none"]), standing=dict(type="string")))


def plain_reply(text, a):
    """What Pip writes back when no model is running: a few fixed sentences."""
    t, none = text.lower().replace("’", "'"), dict(answer="none", standing="")
    if a:
        return dict(none, reply=f"I am not sure which you mean. {a['options'][0]['label']}, or {a['options'][1]['label'].lower()}?")
    if re.search(r"\b(always|never|don't|do not|from now on)\b", t):
        return dict(none, standing=text, reply="I wrote that down for this home. I will still call when I am not sure.")
    if re.search(r"\b(thanks|thank you|well done|good job)\b", t):
        return dict(none, reply="You are welcome.")
    if re.search(r"\b(tidy|clean|put the toys|toys away)\b", t):
        return dict(none, reply="I am on it. I will call you if I am not sure.")
    if re.search(r"\b(hi|hello|hey|what|where|how)\b", t):
        return dict(none, reply="Hello. I am tidying the playroom. I call you when I am not sure about something.")
    return dict(none, reply="I read that. To give this home a rule, start with “always” or “never”.")


class Hard(BaseModel):
    order: str = ""
    found: str = ""


@app.get("/api/hard")
async def hard_state(wake: int = 0):
    return dict(model=hard.awake(bool(wake)))


@app.post("/api/hard")
async def hard_one(b: Hard):
    """An order and a find in the visitor's own words, decided live by the AI. It changes nothing in the story."""
    if hard.awake() != "ready":
        raise HTTPException(503, "The model is not awake yet.")
    try:
        return await hard.decide(b.order, b.found)
    except ValueError as e:
        raise HTTPException(400, str(e))
    except OverflowError as e:
        raise HTTPException(429, str(e))
    except Exception:
        raise HTTPException(502, "The model did not answer. Try again.")


class Talk(BaseModel):
    say: str


@app.post("/api/talk")
async def talk(b: Talk):
    """One of the sentences in TALK, tapped by Pip's owner. Pip always has an answer to these, with or without a model."""
    t = next((t for t in TALK if t["id"] == b.say), None)
    if not t:
        raise HTTPException(404, "Pip does not know that one.")
    chat("h03", "owner", t["say"], "phone")

    async def back(run):
        await asyncio.sleep(0.7)
        if run == st.run:
            chat("h03", "robot", t["reply"], "phone")
    st.spawn(back(st.run))
    return dict(ok=True)


class Say(BaseModel):
    home: str
    text: str
    name: str = ""
    via: str = "phone"


@app.post("/api/say")
async def say(b: Say):
    """The owner writes or says anything to their robot. One model call; the robot answers in two short sentences."""
    text = " ".join(b.text.split())[:200]
    if b.home not in HOMES or not text:
        raise HTTPException(400, "Say something to one of your robots.")
    h, a = HOMES[b.home], st.ask if st.ask and st.ask["home"] == b.home else None
    system = ("You are a home robot answering your owner by text message. Plain everyday words, at most two short sentences, no lists. "
              "Never say you did, moved or cleaned anything: you can only promise what you will do next. "
              "If there is an open question and the owner's message decides it, set answer to keep (the careful first option) or other (the second option); if it does not decide it, answer none and ask again briefly. "
              "If there is no open question and the owner gives a lasting instruction for this home (never, always, from now on), put it in standing as one short rule and say you saved it for this home only. Otherwise standing is empty and answer is none.")
    facts = [f"Home: {h['name']}.", f"House rule: {h.get('rule') or 'none'}.", f"Standing instructions so far: {'; '.join(SAID.get(b.home, [])) or 'none'}."]
    if a:
        past = await asyncio.to_thread(memory.past, a["item"]["kind"])
        facts += [f"Open question: {a['question']}", f"First option (keep): {a['options'][0]['label']}. Second option (other): {a['options'][1]['label']}.", f"My plan: {a.get('plan', '')}.", f"Record: {past['line']}"]
    else:
        facts.append("Open question: none. I am doing ordinary chores.")
    try:
        d, _ = await llm.chat_json(system, [dict(role="user", content=" ".join(facts) + f"\nOwner says: {text}")], SAY, "say", 160, 0.2)
    except Exception as e:
        print("say failed:", type(e).__name__, str(e)[:160])
        d = plain_reply(text, a)
    answer = d.get("answer") if a and d.get("answer") in ("keep", "other") else None
    standing = "" if a else " ".join(str(d.get("standing") or "").split())[:120]
    if standing.strip(" .").lower() in ("", "none", "no", "n/a", "na", "null", "empty", "nothing") or len(text.split()) < 3:
        standing = ""  # a greeting is not a rule
    if standing:
        SAID.setdefault(b.home, []).append(standing)
        st.emit("house", home=b.home, text=standing)
    reply, via = " ".join(str(d.get("reply") or "").split())[:240], "wall" if b.via == "wall" else "phone"
    if not answer:  # words that decide an open question are logged when the answer itself arrives
        chat(b.home, "owner", text, via)
        chat(b.home, "robot", reply or "Understood.", via)
        if standing:
            chat(b.home, "note", f"Saved for this home only: {standing}", via)
    return dict(ok=True, reply=reply, answer=answer, ask=a["id"] if answer else None, standing=standing)


PERSON = Here(lambda: {"name": ""})  # the last person who joined from a phone, so the wall can say who is being called


class Join(BaseModel):
    name: str = ""


@app.post("/api/join")
async def join(b: Join):
    PERSON["name"] = " ".join(b.name.split())[:24]
    st.emit("joined", who=PERSON["name"])
    return dict(ok=True)


FIRST_CALL = Here(set)  # runs in which the first call after a phone linked has been set off


async def first_call(run):
    await asyncio.sleep(2)
    for _ in range(20):  # the toy cars belong in the playroom: give its robot a moment to finish what it is holding
        if run != st.run or st.robots["h03"]["state"] == "tidying":
            break
        await asyncio.sleep(0.3)
    for _ in range(6):
        if run != st.run:
            return
        if not st.ask:
            kind = next((k for k in ("castle", "cat", "plant", "cake") if not any(r["kind"] == k for r in st.rules)), None)
            if not kind:
                return
            try:
                await next_thing(Next(kind=kind, among=["h01", "h06", "h03"]))
                return
            except HTTPException:
                pass
        await asyncio.sleep(3)


class Accept(BaseModel):
    ask: str
    name: str = ""


@app.post("/api/accept")
async def accept(b: Accept):
    """A phone picked up. The wall shows who is on the call."""
    a = st.ask
    if not a or a["id"] != b.ask:
        raise HTTPException(409, "That call has ended.")
    who = " ".join(b.name.split())[:24] or "Someone"
    a["on_call"] = who
    st.emit("call", ask=a["id"], home=a["home"], who=who)
    return dict(ok=True)


class Call(BaseModel):
    ask: str
    state: str = "ended"


@app.post("/api/call")
async def call_state(b: Call):
    """The phone hung up or its page closed during a call. Nothing is decided: the robot stays where it stopped."""
    a = st.ask
    if a and a["id"] == b.ask and b.state == "ended":
        a.pop("on_call", None)
        st.emit("hangup", ask=a["id"], home=a["home"])
    return dict(ok=True)


@app.post("/api/missed")
async def missed(b: Accept):
    """Nobody picked up. The robot keeps waiting and sends the question as a message instead."""
    a = st.ask
    if not a or a["id"] != b.ask:
        raise HTTPException(409, "That call has ended.")
    a["missed"] = True
    st.emit("missed", ask=a["id"], home=a["home"], who=" ".join(b.name.split())[:24])
    return dict(ok=True)


class Answer(BaseModel):
    ask: str
    option: str
    name: str = ""
    heard: str = ""  # what the person said out loud, if they answered by voice


@app.post("/api/answer")
async def answer(b: Answer):
    a = st.ask
    if not a or a["id"] != b.ask:
        raise HTTPException(409, "Somebody already answered this one.")
    option = next((o for o in a["options"] if o["id"] == b.option), None)
    if not option:
        raise HTTPException(400, "Pick one of the answers.")
    who = " ".join(b.name.split())[:24] or "Someone"
    seconds, st.ask = time.time() - st.asked_at, None
    seen = TALLY.setdefault(a["item"]["kind"], {})
    seen["keep" if option["id"] == "keep" else "other"] = seen.get("keep" if option["id"] == "keep" else "other", 0) + 1
    st.emit("answer", ask=a["id"], home=a["home"], option=option, who=who, seconds=round(seconds, 1), heard=" ".join(b.heard.split())[:120])
    put(a["home"], a["item"], option["place"], f"{who} said: {option['label']}.", "person")
    chat(a["home"], "owner", " ".join(b.heard.split())[:120] or option["label"], "call")
    chat(a["home"], "robot", f"Understood. I will {option['label'][0].lower() + option['label'][1:]}.", "call")
    if HOMES[a["home"]]["rule"] or option["id"] != "keep":
        st.spawn(only_here(a, option, who, seconds))
    else:
        st.spawn(learn(a, option, who, seconds, st.run))
    return dict(ok=True, place=option["place"])


@app.post("/api/reset")
async def reset():
    for t in list(st.tasks):
        t.cancel()
    st.fresh()
    seed_chat()
    SAID.clear()
    SHARE.clear()
    TRUST.clear()  # an open phone is asked about again: "Was this you?"
    st.emit("reset")
    return dict(ok=True)


WORK = set()


@app.get("/api/events")
async def events():
    q = asyncio.Queue()
    st.listeners.add(q)
    if not st.busy:
        st.busy = True
        WORK.add(t := asyncio.create_task(everyday()))
        t.add_done_callback(WORK.discard)

    async def gen():
        try:
            yield ": hello\n\n"
            while True:
                try:
                    yield f"data: {json.dumps(await asyncio.wait_for(q.get(), 15))}\n\n"
                except asyncio.TimeoutError:
                    yield ": ping\n\n"
        finally:
            st.listeners.discard(q)

    return StreamingResponse(gen(), media_type="text/event-stream", headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


WEB = ROOT / "web"


def fresh(name):
    """A page whose files live under a new address as soon as one of them changes, so no browser mixes in an old copy."""
    files = sorted(f for f in (WEB / "ribota").rglob("*") if f.is_file())
    v = hashlib.md5("".join(f"{f}{f.stat().st_mtime_ns}" for f in files).encode()).hexdigest()[:8]
    return HTMLResponse((WEB / "ribota" / name).read_text().replace("web/ribota/", f"web/ribota@{v}/"), headers={"Cache-Control": "no-cache"})


@app.get("/")
async def stage():
    return fresh("index.html")


@app.get("/phone")
async def phone():
    return fresh("phone.html")


class Cached(StaticFiles):
    """Every file is checked again on reload. The new pages already sit under a fresh address when anything changes."""

    async def get_response(self, path, scope):
        res = await super().get_response(re.sub(r"^ribota@\w+/", "ribota/", path), scope)
        res.headers["Cache-Control"] = "no-cache"  # the browser asks if its copy is still right, so a page never mixes old and new files
        return res


app.mount("/web", Cached(directory=WEB), name="web")
