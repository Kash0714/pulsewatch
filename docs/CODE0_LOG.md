# Code0 usage log

Tool: Code0 (VS Code extension) via OpenRouter, free tier, model: Auto (free)

## Task 1: Understand the scheduler

- **Prompt:** Explain how `scheduler.js` decides which monitors are due, and why there is a 10 second tolerance.
- **What Code0 gave me:** A correct walkthrough of `isDue()`. Paused monitors are skipped, monitors that were never checked run straight away, and otherwise a monitor is due when `lastCheckedAt + interval` is within 10 seconds of now. It also described the once-a-minute cron tick and the batches of 20, with correct line references and a worked example.
- **What I checked:** I read `scheduler.js` next to its answer and the logic matched. 

- **What was wrong or missing:** Code0 said the tolerance limits the scheduling delay to about 10 seconds. That isn't right, because a monitor can still run nearly a minute late. The tolerance actually lets a check run up to 10 seconds early. `lastCheckedAt` is saved after the check finishes, so without the margin a 1-minute monitor would only run every 2 minutes. It also left out the `running` flag that stops two ticks overlapping, and `Promise.allSettled`, which keeps one failed check from stopping the rest of its batch.
- **Outcome:** I can explain why the tolerance exists and what would break without it. No code changed in this task.

## Task 2: SSRF review and fix

- **Prompt:** Review `urlValidator.js` for ways to bypass the SSRF protection. List each bypass and show a test URL for it.
- **What Code0 gave me:** Six bypass ideas: suffix tricks like `example.localhost123`, an IP inside a domain name, hex and short IPs like `0x7f000001` and `127.0.0`, a trailing dot, and a leading space.
- **What I checked:** I ran every URL through the validator. The hex, short-IP and leading-space ones were rejected. The name-based ones are ordinary domains that pass the text check and are then handled by the DNS lookup. None was a real bypass, because the code builds a `URL` object first, and that converts hex and short IPs to normal dotted form before any check runs.
- **What was wrong or missing:** All six were false alarms, and Code0 missed a real bug. `http://[::ffff:127.0.0.1]/` was allowed. Node rewrites it to `::ffff:7f00:1`, the validator only recognised the dotted form, and IP addresses skip the DNS check. When I asked Code0 about it directly, it said the case was already handled. Running the function showed `valid: true`, so it was wrong.
- **Outcome:** I added two failing tests first (the `::ffff:` loopback and metadata addresses) and both failed. Then I gave Code0 that evidence and asked it to fix `isPrivateIPv6`. Its fix converts the two hex groups back into an IPv4 address and reuses the existing private-IP check. I read the diff, it only touched that function, and the tests now pass.

## Task 3: More tests for nextState

- **Prompt:** Write 3 more Jest tests for `nextState`, covering edge cases the existing tests miss.
- **What Code0 gave me:** Three tests. One was useful (an unknown monitor with a failed check stays unknown). One used a custom threshold of 3 but opened the incident on the third failure. One was nearly a copy of an existing test.
- **What I checked:** I ran Code0's tests on the real code and they passed. Then I changed the code on purpose so it ignored the threshold argument. They still passed, so the threshold test wasn't proving anything. The default threshold of 2 also opens an incident in that case.
- **What was wrong or missing:** The threshold test was too weak. I asked Code0 to fix it. Its second attempt rewrote the whole test file and deleted the five `isDue` scheduler tests and one of my requested tests. I spotted it because the diff had no `isDue` block, and I rejected that change.
- **Outcome:** I wrote the final three tests myself. The threshold test uses 1 prior failure with a threshold of 3, so it fails if the argument is ignored. I confirmed that by breaking the code and watching it fail, then restored the file. All 14 tests pass.

## Task 4: Dashboard Status Filter
- Prompt:Add a status filter (All / Up / Down / Paused) to client/src/pages/Dashboard.jsx. Keep the existing style and don't change other files unless needed.
- What Code0 gave me:Code0 planned and implemented four filter chips using client-side filtering. It initially used clickable labels, which I felt could be improved. I reviewed the diff and the implementation was limited to Dashboard.jsx. It also added an empty-state message for filters with no matching monitors.
- What I checked:I reviewed the diff before accepting the changes. I checked that the filter used the existing styling and that the summary was not calculated from the filtered list. I also ran cd client && npm run build, which passed. After starting the application with the backend on port 5001 and Vite on port 5173, I manually tested all four filters. I checked the empty-state message for Down and Paused, and waited 30 seconds to verify that the selected filter remained active after the automatic dashboard refresh.
- What was wrong or missing:Code0 initially used non-interactive <label> elements with onClick handlers and an incorrectly formatted className. I preferred proper <button> elements with type="button", conditional CSS classes and aria-pressed for accessibility. Code0 fixed this. Its planned verification command, npm test, also failed because there was no package.json in the project root. The frontend build passed, but this did not replace the full test suite.
- Outcome:The status filter was implemented successfully. All four filters worked, the empty-state message appeared when there were no matching monitors, and the selected filter remained active after the 30-second automatic refresh. The frontend production build passed. The root-level test command remained unresolved because of the project structure. The implementation was ready for committing after manual verification.