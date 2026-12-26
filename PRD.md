# EASE-C Product Requirements Document

Status: Draft v0.4
Date: 26 December 2026

## 1. Summary

EASE-C is a free, browser-based website for learning C. It is built for students and working adults who expect C to be hard.

The first release is one guided course that starts with a first program and ends with introductory pointers. Learners read a short lesson, predict what code will do, edit and run a real C program, and explain why it works. A guest can try the first lesson. A free account saves progress and opens the full course.

## 2. Problem

- C courses often introduce syntax, memory, and tooling faster than a beginner can absorb.
- Compiler and setup problems stop people before they write their first working program.
- Compiler errors are written for people who already understand C.
- Long reading sections with little practice feel boring and passive.
- Students need a supplement to a course that moves too fast. Working adults need lessons that fit into short, irregular study sessions.
- Fear of C keeps people from starting. They need an early experience of writing, predicting, and explaining real C.

## 3. Competitive context

This is an informal founder review, not formal user research.

| Observation | Product implication |
|---|---|
| freeCodeCamp is free, but the experience felt boring and passive. | Every lesson must include hands-on code and feedback. No reading-only lessons. Lessons stay short and vary the code task. |
| Other C learning sites reviewed block core lessons behind paywalls. | No paid tier. All 15 lessons, exercises, and checks are free for a signed-in member. Guest limits are not a paywall. |

## 4. Target user

Primary audience: people aged 17 to 35, including students in an introductory programming course and working adults learning C for study, career change, or upskilling.

They have little or no C experience. They can read English and use a web browser. They may have tried C before and stopped.

Not a fit for this release: experienced C programmers, competitive programmers, and people learning embedded systems or systems programming in depth.

## 5. Goals and non-goals

Goals for the MVP:

- A visitor can read, predict, edit, and run C in the first lesson without creating an account or installing anything.
- A new member can pass a first code task and see that progress saved.
- A member can complete a 15-lesson course covering C fundamentals through introductory pointers.
- A returning member can continue from their saved progress on any device.
- A member completes a lesson by demonstrating understanding through prediction, working code, and explanation.
- All learning content, exercises, and checks are free.

Not in the MVP: paid tiers, subscriptions, pricing pages, upgrade prompts, certificates, payments, community features, an AI tutor, a content management system, extra languages, a mobile app, advanced C topics, proctoring, timers, paste blocking, and AI-use detection.

## 6. Product principles

- C is learnable, not easy. Keep the difficulty honest and break it into small steps.
- Free to learn. Learners never pay for lessons, exercises, or checks. Accounts are free and require no payment details.
- Understanding before completion. Passing output tests alone does not complete a lesson.
- Explain before naming. Introduce syntax and jargon after the reader sees the problem it solves.
- Make errors usable. A failed check explains what happened in plain words and still shows the compiler output.
- Design for short sessions. Each lesson takes about 5 to 10 minutes, saves progress, and can be resumed later.
- Code in every lesson. No lesson is reading-only.

## 7. Learning design

A lesson is complete only when the learner can predict, write, and explain the behavior.

Every lesson uses the same five-part pattern:

1. Idea and worked example. The lesson introduces one idea and one example. Loop lessons include a trace table. Pointer lessons include address and value diagrams. At least one question uses the diagram.
2. Predict. The learner answers one quick question about what the example will do before it runs. The answer is revealed with a short explanation. Wrong answers can be retried.
3. Apply. The learner edits code to solve a changed version of the worked example. "Check" runs several server-side inputs, including unseen ones, so a hardcoded `printf` answer fails.
4. Explain. After the code passes, the learner answers one question about why it works or what changes if something is changed. Wrong answers get targeted feedback.
5. Review. From lesson 2 onward, the lesson opens with one warm-up question from an earlier lesson. A wrong answer links back to that lesson but does not block progress.

Completion requires steps 2, 3, and 4 to be correct. Learners can retry any question. Questions are untimed and show no grade.

Content rules:

- Never ask the learner to retype or paste the worked example. The code task changes the problem.
- Every module includes at least one fix-the-bug task and one task that reuses an idea from an earlier module.
- Loop lessons use trace tables. Pointer lessons use address and value diagrams.
- Common misconceptions appear as wrong-answer options with specific feedback, such as `=` versus `==`, array indexes starting at 0, and assigning a pointer versus changing the value it points to.
- Hints escalate from a question to a concrete nudge. Hints never paste the exercise solution.
- Code checks use multiple inputs, including unseen ones.
- The site does not block paste, use timers, or try to detect AI use. Those checks are easy to bypass and hurt accessibility. The lesson design makes copying alone insufficient to complete a lesson.

