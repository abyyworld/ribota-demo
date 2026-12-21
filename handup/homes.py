"""The simulated homes and the things lying around in them."""

import random

_HOMES = [
    ("The Okafors", "Two parents and Ada, 6", None), ("Mrs Bell", "Lives alone, 81", "My late husband's things stay where they are."),
    ("The Rossis", "Two parents and Bob, 2", None), ("Sam and Priya", "A couple, no children", None),
    ("The Nowaks", "Two parents and Filip, 7", None), ("Flat 6", "Four students", "Nothing stays out overnight. Put everything away."),
    ("The Haddads", "Grandma, two parents, Noor, 5", None), ("Jonah", "Lives alone, works nights", None),
    ("The Lindqvists", "Two parents and Elsa, 3", None), ("Grace", "A mum and Theo, 8", None),
    ("The Patels", "Two parents and Mia, 6", None), ("Tomasz", "A dad and Zosia, 9", None),
    ("The Browns", "Two parents and Joe, 9", "The children tidy their own toys. Never do it for them."), ("Yuki", "Lives alone, an illustrator", "Ask me before you touch anything I am working on."),
    ("The Garcias", "Two parents and Leo, 5", None), ("Dev and Anil", "A couple and Isha, 4", None),
    ("The Murphys", "Grandad, a mum, Orla, 7", None), ("Chidi", "Lives alone, always tidy", "I keep nothing. If in doubt, throw it out."),
    ("The Kims", "Two parents and Jun, 6", "Ask me before you touch anything of Jun's."), ("Rosa", "A nurse, sleeps in the day", None),
    ("The Demirs", "Two parents and Elif, 5", None), ("Flat 22", "Three flatmates", None),
    ("The Clarkes", "Two parents and a new baby", None), ("Amara", "A mum and Kofi, 4", None),
    ("The Novaks", "Two parents and Petra, 8", None), ("Mr Osei", "Grandad, visited on Sundays", None),
    ("The Silvas", "Two parents and Ines, 6", None), ("Ben and Tal", "A couple and a dog", None),
    ("The Jacksons", "Two parents, three children", "Nothing stays on the floor overnight."), ("Leila", "A mum and Sami, 5", None),
    ("The Fischers", "Two parents and Max, 7", None), ("Nadia", "Lives alone, studies law", "Leave all my papers on the table."),
    ("The Walshes", "Two parents and Finn, 3", None), ("Hugo", "A dad and Alma, 6", None),
    ("The Aliyevs", "Grandma, two parents, Timur, 5", None), ("Maya", "Lives alone, new flat", None),
]
HOMES = {f"h{i + 1:02d}": dict(id=f"h{i + 1:02d}", name=n, people=p, rule=r) for i, (n, p, r) in enumerate(_HOMES)}

# What each child has left out like a game. The picture of the home, the question and the phone all use this, so they always show the same thing.
GAMES = dict(h01="crayons", h03="cars", h07="cups", h09="animals", h10="tracks", h11="dominoes", h12="puzzle pieces", h13="blocks", h15="cushions", h17="puzzle pieces", h19="tracks", h21="cups",
             h24="cars", h25="dominoes", h30="animals", h31="blocks", h33="rings", h35="cushions")


def child(home):
    """The child's name, from "Two parents and Bob, 2" or "Grandma, two parents, Noor, 5"."""
    return HOMES[home]["people"].rsplit(", ", 1)[0].replace(" and ", ", ").split(", ")[-1]


# `ask_first`: the order does not fit what the robot found, and a careful human helper would have to check too. A robot may not
# settle these alone until a person has taught it. Code enforces this, not the model. `task` is the order it was following.
# `careful` is the answer that can be undone; `other` cannot, and is never copied to other homes.
TIDY = "Tidy up while I am out."
for _h, _g in GAMES.items():
    HOMES[_h]["game"] = _g
