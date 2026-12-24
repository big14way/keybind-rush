# Two agents, one log, and an IDE to check them

How AI and JetBrains tools were used to build Keybind Rush. Written on 24 December 2026, while the
build was still going; the numbers are from that day.

This was my first project in a JetBrains IDE. I built it with two coding agents. Claude Code was the
lead: it wrote most of the code, wrote the prompts for the second agent, and operated WebStorm on my
Mac. Junie, JetBrains' coding agent, was given 19 bounded tasks. I chose the idea and made the calls:
the name, what went live, what was good enough. I tested it on my Mac and my iPhone.

When I signed up for the hackathon I named three problems I have with AI coding: keeping track of its
changes, getting useful results, and knowing whether the results are correct. This is how the
JetBrains tools helped with each.

## Keeping track

Every Junie task is one prompt, saved word for word in [`junie-tasks.md`](junie-tasks.md) with the
session id, the files it touched and what was checked afterwards. Its changes go in a commit of their
own, unchanged. JetBrains Air's Agent Sessions panel in WebStorm lists the same sessions, so the log
and the IDE agree.

## Getting useful results

Junie did best with a pure function, the files it may touch named, and the tests it must add spelled
out. A rules file, [`.junie/AGENTS.md`](../.junie/AGENTS.md), holds what must never happen, such as
typing a shortcut by hand instead of generating it from JetBrains' own keymap files. All 19 tasks
were committed as Junie wrote them.

## Knowing whether it is correct

From the seventh task on, Junie's changes stayed uncommitted until they had been gone through in
Air's Code Review inside WebStorm and "All Tests" had passed there. That was not enough by itself,
and two cases show why.

**A bug only playing found.** In a live round on the Arena deck a combo timed out, the late keys
landed on the next combo, and one slow answer cost two of three lives. Every test passed. Junie fixed
the round engine from a prompt that described what had happened (task 12).

**A wrong prompt.** For task 14 the prompt said a measured result should always win over the
browser's list of reserved shortcuts. Junie did exactly that. The Windows measurement then showed
"reopen closed tab" arriving at the page only because the test browser had no closed tab to reopen.
The mistake was in the prompt, not in Junie's code. The correction is in the next commit, and the
reason is in the log.

## What did not work well

WebStorm was operated by clicks only, so a new file could not be scrolled in Code Review and one
warning mark could not be read. Those files were read from disk instead, and the log says so for
each task where it happened.

## In numbers

19 Junie tasks, 768 model calls between them on the free Junie Lite plan, 19 commits of Junie's own.
Thirteen of the tasks (7 to 19) went through Air's Code Review before they were committed. The project
had 343 tests on the day this was written.
