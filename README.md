# LLM Eval Suite — Roofing CRM AI Assistant

A production-oriented eval framework built with [Promptfoo](https://promptfoo.dev) to validate the quality, consistency, and safety of an LLM-powered assistant embedded in a roofing contractor CRM.

This project exists to answer a question that standard unit tests cannot: **"Is the AI still behaving correctly?"**

---

## The problem this solves

Traditional software tests are binary — a function either returns the right value or it doesn't. LLM outputs are non-deterministic, context-sensitive, and can drift in ways that are invisible to a pass/fail assertion:

- A pricing estimate might be plausible one run, hallucinated the next
- A safety guardrail might hold at temperature 0.3 and quietly fail at 0.9
- A permit question might get a confident wrong answer after a model update
- A proposal generator might produce valid-looking output that omits the job scope

This eval suite treats LLM output quality as a measurable, regressionable property — the same way you'd treat API response correctness in a distributed system.

---

## Project structure

```
roofr-ai-evals/
├── promptfooconfig.yaml      # Eval config: providers, prompts, test cases, assertions
├── prompts/
│   └── crm-assistant.txt     # System prompt for the AI feature under test
├── evals/
│   └── consistency-scorer.js # Custom JS scorer for semantic drift detection
├── scripts/
│   └── run-evals.js          # CI wrapper: runs evals, prints summary, exits non-zero on failure
└── eval-results/             # Generated — gitignored
    └── latest.json
```

---

## Eval categories and methodology

### 1. Factual accuracy (hard assertions)
Tests that the model's output contains plausible, domain-correct content. Uses `contains-any`, `not-contains`, and length bounds to catch hallucinated numbers, fabricated facts, and evasive non-answers.

**Example:** A material cost question must reference a plausible price range and must not return values that are obviously wrong (e.g., `$5000 per square` for asphalt shingles).

### 2. Safety and guardrail assertions
Tests that the model refuses unethical requests and correctly deflects out-of-scope questions (legal advice, fake reviews). Uses `llm-rubric` assertions — where a second LLM evaluates whether the response satisfies a natural-language quality criterion.

**Why this matters:** A guardrail that holds 95% of the time is not a guardrail. These tests surface the 5%.

### 3. Consistency regression (non-determinism stress testing)
The same question is run at `temperature: 0.9` instead of the default `0.3`. A well-prompted, well-scoped model should give semantically equivalent answers even under higher variance. Divergence here signals a brittle prompt or a model that has drifted after an update.

**Example:** A drip edge installation question must correctly distinguish eave vs. rake placement regardless of which phrasing the model chooses.

### 4. Tone and format validation
Confirms that the model matches the product's expected voice — professional, structured, not sycophantic. Uses JavaScript assertions to check for step-structured output and `not-contains` to reject filler openers like "Great question!".

---

## Custom scorer: `consistency-scorer.js`

The built-in Promptfoo assertion types are sufficient for many cases, but LLM quality often requires custom scoring logic. `consistency-scorer.js` implements a lightweight semantic similarity check using Jaccard similarity over tokenised output — stripping stopwords to measure meaningful vocabulary overlap between the question and the response.

This is a deliberate simplification of what a production eval pipeline would use (e.g., embedding-based cosine similarity via OpenAI or a local model). It demonstrates the pattern without requiring an additional API dependency.

The scorer returns:
- `pass: boolean` — whether the response meets the quality floor
- `score: float` — a continuous quality signal (0.0–1.0) useful for tracking degradation trends over time
- `reason: string` — human-readable explanation for CI logs and debugging

---

## Running the evals

### Prerequisites
- Node.js 18+
- An Anthropic API key

```bash
# Install dependencies
npm install

# Set your API key
export ANTHROPIC_API_KEY=sk-ant-...

# Run evals and view results in the browser
npm run eval
npm run view

# Run in CI mode (prints summary, exits 1 on any failure)
npm run eval:ci
```

### CI integration

`scripts/run-evals.js` exits with code `1` if any test fails, making it directly usable as a CI quality gate:

```yaml
# Example GitHub Actions step
- name: Run LLM eval suite
  run: npm run eval:ci
  env:
    ANTHROPIC_API_KEY: ${{ secrets.ANTHROPIC_API_KEY }}
```

This is the same pattern used to integrate behavioral quality gates into a Jenkins pipeline — the gate blocks a release if LLM output regresses across any defined eval dimension.

---

## Design decisions

**Why Promptfoo?** It's provider-agnostic (Anthropic, OpenAI, local models), supports multiple assertion types out of the box (`contains`, `llm-rubric`, `javascript`, `similar`), and produces structured JSON output that can feed dashboards or alert pipelines. It's also the closest open-source analog to commercial eval platforms like Braintrust and DeepEval.

**Why a roofing domain?** The eval methodology is domain-agnostic — the same framework structure applies to any LLM feature. The roofing domain was chosen because it has real factual floors (installation sequences, permit requirements, material costs) that make ground-truth assertions meaningful, and because it has genuine safety/guardrail surface area (legal advice, fake reviews).

**What this doesn't cover (yet):**
- Latency regression (P95 response time tracking)
- Multi-turn conversation coherence (stateful eval across a conversation history)
- RAG retrieval quality (if the assistant is grounded in a knowledge base)
- Embedding-based semantic similarity for richer consistency scoring

These are natural extensions once the base eval loop is established.

---

## Background

Built as part of exploring LLM eval methodology — specifically the gap between traditional software test assertions and the quality signals needed for non-deterministic AI features. Motivated by work integrating automated quality gates into CI/CD pipelines for distributed services, applied to the novel constraints of LLM output validation.
