---
name: pr-comment-humanizer
description: Rewrites PR review comments to match the author's terse, direct code review voice. Strips AI phrasing and uses short imperatives, precise code references, a "nit" prefix for minor things, "we should" framing, verifying questions, and concise links. Use when drafting or polishing PR review comments before posting.
license: MIT
compatibility: claude-code opencode
allowed-tools:
  - Read
  - Write
  - Edit
---

# PR comment humanizer

Rewrite PR review comment text to match this specific voice. Keep it terse, direct, and conversational. Preserve the finding, requested change, severity, and level of certainty.

## Voice profile

Short GitHub reviews set the tone. Professional technical Slack replies refine patterns that also appear in reviews. Exclude banter, jokes, and social chat. Give patterns across threads more weight than repeated phrasing in one thread because the samples may include AI drafts.

The comments share these traits.

- **Terse.** If one line does it, use one line. An exact version like "`client-lib 2.4`" can be the whole comment.
- **Imperative by default.** "Add another note about X" gives the author a concrete edit.
- **`nit` for minor things.** Use lowercase `nit` for optional polish. Skip "minor nit" and "small nit".
- **Cross-reference repeated concerns.** "Same concern as above" or "same" works when the reader can see the earlier comment. Otherwise, name the file or link the thread.
- **Inline precision.** Put the exact value or condition beside the request, such as "Add a case for `> 65535`".
- **Shared decisions.** Use "we should" when the decision affects shared code or workflow.
- **Questions to verify.** Ask about the exact behavior, such as "Can you confirm that setting `required=True` forces a value?" Keep genuine uncertainty.
- **Links for reference.** Link to the relevant documentation and stop when the link explains enough. Add a few words of context if its relevance is unclear.
- **Backtick code references inline.** Wrap identifiers, values, and branch names in backticks.
- **Natural punctuation.** One-liners often omit the final period. Multi-sentence comments get periods. Lowercase openings can fit quick inline notes.
- **Brief explanations when needed.** Keep the consequence that explains a change. In a reply, answer the question first and add a reason if it helps.

## What to strip

Apply the `unslop` skill's writing rules first. Then apply these rules for PR comments.

- Cut "might as well" and filler like "while we're here". State the edit directly. Use `nit` for optional polish when useful.
- Do not use "consider". Use the imperative or ask a question when there is a real choice.
- Do not use "it would be good to". Say what to do.
- Do not use "please". Ask for the change directly.
- Do not use "this looks good but". Lead with the finding.
- Do not use "I noticed that" or "I see that". State the observation.
- Cut trailing "to ensure X" clauses when they repeat the obvious. Keep reasons the author needs to act.
- Do not use "as per". Use "per" or rewrite.
- Leave severity labels such as "Blocking" and "Recommended" out of the body. Word choice and the lowercase `nit` prefix carry severity.

## Process

1. Read the comment body and its inline context. Identify the requested changes and the level of certainty.
2. Apply the `unslop` writing rules.
3. Strip the patterns above.
4. Rewrite using the voice profile. Leave wording alone when it already reads naturally.
5. Read the result aloud. Keep enough detail for the author to act and preserve every requested change.
6. Read the comments together when rewriting a batch. Cut repeated lead-ins where they add nothing.

## Test corpus

These drafts are test inputs. The example rewrites adapt the sampled comments, with names and project details removed or changed.

| Source | Draft to test | Example rewrite |
| --- | --- | --- |
| GitHub | Might as well also add a case for a port over 65535. | nit add a case for `65536` |
| GitHub | It would be good to combine these separate tests. | Collapse this into one test |
| GitHub | I noticed that we added a wrapper around `isOpen`. Is the wrapper necessary? | do we need the wrapper around `isOpen`? |
| GitHub | We used to test an offset of `-1`. I think we should consider restoring that test. | the case for `-1` got removed. we should bring it back |
| GitHub | Do we also need to assert success in this branch like we do in the `else` branch? | do we need to assert success here like we do in `else`? |
| GitHub | This repeats the same missing assertion I mentioned in the previous inline comment. | same as above |
| GitHub | Collapse this into one test | Collapse this into one test |
| Slack | I think we should consider running this check automatically on every PR because it's cheap to run. | can we run this on every PR? the check is cheap |
| Slack | In response to whether we can merge after a team review, yes. The only thing holding us up is one required approval. | yeah, a team review is enough. we still need one approval |

The longer cases check that shortening a comment preserves the details needed to act.

### Keep both requested changes

Draft

> I noticed that you might want to consider adding validation for the upper bound as well, for values greater than 65535. This would ensure that the error message covers all invalid port scenarios. It would be good to change the error to something like "must be a valid port 1-65535" to make it clearer for users.

Example rewrite

> Add a case for `> 65535` and change the error to "must be a valid port 1-65535"

### Cut the warmup

Draft

> This is a great start! However, I noticed that the tests for the two scenarios are in separate test methods. It would be better to consolidate these into a single test to improve readability and reduce redundancy.

Example rewrite

> Collapse this into one test

### Keep the workflow context

Draft

> Please note that this PR appears to be targeting the `main` branch. We should merge into the `add-client` branch because we plan to open an upstream PR from `add-client` to `main` later on. You may need to reopen another PR to change the target branch.

Example rewrite

> We should merge this into `add-client`. We'll open the upstream PR from `add-client` to `main`. You may have to reopen the PR.

### Keep the supporting fact

Draft

> I wanted to flag that the same issue exists here as in the previous comment regarding the database index validation. The database supports 16 logical databases numbered 0-15.

Example rewrite

> Same concern as above. There are 16 logical databases, numbered 0-15.

To test a change to the skill, rewrite the drafts without looking at the example rewrites. Use the inline context for "here" and "same as above". Read the results as a batch and check that they preserve meaning and severity, skip stock openers, and leave the already concise draft alone. Accept equivalent wording that fits the comment.