## 8. User flow

1. A visitor lands on the landing page and sees what C is, who the course is for, how a lesson works, what a free account adds, and the course outline.
2. The visitor opens the first lesson as a guest. They can complete its predict, apply, and explain steps and run code within the guest limit.
3. When a guest opens another lesson or reaches the daily run limit, the site asks them to create a free account.
4. The user registers with email and password, verifies their email with a six-digit code, and is signed in. They return to the lesson they were trying to open.
5. A signed-in user works through lessons in any order. Passing the required checks saves completion for that lesson.
6. A returning user logs in and lands on a dashboard with a "Continue learning" action and their progress.

## 9. Access rules

| Capability | Guest | Verified member |
|---|---|---|
| Landing page and course outline | Yes | Yes |
| First lesson, including predict, apply, and explain steps | Yes | Yes |
| Other lessons | Prompt to create a free account | Yes |
| Runner runs | 20 per day | 60 per day, fair use |
| Saved lesson completion | No | Yes |
| Dashboard | No | Yes |

- Only "Run" and "Check" call the code runner and count toward the daily run cap. One "Run" uses one runner run. One "Check" uses at most one runner run per test case; checks stop after the first failing test to save runs. Limits reset at 00:00 UTC.
- The Node API enforces access and run limits. The browser is never the source of truth. Daily counts live in Supabase so they survive serverless restarts.
- The code runner is free up to 100,000 runs per calendar month. The API stops at the daily caps and the runner's own limit; it never upgrades or adds a payment method automatically.
- Hidden test inputs, hidden expected outputs, and concept answer keys are never sent to the browser. Only source code and exercise test data are sent to the code runner.
- The initial caps can change without changing the product flow.
- On a limit or protected lesson, the prompt says: "Create a free account to save your progress and keep learning." The account is free and needs no payment details.

## 10. MVP features

### Landing page

- Explain what C is, who the course is for, how a lesson works, and what an account adds.
- Primary action is "Try the first lesson" for guests and "Continue learning" for signed-in members.
- Show the course outline without requiring login.
- Work on screens from 360px wide and up.
- Do not include a pricing page or upgrade prompts.

### Accounts

- Register, log in, log out, verify email, and reset password.
- Verification uses a six-digit email code valid for 10 minutes. A correct code signs the user in. A new code can be sent after 60 seconds.
- Passwords must be at least 10 characters.
- Email and password only in the MVP. No social login.
- Accounts are free and require no payment details.
- Show clear validation errors.
- Return the user to the page they wanted after authentication.
- No display name or profile setup.

### Lesson player

- Show the module list, lesson steps, lesson content, and code editor on one page.
- "Run" compiles and runs the current editor code.
- "Check" runs the current code against the exercise test cases and reports pass or failure.
- Record lesson completion only when the predict, apply, and explain steps are all passed. The review warm-up never blocks completion.
- Lessons never lock, so learners can move through the course in any order.
- Each code task offers hints that escalate from a question to a concrete nudge.
- A failed check reports the result type: compile error, runtime error, timeout, or wrong output.
- Wrong-output feedback shows the input, expected output, and actual output for sample tests. Unseen tests report only pass or fail.
- Compile errors show the raw compiler message and a plain-language tip for common causes, such as a missing semicolon, an undeclared variable, or a format mismatch.
- Guests can use the full first lesson. Its completion is not saved.

### Code runner

- Compile and run C through the OnlineCompiler.io free API. Never compile on the learner's machine or in the API process.
- Send only source code and exercise test data to the runner. Enforce a 5-second time limit, the runner's 512 MB memory cap, and output limits on every run.
- The runner sandbox has no network access. Keep using the provider's sandbox controls; do not send learner code anywhere else.
- Compare standard output after normalizing line endings and trailing whitespace.
- A code check passes only when every test case passes.
- Show a retry message when the runner is unavailable or the shared monthly run limit is reached. Saved progress must remain intact.
- If the runner limit is reached, wait for the monthly reset. Never upgrade the runner plan automatically.

### Dashboard and progress

