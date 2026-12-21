# Jack’s End of Year 2026 Quiz

[**Play the quiz**](https://jacks-2026-quiz-night.forpeople-7145.chatgpt.site)

A family quiz with 20 questions about the year in culture. Everyone plays on their own phone. One host sets the pace, and the answers stay secret until the last question is over.

## Host a game

1. Open the quiz and choose **Host a game**. Keep that tab open as your control screen.
2. Show the QR code or share the invite link. Players can also choose **Join a game** and enter the six-digit room code. Everyone picks a nickname and a character.
3. To compete too, tick **Play along as host** and enter your nickname. Leave it unticked to host only. Select **Start quiz**. Players can change their answer until you advance. Only the last saved choice counts. There’s no timer. Watch the answer count and select **Next question** when you’re ready.
4. On question 10, use the slider to guess the mile time and slow your drag to adjust by hundredths of a second. Guesses within two seconds earn a point. With two or more players, everyone then votes for the player they think is leading. Select **Reveal results** to show the vote counts, followed three seconds later by the actual leader or joint leaders. Predictions earn no points. Continue to question 11 when ready.
5. After question 20, select **Reveal answer 1**. Step through the answers together. Each player sees their own pick alongside the correct answer.
6. Select **Show final scores** to reveal the leaderboard. Question 13 awards one point per athlete in the correct position. All other questions are worth one point each, for a maximum of 24.

Lost your tab? Reopen the room link in the same browser on the same device. Rooms expire after 24 hours.

The earrings question uses a local SVG of the eastern Mediterranean and western Asia, simplified from [Natural Earth’s public-domain 1:50m country outlines](https://www.naturalearthdata.com/downloads/50m-cultural-vectors/50m-admin-0-countries-2/). The country labels and shapes use the same choice indices and scoring as the other questions. No map service or API key is needed.

## Run locally

Use Node.js 24 with npm. From the repository root, run

```sh
npm ci
npm run dev
```

Open [localhost on port 4173](http://127.0.0.1:4173) as the host. Open the same address in a private window to join as a player. Regular tabs share a player identity.

The local server only accepts connections from your computer. Use the live link for a game across phones. Restart the server after edits to rebuild the page. Restarting clears local rooms because the development database runs in memory.

## Change a question

Edit [questions.js](questions.js). Each row contains the category, prompt, correct answer index, four options in display order, the original PDF question number and the photo description.

```js
["Music", "Which instrument has 88 keys?", 1, "Violin", "Piano", "Trumpet", "Flute", 41, "A row of musical instruments"]
```

The index starts at zero, so `1` marks option B. Save the matching photo in `photos/` using the PDF number as its filename (e.g. `41.jpg`). Players see consecutive numbers in playing order. The photo stays with its question if you move a row.

## Test and build

- `node test.js` simulates a host and two players through all questions, answer reveals and final scoring.
- `npm run build` bundles the page, fonts, photos and server code into `dist/server/index.js`.

The live app runs on a Cloudflare Worker with a D1 database bound as `DB`. The [database schema](drizzle/0000_quiz.sql) defines rooms, players and answers. The Worker serves the page and handles multiplayer requests at `/api`.
