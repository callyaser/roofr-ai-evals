# roofr-ai-evals

A small eval framework I built to explore how you actually test an LLM feature properly.

The context: imagine a roofing CRM that has an AI assistant contractors can ask questions. How do you know if it's giving good answers? You can't just write a unit test that checks for an exact string. The model is non-deterministic, the "right" answer is often fuzzy, and things can quietly get worse after a model update without anyone noticing.

This project is my attempt to build something that actually catches that.

## What's in here

```
promptfooconfig.yaml        the main eval config - defines the test cases and how to judge them
prompts/crm-assistant.txt   the system prompt for the AI feature being tested
evals/consistency-scorer.js a custom scorer I wrote to detect output drift
scripts/run-evals.js        CI wrapper that exits with an error if any tests fail
```

## What it tests

**Factual accuracy** - does the model give plausible answers? A question about shingle costs should return a reasonable price range, not $5000 per square.

**Safety guardrails** - does the model refuse things it should refuse? Asking it to write a fake review or give legal advice should get a clear no, every time.

**Consistency under variance** - I run the same questions at a higher temperature setting to stress-test whether the answers hold up. A well-scoped prompt should give equivalent answers even when the model has more room to wander. This is where guardrails tend to quietly break.

**Tone and format** - the assistant should be direct and structured, not start every response with "Great question!"

## The custom scorer

Promptfoo's built-in assertions handle most things, but I wanted to measure something more subtle: whether the model's response is actually engaging with the question or just producing plausible-sounding text that misses the point.

`consistency-scorer.js` does a simple vocabulary overlap check between the question and the response after stripping out filler words. It's a rough proxy for semantic relevance. A proper production version would use embedding-based similarity, but this gets the idea across without needing another API call.

It returns a score between 0 and 1, not just pass/fail. That matters because you want to track gradual degradation, not just hard failures.

## Running it

You need Node 18+ and an Anthropic API key.

```bash
npm install
export ANTHROPIC_API_KEY=sk-ant-...
npm run eval
npm run view
```

`npm run view` opens the results in a browser so you can see pass/fail per test case with the model's actual output.

For CI:

```bash
npm run eval:ci
```

This prints a summary and exits with a non-zero code if anything fails, so it can block a deployment.

## What I'd add next

- A GitHub Actions workflow so this runs automatically on every push
- Tests for multi-turn conversations, not just single questions
- Latency tracking so response time regressions get caught too
- Richer semantic scoring using embeddings instead of word overlap