- Show "Continue learning", completed lesson count, and course progress.
- Store completion per member and lesson. Completion is recorded only after the server validates the required steps.
- Revisiting a completed lesson keeps it complete.
- Guest progress is not saved to an account.

## 11. Course scope for the MVP

Five modules, three lessons each, for 15 lessons total. Each lesson takes about 5 to 10 minutes and teaches one idea.

| Module | Lessons cover | Learner can |
|---|---|---|
| Getting a C program to run | What C is, first program, reading compiler errors | Write and run a small program |
| Values and choices | Variables and types, input and output, if and else | Read input and make decisions |
| Repeating work | for loops, while loops, tracing loop state | Repeat work and predict output |
| Functions, arrays, and strings | Functions, arrays, strings | Break a problem into functions and store lists of values |
| Pointers | Addresses, pointers and functions, walking an array with a pointer | Explain and use a pointer in a small program |

Content rules:

- Every example and exercise runs through the same code runner before publishing.
- Examples compile with warnings enabled and avoid undefined behavior.
- Input examples use bounded reads, not `gets` or unbounded `%s`.
- Lessons use plain language first, then name the technical term.

After the MVP: structs, files, dynamic memory, debugging, small projects, and a language selector when a second language is ready.

## 12. Language

English is the only MVP language. Do not show a language selector with one option.

- Store lesson content under a locale path and keep interface strings separate from lesson content.
- Key progress by lesson ID, not by translated title.
- When a second language ships, add a language selector, save the learner's choice, and load matching content. Switching language must not reset progress.

## 13. Technical approach

| Concern | Choice |
|---|---|
| Frontend | HTML, Tailwind CSS, and vanilla JavaScript |
| Backend | Node.js with Express |
| Authentication and database | Supabase Auth and Postgres with row-level security |
| C runner | OnlineCompiler.io Free API (GCC 15, gVisor sandbox, no network) |
| Lesson content | Versioned files in the repository under a locale path, served through the API so access rules apply |

This interprets the backend request as JavaScript on Node.js. React is a browser UI library, and the requested frontend does not need it.

Architecture: browser, then Node API, then Supabase and OnlineCompiler.io. The API handles lesson access, concept answer checks, run limits, progress, and runner calls.

Data:

- Supabase Auth manages accounts. Email verification and password reset use Supabase Auth with custom SMTP.
- `lesson_progress` stores `user_id`, `lesson_slug`, `predict_passed_at`, `code_passed_at`, `explain_passed_at`, and `completed_at`, unique per user and lesson.
- Daily runner-run counts and rate limits are operational state stored in Supabase, not user records.
- Concept answer keys, hidden tests, and expected outputs live in server-side files.

Server rules:

- The API checks concept answers and marks lesson completion only after the predict, apply, and explain steps pass.
- The API verifies the Supabase session token with Supabase `getUser()` on the server and requires a confirmed email for member features. It derives the user ID from the token only.
- Row-level security is enabled with default deny, default browser-role grants are revoked, and the API uses the server-only secret key.
- The Supabase secret key and OnlineCompiler.io API key stay on the server.
- Validate code size and test input. Do not log submitted code by default.

## 14. Free hosting and services

The MVP runs at $0 for the operator by staying inside free tiers.

| Part | Service | Free allowance used | Accepted limit |
|---|---|---|---|
| Frontend and API | Vercel Hobby | Static site plus Express as one Node function; 300-second function limit | Personal and non-commercial use only |
| Auth and database | Supabase Free | 50,000 monthly active users, 500 MB database | Projects pause after about 7 days of inactivity; no automated backups |
| Email | Brevo Free via Supabase custom SMTP | 300 emails per day | Free sender shows a `brevosend.com` address until a domain is verified |
| Code runner | OnlineCompiler.io Free | 100,000 runs per month, 60 per minute, 4 at once, 512 MB, 30 seconds per run | No SLA; results kept 90 days; returns 429 when a limit is reached |

- A custom SMTP provider is required before public signup. Supabase's built-in email service is not for production and cannot send the signup code template on new Free projects.
- Cloudflare Workers Free cannot run the Express API because of its 10 ms CPU limit. Cloudflare Pages and Netlify Free were considered but are not used for the MVP.
- If a free limit is reached, the affected feature shows a retry or limit message. The operator does not auto-upgrade or add a card as part of the MVP.
- "Free to learn" means learners never pay. The pilot also keeps the operator's cash cost at $0; if the free tiers no longer fit, the pilot pauses or scales down until the operator explicitly chooses otherwise.

