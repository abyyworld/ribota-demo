"""The agents. Each is one model call with a fixed answer shape, and code checks every answer.

  robot    one per home: decides what to do with the thing in its hand, or says it is not sure
  asker    turns "not sure" into one short question a person can answer in three seconds
  teacher  turns the person's answer into a rule every robot can use
  keeper   one per home with its own house rule: decides if the new rule may be used there
"""

from foreman import llm

from .homes import ITEMS, PLACES, child, small_child

PLAIN = "Use everyday words a ten year old knows. Be warm and short. Never use exclamation marks."
S, B = dict(type="string"), dict(type="boolean")
WHERE = dict(type="string", enum=PLACES)
MEANING = "bin (thrown away for good), fridge (stuck on the fridge door), shelf, basket (washing and toys), sink (washing up or water), table (left out for the owner)"


def obj(**p):
    return dict(type="object", additionalProperties=False, required=list(p), properties=p)


def describe(home):
    return f"{home['name']}. {home['people']}. House rule: {home['rule'] or 'none'}"


async def ask(system, text, schema, name, tokens=220):
    data, meta = await llm.chat_json(system, [dict(role="user", content=text)], schema, name, tokens, 0.2)
    return data, meta["ms"]


def fallback(home, item, rules):
    """What a robot does when the model cannot be reached: follow a taught rule, else be careful. A home with its own rule always asks."""
    k = ITEMS[item["kind"]]
    if home["rule"] and k["ask_first"]:
        return dict(sure=False, place="table", why="This home has its own rule.", rule="none")
    rule = next((r for r in rules if r["kind"] == item["kind"]), None)
    if rule:
        return dict(sure=True, place=rule["place"], why=rule["text"], rule=rule["id"])
    return dict(sure=not k["ask_first"], place=k["home"], why="This is where it usually goes.", rule="none")


PLAIN_WHY = dict(bin="It is rubbish, so it goes in the bin.", basket="It goes in the basket.", sink="It needs washing up.", table="Left on the table where you will see it.",
                 shelf="Back on the shelf.", fridge="Back in the fridge.")


async def robot(home, item, rules):
    system = (f"You are a home robot carrying out an order from the person who lives there. {PLAIN} You decide alone when it is plain what to do. "
              "You are not sure when following the order to the letter would throw away something that may matter to someone and cannot be got back. "
              "A good human helper would stop and check then, and so do you. The house rule beats everything else.")
    taught = "\n".join(f"- {r['id']}: {r['text']} (taught by {r['who']})" for r in rules) or "- nothing yet"
    text = (f"Home: {describe(home)}\nYour order: {ITEMS[item['kind']]['task']}\nIn your hand: {item['label']}, {item['detail']}. "
            f"It was {item['found']}.\nWhat people have taught all robots:\n{taught}\n\n"
            f"Places: {MEANING}.\nGive: sure (true or false), place (the best one), why (at most 12 words, said by you, starting with a plain fact about the thing), "
            "rule (the id of the taught rule you used, or none).")
    out, ms = await ask(system, text, obj(sure=B, place=WHERE, why=S, rule=dict(type="string", enum=["none"] + [r["id"] for r in rules])), "robot", 160)
    known = next((r for r in rules if r["kind"] == item["kind"]), None)
    if known and not home["rule"]:
        out.update(sure=True, place=known["place"], rule=known["id"])
    elif ITEMS[item["kind"]]["ask_first"]:
        out.update(sure=False, place="table")  # never settle these alone
    else:
        if not out["sure"] or (out["place"] == "bin" and ITEMS[item["kind"]]["home"] != "bin"):
            out["place"] = ITEMS[item["kind"]]["home"]  # plain things go to their usual place, and nothing is binned on a guess
        out["sure"] = True
        out["why"] = PLAIN_WHY.get(out["place"], "It goes back where it belongs.")  # a plain job gets a plain reason
    return out, ms


async def asker(home, item, taught=None):
    """Writes the question. The two answers are fixed in homes.py, so a model cannot invent a risky third one."""
    k = ITEMS[item["kind"]]
    if item["kind"] == "castle":  # a game on the floor: fixed words, with the child's name and the toys this home really has out
        return dict(question=f"{child(home['id']) if small_child(home['people']) else 'Somebody'} may still want to play with these {home.get('game', 'toys')}. Put them away?",
                    why="Your little boy was playing here a moment ago." if home["id"] == "h03" else "They look set out on purpose, not dropped.",
                    options=[dict(id="keep", label=k["careful"][0], place=k["careful"][1]), dict(id="other", label=k["other"][0], place=k["other"][1])]), 0
    system = (f"You speak for a home robot that has stopped in the middle of a job. It was carrying out an order, and the order does not fit what it found. {PLAIN} "
              "Ask the person who gave the order one question they can answer in three seconds. Speak to them as you. Sound careful and clever, never silly.")
    other = (f"\nOther homes were taught by {taught['who']}: {taught['text']} This home has its own rule, so you still ask." if taught else "")
    text = (f"Home: {describe(home)}\nThe order: {k['task']}\nWhat the robot found: {item['label']}, {item['detail']}, {item['found']}.{other}\n"
            f"The two answers the person can give: \"{k['careful'][0]}\" or \"{k['other'][0]}\".\n\n"
            "Give: question (two short sentences, at most 13 words together. The first says what is in the way of the order. The second asks the yes or no "
            f"question that \"{k['other'][0]}\" answers. Like: There are toy cars set out on the floor. Put them away?), "
            "why (at most 16 words: why a careful helper would check before doing this).")
    out, ms = await ask(system, text, obj(question=S, why=S), "asker", 160)
    return dict(question=out["question"], why=out["why"], options=[dict(id="keep", label=k["careful"][0], place=k["careful"][1]),
                                                                  dict(id="other", label=k["other"][0], place=k["other"][1])]), ms


async def teacher(item, question, option, who):
    k = ITEMS[item["kind"]]
    if k.get("rule"):
        return k["rule"], 0
    system = f"You turn one person's answer into a rule for home robots. {PLAIN} The rule covers this kind of thing only, nothing wider."
    text = (f"The order had been: {k['task']}\nThe robot found: {item['label']}, {item['detail']}, {item['found']}.\nIt asked: {question}\n"
            f"{who} answered: {option['label']}.\n\nGive: text (the rule for {k['all']}, at most 13 words, one or two short sentences, starting with Never or Always, "
            "saying what such an order does not mean. Like: Never put away toys a child is still playing with. Tidy around them.)")
    out, ms = await ask(system, text, obj(text=S), "teacher", 90)
    return out["text"], ms


async def keeper(home, rule):
    system = (f"You look after one home's own rule. {PLAIN} A new rule was taught to all robots by someone who does not live here. "
              "Say whether the robot in this home may follow it without asking. If it goes against the house rule, or the house rule says to ask, the answer is no.")
    text = (f"Home: {describe(home)}\nNew rule, taught by {rule['who']}: {rule['text']} (about: {ITEMS[rule['kind']]['all']})\n\n"
            "Give: follow (true or false), why (at most 12 words, starting with: This home).")
    return await ask(system, text, obj(follow=B, why=S), "keeper", 110)
