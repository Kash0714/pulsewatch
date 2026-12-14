# Code0 usage log

Tool: Code0 (VS Code extension) via OpenRouter, free tier, model: Auto (free)

## Task 1: Understand the scheduler

- **Prompt:** Explain how `scheduler.js` decides which monitors are due, and why there is a 10 second tolerance.
- **What Code0 gave me:** A correct walkthrough of `isDue()`. Paused monitors are skipped, monitors that were never checked run straight away, and otherwise a monitor is due when `lastCheckedAt + interval` is within 10 seconds of now. It also described the once-a-minute cron tick and the batches of 20, with correct line references and a worked example.
- **What I checked:** I read `scheduler.js` next to its answer and the logic matched. [Delete this part if you didn't do it: I also set `TOLERANCE_MS` to 0 and ran the tests. The "1 minute interval checked 55s ago" test failed, and I changed it back.]
- **What was wrong or missing:** Code0 said the tolerance limits the scheduling delay to about 10 seconds. That isn't right, because a monitor can still run nearly a minute late. The tolerance actually lets a check run up to 10 seconds early. `lastCheckedAt` is saved after the check finishes, so without the margin a 1-minute monitor would only run every 2 minutes. It also left out the `running` flag that stops two ticks overlapping, and `Promise.allSettled`, which keeps one failed check from stopping the rest of its batch.
- **Outcome:** I can explain why the tolerance exists and what would break without it. No code changed in this task.

## Task 2: SSRF review and fix

- **Prompt:** Review `urlValidator.js` for ways to bypass the SSRF protection. List each bypass and show a test URL for it.
- **What Code0 gave me:** Six bypass ideas: suffix tricks like `example.localhost123`, an IP inside a domain name, hex and short IPs like `0x7f000001` and `127.0.0`, a trailing dot, and a leading space.
- **What I checked:** I ran every URL through the validator. The hex, short-IP and leading-space ones were rejected. The name-based ones are ordinary domains that pass the text check and are then handled by the DNS lookup. None was a real bypass, because the code builds a `URL` object first, and that converts hex and short IPs to normal dotted form before any check runs.
- **What was wrong or missing:** All six were false alarms, and Code0 missed a real bug. `http://[::ffff:127.0.0.1]/` was allowed. Node rewrites it to `::ffff:7f00:1`, the validator only recognised the dotted form, and IP addresses skip the DNS check. When I asked Code0 about it directly, it said the case was already handled. Running the function showed `valid: true`, so it was wrong.
- **Outcome:** I added two failing tests first (the `::ffff:` loopback and metadata addresses) and both failed. Then I gave Code0 that evidence and asked it to fix `isPrivateIPv6`. Its fix converts the two hex groups back into an IPv4 address and reuses the existing private-IP check. I read the diff, it only touched that function, and the tests now pass. [Add this if you did it: I also added a test that a public mapped address (`::ffff:808:808`) is still allowed.] Lesson: Code0 is good at fixing a problem once I've proven it, but I can't trust it to tell me whether the problem exists.

## Task 3: More tests for nextState
- Prompt:
- What Code0 gave me:
- What I checked:
- What was wrong or missing:
- Outcome:

## Task 4: Dashboard status filter
- Prompt:
- What Code0 gave me:
- What I checked:
- What was wrong or missing:
- Outcome: