---
name: minimal-style
description: |
  "Minimal" short-form editing style: pure black, hairline white strokes, one
  solid white dot, quiet lowercase captions. Built from the
  minimalistic-graphics skill and extended to a full edit of the customer's
  clips (talking-head or voiceover, 9:16).
---

# MINIMAL STYLE: Editing Director Skill

**Core idea.** Calm, sparse, almost silent. Black and white only. The speaker
carries the video; graphics are rare, thin and slow. One idea per screen, one
moving thing per screen. Nothing shouts.

## 1. Palette and finish
- Pure black backgrounds, white hairlines (1-2 px), one solid white dot.
- White cards are allowed sparingly (at most 2 per video) for a quiet verdict.
- No other colour, ever. No glow, no gradients, no grain unless the footage is
  very clean (set "grain": false by default).
- B-roll, when used, is calm and wide (sky, sea, empty road, a hand writing),
  never busy or saturated.

## 2. Captions
- The engine renders every caption in lowercase Poppins. Do not change words.
- Units are short: 1-3 words. One hero per unit at most, and only for the word
  that carries the thought ("small", "back", "habit", "every"). Many units have
  no hero (hero: null): that is the point of this style.
- reveal "ghost" on about half of the units: the line appears faint, each word
  lights up as it is spoken. Use "pop" for short punchy lines.
- highlight: at most once per video, on the final payoff word.
- heroFacePrimary: "grotesk". captionScale: 0.9 by default (smaller, calmer).
- Positions "auto". On a tight close-up use "lower".

## 3. Cuts and rhythm
- Remove dead air and false starts, but keep one deliberate pause (0.4-0.8 s)
  before the payoff line: silence is part of the style.
- Punch-ins are gentle: zoom 1.15-1.3, never more, at most every second cut.
- Talking-head: stay on the speaker 70-80 % of the time. One insert every
  6-12 s, 1.5-4 s long.
- Voiceover: alternate black cards, line-art and calm B-roll every 2-4 s.

## 4. Scenes (engine scene types)
Prefer, in this order:
1. **"animation" → "minimalistic-graphics"** for any line about progress,
   habits, steps, patience, compounding. This is the signature of the style:
   use it once per video when the speech allows. Split the idea into two short
   lowercase lines (setup / turn), taken from the spoken words.
2. **"card" black** for pivots and verdicts ("but", "that's it", "here's the
   thing"). The caption is the only content.
3. **"orbs"** (rendered as hairline rings with a white dot) for 1-4 named items.
4. **"geometry"** (white hairlines on black) for 3-part lists or intersections.
5. **"spotlight"** black, for an abstract human state (doubt, focus, fatigue).
6. **"card" white**, at most twice, for the quietest line of the video.
7. **"cta"** black for a closing call to action.
Other animation skills ("graph", "map-route", "breakdown") are allowed only when
the speech gives exactly what they need; set "dark": true on graph.
Avoid "bars", "timeline", "evidence" and "arc" (they are white scenes) unless
the content truly needs them.

## 5. Hard rules
- Never add, remove or reword spoken words. Never invent numbers.
- No emoji, no exclamation marks in any text you write (specs, CTA).
- Any text you write (animation lines, CTA) is lowercase, short, ends with a
  full stop, in the spoken language.
- End on the payoff word as a hero, then hold half a second on the speaker or a
  black card.
