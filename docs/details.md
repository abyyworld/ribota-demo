# Ribota, the details

The short version is in the [README](../README.md).

## Every button

| On the big screen | |
|---|---|
| Messages | Opens the phone on your messages with Pip. You tap ready sentences: give the order, ask why it calls, or answer its question |
| Forum | What the made-up homes ask and share. You can tap an answer to their questions and take over a rule. An answer you share is posted there too |
| The loudspeaker | Turns off the ringing, the voice and the room sounds |
| The cross on the phone | Puts the phone away: Escape or a click beside it does the same. During a call it hangs up, and it never counts as a yes |
| Give Pip a hard one | Further down, when the server has a model: any order and anything it finds, decided live by the AI |
| Keys | F phone, C forum, M sound, R start again. On the homes screen: 1 another home, 2 a home with its own rule. On your own computer: Q the code for a second phone |

## Two versions

| | Server version | Public version |
|---|---|---|
| Runs on | Your computer (`./run.sh`) | Any host for plain files, free |
| A second, real phone | Yes | No, the phone on the screen only |
| Who writes the question | The agents, or a written question when there is no model | A written question |
| Build | | `.venv/bin/python tools/public.py OUT_DIR` |

The public version runs the same rules inside the visitor's browser (`web/ribota/alone.js`). Nothing you tap is sent anywhere. Once it has loaded, it also works with the wifi off.

## The agents (server version)

Each one is a single model call with a fixed answer shape, and code checks every answer. Without a model, a plain fallback takes over. For the toy cars, the question and the rule are fixed words, so the demo says the same thing every time.

| Agent | Job |
|---|---|
| Robot | Decides what to do with a thing, and whether it is sure. Code stops it settling the hard cases alone |
| Asker | Writes the question for the phone. The two answers are fixed in code |
| Teacher | Turns one answer into a short rule for that kind of thing only |
| Keeper | Checks a shared rule against each home's own rule |

**Give Pip a hard one** is the part where nothing is written beforehand (`handup/hard.py`). The robot agent says what it would do, what could be lost, and whether it is sure. Then code decides. If the model names anything that could be lost, if the action is not what was ordered, or if a word is on a short fixed list (cat, child, visitor, pay, delete and others), the robot has to ask, however sure it feels. The asker agent writes the question. It uses Qwen3 30B A3B in 4 bits, an open model, on one small GPU that sleeps five minutes after the last question. Set `HARD_URL`, `HARD_KEY` and `HARD_MODEL`. Without them the part is not shown.
