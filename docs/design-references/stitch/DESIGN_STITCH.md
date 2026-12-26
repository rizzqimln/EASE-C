---
version: alpha
name: Cool Sky Workbook
description: A soft sky-blue graph-paper learning workbook for EASE-C.
colors:
  paper: "#F4F8FB"
  surface: "#FCFDFE"
  surface-variant: "#E8F1F7"
  grid-line: "#D6E6F0"
  border: "#D5E3EC"
  ink: "#1B2A35"
  muted: "#4C6170"
  primary: "#2A6D8C"
  primary-hover: "#205873"
  on-primary: "#FFFFFF"
  secondary: "#4E6A7A"
  tertiary: "#D47A5B"
  accent-text: "#A24C35"
  success: "#2D7359"
  error: "#A8433B"
  primary-tint: "#DDECF4"
  error-tint: "#F8E9E4"
typography:
  headline-display:
    fontFamily: Fraunces
    fontSize: 48px
    fontWeight: 600
    lineHeight: 1.05
    letterSpacing: -0.02em
  headline-lg:
    fontFamily: Fraunces
    fontSize: 40px
    fontWeight: 600
    lineHeight: 1.1
    letterSpacing: -0.01em
  headline-md:
    fontFamily: Fraunces
    fontSize: 30px
    fontWeight: 600
    lineHeight: 1.15
  headline-sm:
    fontFamily: Fraunces
    fontSize: 22px
    fontWeight: 600
    lineHeight: 1.25
  body-lg:
    fontFamily: Atkinson Hyperlegible
    fontSize: 18px
    fontWeight: 400
    lineHeight: 1.65
  body-md:
    fontFamily: Atkinson Hyperlegible
    fontSize: 16px
    fontWeight: 400
    lineHeight: 1.6
  body-sm:
    fontFamily: Atkinson Hyperlegible
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.5
  label-md:
    fontFamily: Atkinson Hyperlegible
    fontSize: 15px
    fontWeight: 700
    lineHeight: 1.2
  label-sm:
    fontFamily: Atkinson Hyperlegible
    fontSize: 13px
    fontWeight: 700
    lineHeight: 1.2
  code-md:
    fontFamily: IBM Plex Mono
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.55
  code-sm:
    fontFamily: IBM Plex Mono
    fontSize: 12px
    fontWeight: 400
    lineHeight: 1.5
  note:
    fontFamily: Fraunces
    fontSize: 17px
    fontWeight: 500
    lineHeight: 1.45
rounded:
  xs: 4px
  sm: 6px
  md: 10px
  lg: 16px
  full: 9999px
spacing:
  xs: 4px
  sm: 8px
  md: 16px
  lg: 24px
  xl: 32px
  2xl: 48px
  3xl: 64px
  4xl: 96px
  gutter: 24px
  margin: 32px
  container: 1120px
  prose: 680px
components:
  page:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
  graph-grid:
    backgroundColor: "{colors.grid-line}"
  divider:
    backgroundColor: "{colors.border}"
  helper-text:
    textColor: "{colors.muted}"
    typography: "{typography.body-sm}"
  margin-note:
    textColor: "{colors.accent-text}"
    typography: "{typography.note}"
    padding: 16px
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.label-md}"
    rounded: "{rounded.md}"
    padding: 12px
    height: 44px
  button-primary-hover:
    backgroundColor: "{colors.primary-hover}"
    textColor: "{colors.on-primary}"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.primary}"
    typography: "{typography.label-md}"
    rounded: "{rounded.md}"
    padding: 12px
    height: 44px
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body-md}"
    rounded: "{rounded.sm}"
    padding: 12px
    height: 44px
  card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: 24px
  code-panel:
    backgroundColor: "{colors.surface-variant}"
    textColor: "{colors.ink}"
    typography: "{typography.code-md}"
    rounded: "{rounded.md}"
    padding: 16px
  choice-selected:
    backgroundColor: "{colors.primary-tint}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: 16px
  feedback-success:
    backgroundColor: "{colors.primary-tint}"
    textColor: "{colors.success}"
    rounded: "{rounded.md}"
    padding: 16px
  feedback-error:
    backgroundColor: "{colors.error-tint}"
    textColor: "{colors.error}"
    rounded: "{rounded.md}"
    padding: 16px