## 15. Non-functional requirements

- Accessibility: WCAG 2.2 AA, keyboard-operable editor and controls, visible focus, and proper labels.
- Mobile: reading and running code works at 360px width. Editing on a phone must remain usable.
- Performance: 95% of code checks return a result within 5 seconds under normal load.
- Reliability: a runner failure shows a retry and never erases saved progress.
- Privacy: collect email and learning progress. Source code and exercise test data are sent to OnlineCompiler.io for execution and kept in its run history under its terms. The EASE-C API does not log code by default. No ad trackers in the MVP.
- Browsers: current versions of Chrome, Edge, Firefox, and Safari.
- Language: English only for the MVP.

## 16. Success measures

- Activation: share of new members who pass a first code task in their first session.
- Guest conversion: share of guests who open the first lesson and then register.
- Early progress: share of members who complete three lessons within seven days and return on day seven.
- Learning quality: first-attempt accuracy for predict and explain questions, the gap between passing code and passing the explain question, and review-question accuracy.
- Difficulty: attempts per pass, code check pass rate, and started-versus-completed rate for each lesson.
- Engagement: time to first successful run and drop-off at each lesson step.
- Confidence: one self-rating before lesson 1 and after module 5 during the pilot.
- Runner health: p95 response time and failure rate.

Set numeric targets after the first pilot. There is no baseline yet.

## 17. Risks and mitigations

| Risk | Response |
|---|---|
| Runner abuse exhausts the free monthly limit | Daily caps, durable counters, the provider's per-minute limit, and monitoring. Never auto-upgrade. Show a retry message if the runner is unavailable |
| Code sent to a third-party runner exposes data | Send only source code and exercise test data, never account data. Hidden expected outputs are never returned to the browser. Disclose the subprocessor in the privacy notice |
| Free runner has no SLA or changes its free plan | Keep runner calls behind one service module so a provider swap is contained. Show retry or limit messages and keep saved progress intact |
| Supabase Free pauses after inactivity | Accept pauses for the pilot. Progress remains when the project resumes. Back up data before risky changes and decide on paid backups only after the pilot |
| Verification email lands in spam or the free sender looks wrong | Use Brevo custom SMTP, verify the sender, test Gmail, Outlook, and school domains. The free sender uses a `brevosend.com` address until a domain is verified |
| Vercel Hobby is non-commercial only | Keep the MVP free with no ads or payments. Review hosting terms before adding any commercial feature |
| Hidden tests leak through feedback | Show input, expected output, and actual output only for sample tests. Unseen tests report pass or fail only |
| Sign-up prompts feel like a paywall | State that accounts are free, unlock the full course with a free signup, and never ask for payment details |
| Required concept checks feel like school and add friction | One-tap questions, no timer, no visible grade, retries allowed, short feedback, and learner testing on the first module |
| Learners copy code from elsewhere or use AI to pass code checks | Accept that this cannot be prevented. Use changed tasks, unseen test inputs, and explain checks. Do not add fake detection or paste blocking |
| Lessons remain too intimidating | Test the first module with target learners and rewrite lessons with high retry counts |
| Scope creep into a full learning platform | Keep one course and exclude CMS, community, payments, and certificates |
| "C is easy" promise backfires | Say C is learnable in small steps, and teach pointers in the MVP instead of hiding them |

## 18. Decisions and deferred items

Resolved for the MVP:

- Stack: Node.js and Express, Supabase Auth and Postgres, OnlineCompiler.io Free.
- Language: English only in the MVP. A language selector arrives with the second language.
- Access: free to learn. No paid tier, pricing page, or upgrade prompt.
- Learning model: predict, apply, explain, with review warm-ups. Completion requires demonstrated understanding.
- Free infrastructure: Vercel Hobby for the static frontend and Express API, Supabase Free for auth and database, Brevo Free via Supabase custom SMTP, and OnlineCompiler.io Free for C execution.

Deferred until after the pilot:

- Custom domain, branded sender address, and DNS email authentication.
- Backups and paid tiers, only if the operator explicitly chooses them.
- A runner provider swap or self-hosted runner, if OnlineCompiler.io Free no longer fits.