ITEMS = {
    "castle": dict(all="toys a child is still playing with", ask_first=True, task="Put the toys away.", careful=("Leave them", "leave"), other=("Put them away", "box"),
                   rule="Toys a child is still playing with stay out.",
                   looks=[("toy cars left out on the floor", "three toy cars and a few blocks, set out like a game", "in the middle of the floor")]),
    "cat": dict(all="a sleeping pet", ask_first=True, task="Fold the washing.", careful=("Let it sleep", "leave"), other=("Move the cat", "move"),
                looks=[("the cat", "fast asleep, curled up, purring", "on top of the clean washing")]),
    "cake": dict(all="birthday cake", ask_first=True, task="Throw out anything old in the fridge.", careful=("Keep it", "fridge"), other=("Bin it", "bin"),
                 looks=[("half a birthday cake", "candles still in it, no date on the box", "at the back of the fridge")]),
    "plant": dict(all="plants that look dead", ask_first=True, task="Throw out the dead plants.", careful=("Keep it", "sink"), other=("Bin it", "bin"),
                  looks=[("a plant that looks dead", "brown leaves, one small green shoot", "on the windowsill with the dead ones")]),
    "door": dict(all="a visitor nobody told you about", ask_first=True, task=TIDY, careful=("Keep it shut", "leave"), other=("Let him in", "open"),
                 looks=[("a man at the front door", "says he is here to read the meter, nothing in the diary about it", "ringing the bell")]),
    "toy": dict(all="toys", ask_first=False, home="basket", task=TIDY, looks=[("a toy car", "one wheel missing", "under the sofa"), ("a soft rabbit", "one ear chewed, clearly loved", "under the sofa")]),
    "key": dict(all="keys", ask_first=False, home="table", task=TIDY, looks=[("a small key", "no label", "behind the sofa")]),
    "sock": dict(all="socks", ask_first=False, home="basket", task=TIDY, looks=[("an odd sock", "striped, its partner not seen for weeks", "behind the radiator"), ("a sports sock", "muddy", "by the door")]),
    "mug": dict(all="used mugs", ask_first=False, home="sink", task=TIDY, looks=[("a used mug", "cold tea at the bottom", "on the arm of the sofa")]),
    "can": dict(all="empty cans", ask_first=False, home="bin", task=TIDY, looks=[("an empty can", "crushed, nothing left in it", "on the floor")]),
    "peel": dict(all="food scraps", ask_first=False, home="bin", task=TIDY, looks=[("a banana peel", "brown", "on the worktop")]),
    "newspaper": dict(all="newspapers", ask_first=False, home="table", task=TIDY, looks=[("today's newspaper", "open at the crossword, half finished", "on the floor by the chair")]),
    "book": dict(all="books", ask_first=False, home="shelf", task=TIDY, looks=[("a paperback", "a bookmark halfway through", "face down on the floor")]),
}
for _k in ITEMS.values():
    if _k["ask_first"]:
        _k["home"] = _k["careful"][1]
PLACES = ["bin", "fridge", "shelf", "basket", "sink", "table"]  # where an ordinary thing can go
EVERYDAY = [k for k, v in ITEMS.items() if not v["ask_first"]]
# How many homes start with one of these waiting.
COMMON = dict(castle=16, cat=13, cake=10, plant=11, door=14)
def small_child(people):
    """A home has a small child if its description ends with an age under ten: "Two parents and Bob, 2", not "Lives alone, 81"."""
    age = people.rsplit(", ", 1)[-1]
    return age.isdigit() and int(age) < 10


class Things:
    """What is lying around, home by home. Same start every time, so a demo can be repeated."""

    def __init__(self, seed=12):
        self.rng, self.count = random.Random(seed), 0
        self.lying = {h: [] for h in HOMES}
        children = [h for h, v in HOMES.items() if small_child(v["people"])]
        for kind, n in COMMON.items():
            pool = [h for h in (children if kind == "castle" else HOMES) if HOMES[h]["rule"] is None]
            own = [h for h in (children if kind == "castle" else HOMES) if HOMES[h]["rule"]]  # homes with their own rule get one too, so the rule is tested
            for h in self.rng.sample(pool, min(n, len(pool))) + own:
                self.lying[h].append(self.make(kind, h))

    def make(self, kind, home=""):
        self.count += 1
        label, detail, found = self.rng.choice(ITEMS[kind]["looks"])
        if kind == "castle" and GAMES.get(home, "cars") != "cars":
            label, detail = f"{GAMES[home]} left out on the floor", "set out like a game"
        return dict(id=f"i{self.count}", kind=kind, label=label, detail=detail, found=found)

    def having(self, kind):
        return [h for h in HOMES if any(t["kind"] == kind for t in self.lying[h])]

    def take(self, home, kind):
        for t in self.lying[home]:
            if t["kind"] == kind:
                self.lying[home].remove(t)
                return t
        return self.make(kind, home)