---

# Cool Sky Workbook (Stitch Reference Companion)

> **Status:** Visual-reference companion to root [DESIGN.md](../../../DESIGN.md). `DESIGN.md` and `apps/web` are the implementation source of truth. The screenshots and HTML exports in `ease_c_landing_page/` and `ease_c_lesson_player/` are early Stitch explorations only.

## Overview

Cool Sky Workbook is the visual direction for EASE-C, a free browser-based C learning site for students and working adults aged 17 to 35. The audience often expects C to be hard and may have stopped learning before. The interface should feel calm, softly optimistic, and patient: a good tutor's graph-paper notebook, not a terminal, a corporate SaaS dashboard, or a children's app.

**Design Read:** A free C-learning site for nervous beginners, in a cool sky graph-paper notebook style, dial ENERGY 2 / RHYTHM 2 / MOTION 1.

The light theme is intentional. The pale sky paper is the brand surface and supports long reading sessions in classrooms and at home. The interface is flat and calm, with soft tonal layers, clear typography, and one warm apricot accent so the blue palette never feels cold or sterile.

**Identity motif:** graph-paper margin notes. The page background is a faint sky-blue graph grid. Key hints, tips, and annotations appear as short italic Fraunces margin notes in `accent-text`, like notes written by a patient tutor. Code is shown on paper panels, never in a fake terminal window.

**Grid purpose:** the grid is graph paper, not a tech background. It reinforces the study-audience identity and gives pointer and array diagrams a simple alignment cue. Keep it faint: 1px `grid-line` rules every 24px on both axes over `paper`. The grid may show in the hero, section margins, and diagram bands. Long lesson copy, code editors, forms, and feedback panels always sit on solid `surface` panels so grid lines never run behind text or code. No dot grid, glowing lines, or grid on buttons and cards.

Every design decision must be specific to EASE-C. If the wordmark were swapped for another product name, the workbook layout, soft sky palette, and annotation motif should still make the screen feel like EASE-C.

## Colors

The active palette uses cool sky neutral surfaces, one blue primary, one slate secondary, and one warm apricot accent. Warm accent color is limited to active step markers, margin notes, underlines, and small emphasis. Never use it as a page background wash.

