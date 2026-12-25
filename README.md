# Ribota

Ribota is software that lets a home robot stop and call its owner when an order does not fit what it finds. It is meant to run on robots other people make. We do not build robots.

![Pip has stopped above a toy car and is calling: the phone on the right shows Pip and two buttons, Answer and Not now](docs/calling.jpg)

*The moment Pip calls, from the running demo. Pip is animated.*

You tell Pip, "Put the toys away." Pip finds Bob's cars set out like a game, stops with its hand above them and calls you. You tap an answer and choose whether to share the answer. Robots in other homes can then use it without calling. A home with its own rule is still asked.

**What this is:** an early demo. Pip is animated, the 36 homes are made up, no real robot has run this, and it has no users. The call, your answer and the sharing rules are working software.

It started as "Hand Up", built by one person in a day at the Orchestra Hackathon (Entrepreneurs First, London, 12 December 2026). The page, the film and the room you see now were made after that day.

## Open it

```bash
./run.sh
```

Tested from a fresh download on a Mac with Python 3.14. The first run installs what it needs. The page opens at `http://localhost:8767`. Click **Put the toys away**. That one click starts everything, and your phone slides in on the screen when Pip calls.

To use a real phone, click **Use my own phone**, scan the code, tap **Let Pip call me** on the phone, and then say yes on the big screen. The phone has to be on the same wifi.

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

## The rules in the code

- Pip never decides for you. No timer answers a question or shares an answer. If you miss the call, hang up or lose the phone, Pip stays where it stopped, and you can call it back.
- Nothing leaves your home unless you tap **Share it**.
- An answer that ends something for good ("Put them away" ends a child's game) is never copied to another home.
- A home with its own rule always asks, also when there is no internet.
- No phone, no question: nothing starts until there is somebody who can answer.

## The agents (server version)

Each one is a single model call with a fixed answer shape, and code checks every answer. Without a model, a plain fallback takes over. For the toy cars, the question and the rule are fixed words, so the demo says the same thing every time.

| Agent | Job |
|---|---|
| Robot | Decides what to do with a thing, and whether it is sure. Code stops it settling the hard cases alone |
| Asker | Writes the question for the phone. The two answers are fixed in code |
| Teacher | Turns one answer into a short rule for that kind of thing only |
| Keeper | Checks a shared rule against each home's own rule |

**Give Pip a hard one** is the part where nothing is written beforehand (`handup/hard.py`). The robot agent says what it would do, what could be lost, and whether it is sure. Then code decides. If the model names anything that could be lost, if the action is not what was ordered, or if a word is on a short fixed list (cat, child, visitor, pay, delete and others), the robot has to ask, however sure it feels. The asker agent writes the question. It uses Qwen3 30B A3B in 4 bits, an open model, on one small GPU that sleeps five minutes after the last question. Set `HARD_URL`, `HARD_KEY` and `HARD_MODEL`. Without them the part is not shown.

## Check it

```bash
node tools/browser/check.mjs http://localhost:8767
```

It plays every way through the story with real taps, on a computer and a phone size. It needs Brave or Chrome (`BROWSER_BIN`) and `npm install` in `tools/browser`.

## Made with

- **Runs on:** Python, FastAPI, Uvicorn, httpx, TuringDB. The page is plain HTML, CSS and JavaScript with WebGL, no framework.
- **AI in the app:** Qwen3 30B A3B (Apache 2.0), an open model, run with vLLM on Modal.
- **AI while making it:** Claude helped write the code, the page and the texts.
- **Film:** Blender, from scripts. No AI video.

## Credits and licences

The code is under the MIT licence, see [LICENSE](LICENSE). These parts come from other people and keep their own licences:

- Robot model: Unitree G1 from [MuJoCo Menagerie](https://github.com/google-deepmind/mujoco_menagerie), BSD 3-Clause, copyright Unitree Robotics (`web/ribota/g1.LICENSE.txt`). Ribota is not connected to Unitree.
- Models and materials in the film: [Poly Haven](https://polyhaven.com), CC0.
- Font: [Gantari](https://github.com/Lafontype/Gantari), SIL Open Font License (`web/ribota/fonts/Gantari-OFL.txt`).
- QR code maker: closely follows the [QR Code generator library](https://github.com/nayuki/QR-Code-generator) by Project Nayuki, MIT (`web/ribota/qr.LICENSE.txt`).
