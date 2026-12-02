# Fathom

A daily trivia dive where rare answers win. Plain HTML, CSS and JavaScript: no build step, no install.

- Everyone gets the same 7 prompts each day ("Name a fruit", "Name a country in Africa"), drawn from a bank of 122. No prompt repeats within a cycle.
- 20 seconds and one answer per prompt. No second tries: an answer that doesn't count gets "That's not a thing" and 0 m.
- The rarer your correct answer, the deeper you sink: Shallows 100 m up to The trench 1,000 m. A perfect dive is 7,000 m.
- Results show a dive log chart, your answers with the rarest examples, a logbook (streak, played, average, best) and a countdown to the next dive.
- Past days can be replayed from the archive, and free dive mode gives unlimited random prompts.
- Typos and small variations are forgiven ("platypuss", "the durian", "pancake" for "pancakes").

## Running it

Any static server works:

```bash
python3 -m http.server 8000
# open http://localhost:8000
```

Deploy by uploading the folder as-is to GitHub Pages, Netlify or Vercel.

## Files

- `index.html`: page structure, sea creatures and the bathyscaphe drawings
- `styles.css`: design
- `js/app.js`: screens, timer, depth animation, storage, sharing
- `js/game.js`: scoring, answer matching, daily prompt selection
- `js/prompts.js` to `js/prompts4.js`: the prompt bank, with answers grouped into six rarity tiers