- **Paper (#F4F8FB):** page background under the faint graph grid. This is the neutral base, not pure white.
- **Surface (#FCFDFE):** solid panels for lessons, forms, dialogs, and cards where text and code must stay readable.
- **Surface variant (#E8F1F7):** code output, quiet section strips, hover surfaces, and inactive controls.
- **Grid line (#D6E6F0):** decorative graph-paper rules only. Never use it for text or meaningful borders.
- **Border (#D5E3EC):** 1px decorative panel, card, and default input hairlines (1.29:1 on surface; interactive focus, selected, and error boundaries use `primary` 5.63:1 or `error` 5.84:1 to meet non-text contrast).
- **Ink (#1B2A35):** primary text and headings. Contrast on paper is 13.76:1 (14.43:1 on surface, 12.16:1 on primary tint).
- **Muted (#4C6170):** secondary text, metadata, and helper labels. Contrast on paper is 6.05:1 (6.34:1 on surface, 5.35:1 on primary tint, 5.65:1 on surface variant).
- **Primary (#2A6D8C):** primary buttons, links, active states, and focus rings. White text on primary passes at 5.73:1; primary on surface is 5.63:1 and on primary tint is 4.74:1.
- **Primary hover (#205873):** hover and pressed states for primary controls.
- **On primary (#FFFFFF):** text and icons on primary fills.
- **Secondary (#4E6A7A):** quiet labels, secondary UI, and supporting navigation. White text on secondary passes at 5.73:1.
- **Tertiary (#D47A5B):** soft apricot accent for active step underlines, margin-note top rules, and small emphasis (3.06:1 on surface). Do not place body text or white text on it.
- **Accent text (#A24C35):** darker apricot for margin notes and accent labels. Contrast on paper is 5.43:1 (5.69:1 on surface).
- **Success (#2D7359):** passed checks and positive feedback. Contrast on paper is 5.30:1 (4.69:1 on primary tint).
- **Error (#A8433B):** failed checks, validation errors, and destructive guidance. Contrast on paper is 5.57:1 (5.84:1 on surface, 5.03:1 on error tint).
- **Primary tint (#DDECF4):** selected choices, success feedback backgrounds, and soft active washes.
- **Error tint (#F8E9E4):** error feedback backgrounds.

Do not add blue-purple gradients, glassmorphism, glow, neon colors, rainbow accents, or full-page colored washes. Flat color with clear tonal layers is the system.

## Typography

The type pair is deliberately bookish and readable, not terminal-themed.

- **Fraunces (600) for headings and display:** a soft editorial serif gives the site a patient tutor's voice. Use it for page titles, lesson section titles, and the EASE-C text wordmark. Never use it for body paragraphs.
- **Atkinson Hyperlegible (400 and 700) for body and labels:** designed for reading clarity and low-vision accessibility. Use it for lesson copy, questions, buttons, forms, navigation, and feedback. Body text is never smaller than 14px, and lesson copy uses `body-lg` or `body-md`.
- **IBM Plex Mono (400) for code:** clear code glyphs with a humanist tone. Use it for editor text, code snippets, output, and compiler messages. Code is never larger than the lesson body text in visual weight.
- **Fraunces Italic (500) for margin notes:** use the `note` scale and italic style for hints and tutor-like annotations in `accent-text`. Do not use italic for errors or long instructions.

Use the tokens in the front matter for all sizes. On mobile, scale display and headline sizes down so the largest heading stays at or below 32px at 360px width. Line length for lesson copy is capped near 68 characters. Do not use uppercase labels with wide letter spacing, large monospace headings, or more than two weights in one component.

## Layout

The layout is an editorial workbook, not a dashboard template.

- **Grid:** 8px base unit with spacing tokens from 4px to 96px. Maximum content width is 1120px. Lesson prose is capped at 680px for readability. Page margins are 32px on desktop and 16px on mobile.
- **Landing page:** sections follow the story of learning C, not a stock template. Start with a clear hero and a real first C program shown on a paper code panel. Then show what C is, how a lesson works (explicitly noting that the optional Review warm-up starts in Lesson 2), the live 5-module, 15-lesson course outline from `/api/course` (including Lesson 1's actual title and summary in the "Start here" banner), and the free-account promise. Vary section composition: a text-led intro, a code-and-output paper panel, a quiet method strip, and a simple course list. Do not add testimonials, fake statistics, pricing, FAQ, a bento grid, or a logo bar.
- **Lesson player:** one guided page. The top area shows the course outline trigger, lesson title, and progress step rail. On desktop, use a reading column and a solid practice workbench for the editor, Run and Check buttons, hints, and feedback. On mobile, stack the reading and practice panels in one column with the editor immediately after the task prompt. The workbench may be sticky on desktop only. The grid stays behind the panels. Protected lessons shown to guests use a distinct heading ("This lesson is part of the free course") above the required body copy ("Create a free account to save your progress and keep learning.") so the heading and body never repeat verbatim.
- **Dashboard:** the focal point is one large "Continue learning" panel with the next lesson and a primary action. Below it is a simple finished-lesson list and progress summary. Never use a row of four stat cards. Show an honest empty state when the learner has no completed lessons.
- **Account pages:** align one solid `surface` panel over the graph-paper background. Keep forms narrow, labeled, and calm. Do not add social login buttons, upgrade copy, or payment fields.
- **Mobile:** design from 360px width up. No horizontal overflow, clipped cards, or colliding text. All controls have a minimum 44px touch target. At widths below 900px, all two-column layouts collapse to one column.

## Elevation & Depth

Depth comes from tonal layers and 1px borders, not from floating cards.

- Page: `paper` with the faint `grid-line` graph.
- Panels and cards: `surface` with a 1px `border`, no shadow.
- Output, quiet strips, and inactive controls: `surface-variant`.
- Elevation is reserved for the sticky practice workbench on desktop, an open dropdown, or a dialog: a single soft shadow `0 8px 24px rgba(27, 42, 53, 0.08)`.
- Focus is a 3px `primary` outline with a 2px offset. Never use glow as decoration.
- Do not apply shadows to every card, button, or input.

## Shapes

Use a small radius scale tied to element role. Avoid pill-shaped everything.

- `xs` 4px: small status labels and compact inline tags.
- `sm` 6px: inputs, selects, inline code, and compact controls.
- `md` 10px: buttons, choice rows, code panels, and feedback panels.
- `lg` 16px: lesson panels, dashboard panels, and larger cards.
- `full`: only circular step markers and radio controls.

Cards and panels use 1px borders, not floating shadow boxes. Do not add colored left stripes as decoration. An active step is marked by shape, label, and color together.

## Components

- **Wordmark:** use the product name "EASE-C" in Fraunces 600. Do not generate a logo, mascot, or profile imagery without confirmation. If an image is needed, use an honest placeholder rather than a finished-looking invented asset.
- **Navigation:** a quiet top bar on `surface` and a matching footer. Guest header links are limited to real destinations: "Log in", "Create account", and "Try the first lesson" (omitted when the guest is already inside Lesson 1). Member header shows the email (on large screens), "Dashboard", and "Log out". Guest footer links to "Try the first lesson", "Create account", and "Log in"; member footer shows "Dashboard" and "Course outline" (`/#course-outline`) instead of sign-up prompts. Current route links carry `aria-current="page"`. Keep the mobile menu as a real button with a 44px target, accessible label, and Escape close behavior. Never show links to pages that do not exist.
- **Interaction affordances:** enabled buttons, summaries, labeled form labels, selects, and `[role="button"]` elements set `cursor: pointer` in the base layer; disabled controls set `cursor: not-allowed`.
- **Primary button:** `primary` fill, `on-primary` text, `md` radius, 44px minimum height, 12px vertical and 18px horizontal padding. Use specific labels such as "Try the first lesson", "Create free account", "Check code", and "Run code". Hover uses `primary-hover`; active state shifts 1px down without bounce. Disabled state uses `surface-variant` with `muted` text and `cursor: not-allowed`. Do not use generic "Get Started" or "Learn More" labels, arrows, or emoji.
- **Secondary button:** `surface` fill, 1px `border`, `primary` text, same height and radius. Use it for supporting actions such as "Run code" or "Show hint". Hover uses `surface-variant`; focus uses the primary ring.
- **Inputs and forms:** visible labels above fields, `surface` fill, 1px `border`, `sm` radius, 12px padding, 44px minimum height. Focus uses the primary ring. Error states use `error` text plus a 1px `error` border and helper text, never color alone. Help text uses `muted` at 14px or larger.
- **Code editor and output:** light paper code panels. Editor background is `surface` with a 1px `border`; static snippets and output use `surface-variant`. Use `IBM Plex Mono` at `code-md`, with generous line height. Do not add a dark terminal theme, traffic-light dots, blinking cursors, or fake typing animation. Compiler errors appear as readable text in the output area, never as a toast that disappears.
- **Step rail:** Lesson 1 displays the three required steps in order: `1 Predict`, `2 Apply`, `3 Explain`. From Lesson 2 onward, the optional Review warm-up sits first at the left with marker `W` and label `Review (Warm-up)`, followed by `1 Predict`, `2 Apply`, `3 Explain`, so opening a lesson starts at the leftmost item and required step numbers never shift. Connect markers with a quiet line. Active step uses `primary` fill with `on-primary` text and a short `tertiary` underline beneath the label. Completed steps use a clear check mark plus screen-reader status text. Never rely on color alone.
- **Choice rows:** full-width rows with a radio control and text, 44px minimum height, `surface` background and 1px `border`. Hover uses `surface-variant`; selected uses `primary-tint`, a 2px `primary` border, and a visible radio mark. Feedback appears directly below the choice group, with a short explanation for each wrong option.
- **Feedback panels:** success uses `primary-tint` background and `success` text; failure uses `error-tint` background and `error` text. Include a short heading, a plain-language explanation, and the raw compiler output when relevant. Sample test failures show input, expected output, and actual output in monospace inside the feedback panel; the output box below keeps raw compiler output on compile errors and a short pointer on wrong-output checks so failure details are never duplicated verbatim. Hidden tests show only pass or fail. Keep the learner's code in place.
- **Hints and margin notes:** use the margin-note motif. Notes use block layout (`display: block`) with italic Fraunces in `accent-text`. Standalone notes and escalating hints carry a single bottom `tertiary` rule beneath the paragraph; notes inside `.margin-note` omit the bottom rule because the card's 48px top `tertiary` bar is already the accent cue. Never apply `border-bottom` to an `inline` multi-line note, which slices lines across wrapped text. Escalating hints reveal one at a time and never reveal a full solution.
- **Course outline and cards:** cards are only for grouping a lesson or a course module. Vary weight: the current lesson or next lesson is larger than the rest; the course outline is a simple list rather than a grid of identical cards. Never use a row of identical feature cards with icons.
- **Progress:** show only real saved progress. Members see completed lesson count and the next lesson from real data. Guests see an invitation to create a free account after completing the first lesson, without pretending progress is saved. Do not invent completion percentages or streak pressure.
- **Empty, loading, and error states:** every data view needs them. Loading shows a quiet status message such as "Loading lesson..." in reserved space, not a fake skeleton screenshot. Empty states name the cause and the next action, for example "No lessons completed yet. Start lesson 1." Errors name what failed and give a retry action. Runner limit messages explain that saved progress is safe and never offer an upgrade.
- **Motion:** MOTION 1. Use 150 to 200ms transitions on hover, press, focus, and a single gentle step-pass confirmation. No scroll reveals, parallax, floating elements, endless pulses, bouncing, or confetti. Page transitions are instant. Respect `prefers-reduced-motion: reduce`.
- **Theme:** the MVP ships light only because the pale sky graph-paper surface is the product identity and the lessons are reading-first. If dark mode is added later, design a separate cool night-paper palette with its own tokens rather than inverting these values.

## Do's and Don'ts

- Do keep the graph grid faint and purely decorative. Never put grid lines behind code, long lesson text, or form labels.
- Do use `surface` panels for content and let the grid show in the page background, hero margins, and diagram areas.
- Do use soft sky color through surfaces and tonal layers, not through colored glow or gradients.
- Do keep the apricot accent rare: active step markers, margin notes, and small emphasis only.
- Do use real lesson content or clearly labeled placeholders such as `[REAL LESSON SAMPLE]` and `[REAL DATA]`.
- Do keep every control keyboard operable with visible labels, accessible names, 44px touch targets, and hover, active, disabled, and focus states.
- Do write friendly, plain copy. Match the PRD labels: "Try the first lesson", "Create free account", "Run code", "Check code", "Log in", and "Log out".
- Do show saved progress only when it exists, and keep the learner's code after a failed check.
- Don't use blue-purple gradients, glassmorphism, glow, neon, dark-terminal styling, bento grids, fake terminal windows, or decorative status dots.
- Don't use emoji, mascots, generic AI icons, decorative arrows on every button, or a generated logo without confirmation.
- Don't make every button, card, and input pill-shaped. Radius must follow the shape scale.
- Don't use light grey text on light surfaces. Keep text at WCAG AA or better.
- Don't add pricing pages, upgrade prompts, payment fields, fake testimonials, fake statistics, generic FAQs, or links to pages that do not exist.
- Don't add decorative animation loops or values that were not measured.
- Don't invent filler data such as fake names, fake progress, or fake community posts. Empty states are better than invented content.

## Stitch Reference vs Shipped App

Do not copy the older Stitch mockups verbatim. The table below documents where `apps/web` and `DESIGN.md` intentionally diverge from `ease_c_landing_page/screen.png` and `ease_c_lesson_player/screen.png`:

| Area | Stitch reference PNG / HTML | Shipped MVP (`apps/web` + `DESIGN.md`) |
|---|---|---|
| Em dashes | Headings and eyebrows used `—` | Removed everywhere per antislop R-02; use `:`, `,`, or `-` |
| Course outline | 3-column list including `struct` and File I/O | Live 5-module, 15-lesson course from `/api/course` ending at pointers; `struct` and files are deferred |
| Lesson 1 banner copy | Hardcoded mention of fixing compiler errors | Loaded from `/api/course` (Lesson 2 covers compiler messages) |
| Landing method note | Claimed every lesson has the same four parts | Clarifies that Predict, Apply, and Explain are required and Review warm-up starts in Lesson 2 |
| Lesson player step rail | `1 Predict`, `2 Apply`, `3 Explain`, `4 Review (Warm-up)` | Lesson 1 shows `1 Predict`, `2 Apply`, `3 Explain`; Lessons 2 to 15 place optional `W Review (Warm-up)` first so opening a lesson starts on the left and step numbers never shift |
| Workbench toolbar | Includes mock `Preview compiler error` button | Removed; only real `Reset code`, `Run code`, and `Check code` actions exist |
| Check failure output | Repeated mismatch details or showed sample-only state | `#workbench-feedback` shows input, expected, and actual output for sample failures; `#output-box` keeps raw compiler output on compile errors and a short pointer on wrong output |
| Margin note underline | Inline `border-bottom` sliced every wrapped line | `.note` is `block` with one bottom rule; notes inside `.margin-note` rely solely on the top 48px `tertiary` rule |
| Header and footer auth | Always showed guest links and repeated `Try the first lesson` inside Lesson 1 | Header omits duplicate `Try the first lesson` inside Lesson 1; signed-in members see `Dashboard` + `Log out` (header) and `Dashboard` + `Course outline` (footer); active nav links carry `aria-current="page"` |
| Protected lesson gate | Not shown in Stitch export | Heading reads "This lesson is part of the free course" above the verbatim PRD body line "Create a free account to save your progress and keep learning." |
| Cursor affordances | Relied on browser defaults after Tailwind reset | Base layer sets `cursor: pointer` on enabled controls and `cursor: not-allowed` on disabled controls |

## Stitch Prompt Notes

Use root `DESIGN.md` as the visual source of truth for any new screen exploration. Name the screen, its main user action, its required states, and the EASE-C copy. For example: "Use DESIGN.md to design the EASE-C lesson player for a lesson with the optional W Review warm-up followed by 1 Predict, 2 Apply, and 3 Explain, a light paper code editor, Run code and Check code buttons, and a sample wrong-output feedback state. Keep the apricot accent only on the active step underline, margin-note top rule, and hint underlines. Do not add em dashes, mock preview buttons, a dark terminal, or pricing copy."

When a screen needs content that does not exist yet, ask for an explicit placeholder and keep it visibly labeled. Do not let Stitch invent testimonials, statistics, extra curriculum modules, or finished brand assets.
