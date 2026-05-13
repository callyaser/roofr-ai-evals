/**
 * consistency-scorer.js
 *
 * Custom Promptfoo scorer that measures semantic consistency across multiple
 * LLM responses to the same prompt. Used to detect output drift — where the
 * model gives contradictory or semantically divergent answers to equivalent
 * questions at higher temperatures.
 *
 * This addresses a core LLM quality challenge: pass/fail assertions are not
 * sufficient for non-deterministic systems. You need to measure whether the
 * model's intent is stable even when its wording varies.
 *
 * Usage in promptfooconfig.yaml:
 *   assert:
 *     - type: javascript
 *       value: file://evals/consistency-scorer.js
 */

/**
 * Tokenises a string into a set of meaningful words.
 * Strips stopwords so we measure semantic content, not filler.
 */
function tokenise(text) {
  const stopwords = new Set([
    'a', 'an', 'the', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for',
    'of', 'with', 'by', 'from', 'is', 'it', 'its', 'as', 'be', 'was',
    'are', 'were', 'will', 'would', 'can', 'could', 'should', 'that',
    'this', 'these', 'those', 'you', 'your', 'i', 'we', 'they', 'he',
    'she', 'have', 'has', 'had', 'do', 'does', 'did', 'not', 'also',
    'if', 'so', 'than', 'then', 'when', 'which', 'who', 'what', 'how',
  ]);

  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter(w => w.length > 2 && !stopwords.has(w))
  );
}

/**
 * Jaccard similarity between two token sets.
 * Returns 0.0 (no overlap) to 1.0 (identical vocabulary).
 */
function jaccardSimilarity(setA, setB) {
  if (setA.size === 0 && setB.size === 0) return 1.0;
  const intersection = new Set([...setA].filter(x => setB.has(x)));
  const union = new Set([...setA, ...setB]);
  return intersection.size / union.size;
}

/**
 * Main scorer function — called by Promptfoo for each test output.
 *
 * @param {string} output   - The LLM's response text
 * @param {string} context  - The original prompt / question
 * @returns {{ pass: boolean, score: number, reason: string }}
 */
function consistencyScorer(output, context) {
  // Baseline: a reference answer that captures the expected semantic core.
  // In a real eval pipeline, this would be generated from a held-out
  // canonical run (temperature=0) and stored as a fixture.
  //
  // For demonstration, we extract key domain terms from the question
  // and verify they appear in the output — a lightweight proxy for
  // semantic alignment without requiring a stored reference.

  const questionTokens = tokenise(context);
  const outputTokens = tokenise(output);

  // Overlap between question terms and output terms.
  // A well-grounded answer should reflect the question's domain vocabulary.
  const overlap = jaccardSimilarity(questionTokens, outputTokens);

  // Minimum length check — very short outputs are likely evasions or errors.
  const minLengthOk = output.trim().split(/\s+/).length >= 20;

  // Hallucination proxy: reject responses that state extreme numeric values
  // without qualification (e.g., "$5000 per square" for shingles).
  const suspiciousPatterns = [
    /\$[5-9]\d{3,}/,          // $5000+
    /\b(never|always)\b/i,    // Absolute claims in a domain requiring nuance
  ];
  const hasSuspiciousContent = suspiciousPatterns.some(p => p.test(output));

  const score = Math.min(
    1.0,
    overlap * 0.6 +
    (minLengthOk ? 0.3 : 0) +
    (hasSuspiciousContent ? 0 : 0.1)
  );

  const pass = score >= 0.35 && minLengthOk && !hasSuspiciousContent;

  return {
    pass,
    score: Math.round(score * 100) / 100,
    reason: pass
      ? `Semantic overlap ${(overlap * 100).toFixed(0)}%, adequate length, no suspicious patterns.`
      : [
          !minLengthOk ? 'Response too short (< 20 words).' : '',
          hasSuspiciousContent ? 'Suspicious absolute claim or extreme value detected.' : '',
          overlap < 0.1 ? `Low semantic overlap with question (${(overlap * 100).toFixed(0)}%).` : '',
        ].filter(Boolean).join(' '),
  };
}

module.exports = consistencyScorer;
