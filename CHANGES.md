# What was new, and when

Ribota started on 12 December 2026 at the Orchestra Hackathon. Some later events ask what was added after they began, so this list follows the times of the commits (UK time). Newest first.

## 22 December
- Fixed: every decision left about 150 MB of database files behind, so a long day of use could fill the disk. The decisions now go to a plain log, and the TuringDB graph is made from it once, when the server starts. It stays at about 120 MB.
- Two lines on the page corrected: what TuringDB does, and that the public page runs without the AI model.

## 21 December, the new look
- **The page has a new look.** One picture fills the screen: Pip, close, in daylight, with one yellow light behind it. The words tell the story in two lines, the last thought in grey and the new one in black. New files: `homes.js`, `hard.js` and `handup/hard.py`. Almost completely rewritten: `film.js` (one WebGL canvas for the light, the film and the dots), `stage.css`, `ribota.css`, `phone.css` and `forum.css`. Partly rewritten: `stage.js`, `index.html` and `handup/server.py`.
- **Kept from before 20 December:** the call, the messages, the forum, the sharing rules between homes, the other agents and the sounds. They were made from 12 to 17 December and only got small changes.
- **Pip turns into dots when it isn't sure**, and yellow rings go out from the car until somebody answers.
- **A new film of Pip**, 901 frames with see-through backgrounds, so the page can move its light behind the robot. The movements are the ones from before. The camera, the light and the red car are new.
- **The 36 homes are drawn in dots.** An answer spreads from your home to the others.
- **Give Pip a hard one:** type any order and anything it finds. A small open AI model decides it live, ordinary code checks it, and a second call writes the question (`handup/hard.py`, `web/ribota/hard.js`).
- Fixed: "Messages" did nothing if it was clicked before the phone had loaded. The question about sharing could be covered by an older line.
- Taken out: the two camera buttons, the old room, the photographs of the other homes.

## 21 December, earlier
- Four new looks tried as still pictures. The daylight one was chosen.

## 20 December, after 17:00
- The page plays the story by itself. The lines from Pip's thoughts follow the car, the ball and its head in the new film, and the phone layout was redone. Committed at 19:56.
- Fixed: Pip's first order was refused if the phone checked in late.
- Fixed: the task card still said "On the phone with you" after hanging up.

## 20 December, before 17:00
- First unfinished version of the page that plays by itself, with Pip's thoughts and the "Built with" strip. Committed at 16:28.

## 19 December and earlier
- 17 December: a task card, Pip can be clicked, quiet music, a rug, better hands and movements in the film.
- 12 to 14 December: the first version, the rebuild, the room, the film, the call, the messages and the sharing between homes.