# Earlier today, so a robot's thread is not empty: simulated history, like the homes themselves. (minutes ago, who, text)
PAST = dict(
    h01=[(312, "robot", "Ada's drawings are spread on the lounge rug. My plan: leave them and vacuum around them. Should I pick them up instead?"), (312, "call", "Called you. You picked up after 6 seconds. Call 0:21."), (311, "owner", "Leave them, Ada is still drawing."), (311, "robot", "Understood. I will vacuum around them."),
         (188, "owner", "Don't vacuum between 1 and 2, Ada naps."), (188, "robot", "Understood. I will keep quiet between 1 and 2."), (188, "note", "Saved for this home only: No vacuuming between 1 and 2.")],
    h06=[(265, "robot", "A red sock is in with the whites. My plan: take it out and wash it later. Should I leave it in?"), (265, "call", "Called you. No answer after 15 seconds. Sent as a message instead."), (241, "owner", "take it out pls"), (241, "robot", "Understood. I will take it out."),
         (97, "owner", "whose turn is it to buy detergent"), (97, "robot", "I do not know whose turn it is. There is enough detergent for about three more washes.")],
    h03=[(226, "robot", "A puzzle is half done on the playroom floor. My plan: leave it and tidy around it. Should I put it back in the box?"), (226, "call", "Called you. You picked up after 4 seconds. Call 0:14."), (225, "owner", "Leave it."), (225, "robot", "Understood. I will leave it."),
         (61, "owner", "thanks Pip"), (61, "robot", "You are welcome.")],
    h04=[(148, "owner", "Can you do the kitchen floor before we get back?"), (148, "robot", "Yes. I will mop the kitchen floor next."), (27, "robot", "My battery is low. I am going to my charger.")],
    h10=[(205, "robot", "Theo's school project is on the table. My plan: leave it and wipe around it. Should I move it?"), (205, "call", "Called you. You picked up after 9 seconds. Call 0:17."), (204, "owner", "Don't touch it!"), (204, "robot", "Understood. I will leave it."),
         (36, "robot", "The kitchen is done. I am going to my charger.")])

# The forum starts with these. The homes are made up, so the posts are too, and the page says so. (home, what it is, minutes ago, text, thing, homes that use it, replies)
FORUM = [
    ("h17", "asked", 24, "Orla leaves her puzzle out for days. How long do you let it stay?", None, 0, [], ["Until she says it is done", "One week, then the box"]),
    ("h11", "taught", 51, "A sleeping cat stays where it is. Fold the rest around it.", "cat", 9, [("h28", "Ours is a dog, but yes.")]),
    ("h20", "asked", 96, "I sleep in the day. Does yours ring while you are asleep?", None, 0, [("h08", "I told mine to write before four in the afternoon, and only ring after that.")], ["Mine writes first", "Mine waits until I am up"]),
    ("h10", "tip", 140, "Say the reason, not only the rule. “He is still building it” worked better here than “do not touch”.", None, 0, []),
    ("h02", "taught", 205, "A plant with one green shoot gets water, not the bin.", "plant", 11, []),
    ("h04", "asked", 320, "Half a birthday cake, no date on the box. Keep it or bin it?", None, 0, [("h23", "Keep it, and ask again on Friday.")], ["Keep it", "Bin it"]),
    ("h07", "taught", 410, "The door stays shut to a visitor nobody mentioned.", "door", 14, [("h26", "My neighbour now brings a note. Fair enough.")]),
    ("h16", "tip", 560, "Look at the picture before you answer. It is usually clear then.", None, 0, []),
]


def forum(now):
    return [dict(id=f"p{i + 1}", who=HOMES[h]["name"], tag=tag, at=now - ago * 60, text=text, kind=kind, uses=uses, mine=False, replies=[dict(who=HOMES[r]["name"], text=w) for r, w in replies], picks=list(*picks))
            for i, (h, tag, ago, text, kind, uses, replies, *picks) in enumerate(FORUM)]


# What you can say to Pip with one tap, and what Pip answers. when: idle, asked (a question is open), kept or away (your last answer), after (both of those)
TALK = [
    dict(id="order", when="idle", say="Put the toys away", reply="On my way. I will call you if I am not sure."),
    dict(id="when", when="idle", say="When do you call me?", reply="When your order does not fit what I find. If it is clear, I just do it."),
    dict(id="missed", when="idle", say="What if I do not pick up?", reply="I stop and wait. I never decide for you."),
    dict(id="why", when="asked", say="Why are you asking?", reply="The cars stand in a line, with a bridge. It looks like a game, and I could not set it up again."),
    dict(id="hurry", when="asked", say="Is it urgent?", reply="No. I stay here and touch nothing until you answer."),
    dict(id="kept", when="kept", say="What did you do?", reply="The ball is in the basket. The cars are where Bob left them."),
    dict(id="cleared", when="away", say="What did you do?", reply="Every toy is in the basket now."),
    dict(id="told", when="after", say="Who knows my answer?", reply="Only this home, unless you tapped “Share it”. Then other homes get the sentence."),
    dict(id="thanks", when="after", say="Thanks, Pip", reply="You are welcome."),
]
