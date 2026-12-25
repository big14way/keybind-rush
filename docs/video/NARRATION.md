# Keybind Rush demo: narration

| Scene | Starts | Words | Narration |
|---|---|---|---|
| s1 | 0:00 | 31 | Keybind Rush is a sixty-second game for an event booth. A visitor walks up, presses any key, types a callsign, and has one minute to press real JetBrains shortcuts from memory. |
| s2 | 0:11 | 38 | The first prompt comes with its keys already lit, so nobody needs a tutorial. From then on, an action appears and you press its shortcut. The small editor beside it shows what that shortcut does in the IDE. |
| s3 | 0:24 | 59 | Stuck? After two seconds the keys light up, and the answer still scores, only less. A wrong key costs one of three lives. Every prompt is read from JetBrains' own keymap files, and an answer goes by the letter printed on the key, as it does in the IDE, so the game is not tied to a US keyboard. |
| s4 | 0:43 | 37 | When time is up you get a score, a title, and the three shortcuts your hands were slowest on. Staff can put up a score to beat, and the result says how far you were from it. |
| s5 | 0:53 | 22 | Press space and those three come back, once each, with no clock. The game counts how many you now know from memory. |
| s6 | 1:01 | 31 | A QR code puts the same three on your phone, as a card to keep. A button there opens them again for practice, by tap. The card stores nothing about you. |
| s7 | 1:10 | 35 | For the booth, a second screen shows today's board, who is playing now, and the shortcut today's visitors knew least. It runs inside the browser: no server, and no Wi-Fi once the page has loaded. |
| s8 | 1:23 | 46 | Staff get one page: pick the deck, keep a round to two-key shortcuts for a general crowd, download the day's scores, close the board, and block names they don't want on a public screen. A second deck swaps shortcuts for ability combos, for a fan event. |
| s9 | 1:38 | 63 | It was built in WebStorm. Junie, JetBrains' coding agent, wrote twenty bounded pieces of it, from rules in the round engine to the keyboard layouts. Every prompt is logged word for word in the repo, and since the seventh, each change was read in Air's Code Review, shown here, before it was committed. The rest of the code was written with Claude Code. |
| s10 | 2:01 | 45 | On GitHub's machines, a script played it at real speed, with real key presses, for two hours: one hundred and three rounds, and no errors. Its builder has played it on a Mac and an iPhone. It has not been to a real event yet. |
| end | 2:14 | 32 | Keybind Rush. Built solo by Godswill Idolor, in Nigeria. It is open source, and it runs from one link. Put it on a booth laptop, and see which shortcuts your visitors know. |

439 words, 2 minutes 28 seconds. Voice: Microsoft Edge neural voice (en-US-AndrewMultilingualNeural), no music.

All footage is the real game played by a script (`record.mjs`); the WebStorm scene is three views of two stills of the IDE window, one taken with Air's Code Review open on task 18 and one after the tests of task 20 were run.
