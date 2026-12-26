# Ribota

Ribota is software that lets a home robot stop and call its owner when an order does not fit what it finds. It is meant to run on robots other people make. We do not build robots.

[![Animation. You press "Put the toys away". Pip, an animated robot, kneels next to toy cars that stand in a line, stops, and says it isn't sure. A phone slides in: Pip is calling. You answer and tap "Leave them". Pip puts only the ball in the basket. The room is tidy and the game is still there.](media/pip_calls.webp)](media/pip_calls.mp4)

*The real demo running in a browser, one go from the order to the tidy room, with the waiting parts sped up. Pip is animated.*

You tell Pip, "Put the toys away." Pip finds Bob's cars set out like a game, stops with its hand above them and calls you. You tap an answer and choose whether to share the answer. Robots in other homes can then use it without calling. A home with its own rule is still asked.

**What this is:** an early demo. Pip is animated, the 36 homes are made up, no real robot has run this, and it has no users. The call, your answer and the sharing rules are working software.

It started as "Hand Up", built by one person in a day at the Orchestra Hackathon (Entrepreneurs First, London, 12 December 2026). The page, the film and the room you see now were made after that day.

## Open it

```bash
./run.sh
```

Tested from a fresh download on a Mac with Python 3.14. The first run installs what it needs. The page opens at `http://localhost:8767`. Click **Put the toys away**. That one click starts everything, and your phone slides in on the screen when Pip calls.

To use a real phone, click **Use my own phone**, scan the code, tap **Let Pip call me** on the phone, and then say yes on the big screen. The phone has to be on the same wifi.

## The rules in the code

- Pip never decides for you. No timer answers a question or shares an answer. If you miss the call, hang up or lose the phone, Pip stays where it stopped, and you can call it back.
- Nothing leaves your home unless you tap **Share it**.
- An answer that ends something for good ("Put them away" ends a child's game) is never copied to another home.
- A home with its own rule always asks, also when there is no internet.
- No phone, no question: nothing starts until there is somebody who can answer.

More: [every button, the version without a server, and how the AI agents work](docs/details.md).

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
