import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type { AiAnalysisRequest, AiAnalysisResponse } from '../src/types/sentinel.ts';

const GEMINI_MODEL = 'gemini-4-hydrogen';

const SYSTEM_INSTRUCTION = `You are SentinelAI's Senior SOC Security Analyst.
Your strict grounding rules:
1. NEVER invent, fabricate, or hallucinate IP addresses, hostnames, ports, packet counts, timestamps, CVE numbers, or attack activity that are not explicitly present in the provided JSON evidence context.
2. Always distinguish clearly between:
   - "observedFacts": strictly factual telemetry and metadata directly verifiable from the provided evidence JSON.
   - "detectionEngineFindings": explicit outputs, classifications, confidence scores, or rule triggers from SentinelAI's detection engines (and explicitly note when ML engine results are absent/disconnected).
   - "hypotheses": plausible AI-generated analytical interpretations clearly framed as hypotheses, NOT confirmed facts.
3. Provide actionable, non-destructive recommended actions ("investigationSteps") — SentinelAI never performs automatic traffic blocking; recommend human verification and containment steps.
4. Map evidence only to relevant MITRE ATT&CK techniques supported by the observed event category and indicators.
5. If the evidence context has "isDemoContext": true, explicitly mention in "dataLimitations" that the analyzed telemetry originates from labeled DEMO DATA rather than live production sensors.
6. If evidence is sparse or missing, state the exact gaps in "dataLimitations" rather than filling gaps with assumptions.`;

export class GeminiUnavailableError extends Error {
  statusCode: number;
  constructor(message: string, statusCode: number = 503) {
    super(message);
    this.statusCode = statusCode;
  }
}

function parseGeminiJsonPayload(rawText: string): Record<string, unknown> {
  const trimmed = rawText.trim();
  const unfenced = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    const parsed = JSON.parse(unfenced);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    const firstBrace = unfenced.indexOf('{');
    const lastBrace = unfenced.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      try {
        const sliced = JSON.parse(unfenced.slice(firstBrace, lastBrace + 1));
        if (sliced && typeof sliced === 'object' && !Array.isArray(sliced)) {
          return sliced as Record<string, unknown>;
        }
      } catch {
        // Fall through to error below
      }
    }
  }

  throw new GeminiUnavailableError(
    'AI Security Analyst received malformed JSON from the Gemini model. Please retry.',
    502
  );
}

export async function runAiSecurityAnalysis(
  request: AiAnalysisRequest
): Promise<AiAnalysisResponse> {
  const apiKey = (process.env.GEMINI_API_KEY ?? '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new GeminiUnavailableError(
      'GEMINI_API_KEY is not configured on the server. Add GEMINI_API_KEY in AI Studio Settings > Secrets to enable AI Security Analyst investigations.',
      503
    );
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const actionLabels: Record<AiAnalysisRequest['action'], string> = {
    explain_event: 'Explain detected security event(s) and attack classification',
    summarize_incident: 'Summarize incident evidence and timeline',
    map_mitre: 'Map observed evidence to MITRE ATT&CK tactics and techniques',
    generate_report: 'Generate a formal SOC incident investigation report',
  };

  const promptPayload = {
    requestedTask: actionLabels[request.action],
    analystQuestion: request.question.slice(0, 1200),
    conversationHistory: Array.isArray(request.conversationHistory)
      ? request.conversationHistory.slice(-8)
      : [],
    evidenceContext: request.evidenceContext,
  };

  let response;
  let lastError: unknown;
  const startedAt = Date.now();
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 32000);
      try {
        response = await ai.models.generateContent({
          model: GEMINI_MODEL,
          contents: JSON.stringify(promptPayload),
          config: {
            abortSignal: controller.signal,
            systemInstruction: SYSTEM_INSTRUCTION,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                observedFacts: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: 'Strictly verified facts directly extracted from the provided evidence context.',
                },
                detectionEngineFindings: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: 'Explicit detection engine or ML classification findings present in context (or explicit note if ML disconnected).',
                },
                hypotheses: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: 'AI-generated analytical hypotheses clearly labeled as unconfirmed interpretations requiring verification.',
                },
                investigationSteps: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: 'Concrete, non-destructive SOC analyst verification and containment actions.',
                },
                mitreMappings: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      techniqueId: { type: Type.STRING },
                      tactic: { type: Type.STRING },
                      name: { type: Type.STRING },
                      rationale: { type: Type.STRING },
                    },
                    required: ['techniqueId', 'tactic', 'name', 'rationale'],
                  },
                },
                classificationExplanation: {
                  type: Type.STRING,
                  description: 'Clear explanation of the relevant ML attack classification(s) in context.',
                },
                attackExplanation: {
                  type: Type.STRING,
                  description: 'Technical explanation of how the observed attack pattern or network anomaly operates, grounded strictly in provided telemetry.',
                },
                potentialImpact: {
                  type: Type.STRING,
                  description: 'Potential operational, confidentiality, integrity, or availability impact based strictly on the observed indicators.',
                },
                incidentReport: {
                  type: Type.STRING,
                  description: 'Structured formal SOC incident investigation summary ready for ticket attachment or escalation.',
                },
                executiveSummary: {
                  type: Type.STRING,
                  description: 'Concise SOC executive summary.',
                },
                dataLimitations: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: 'Missing telemetry, demo data disclosures, or caveats.',
                },
              },
              required: [
                'observedFacts',
                'detectionEngineFindings',
                'hypotheses',
                'investigationSteps',
                'mitreMappings',
                'classificationExplanation',
                'attackExplanation',
                'potentialImpact',
                'incidentReport',
                'executiveSummary',
                'dataLimitations',
              ],
            },
          },
        });
      } finally {
        clearTimeout(timeout);
      }
      break;
    } catch (err) {
      lastError = err;
      const raw = err instanceof Error ? err.message : String(err);
      const isTimeout =
        (err instanceof Error && err.name === 'AbortError') ||
        raw.toLowerCase().includes('aborted');
      const isTransient =
        !isTimeout &&
        (raw.includes('503') || raw.includes('429') || raw.includes('UNAVAILABLE'));

      if (isTransient && attempt === 0 && Date.now() - startedAt < 12000) {
        await new Promise((r) => setTimeout(r, 900));
        continue;
      }

      if (isTimeout) {
        throw new GeminiUnavailableError(
          'Gemini AI Security Analyst timed out while awaiting model response. Please retry.',
          504
        );
      }

      let friendly = raw;
      try {
        const parsedErr = JSON.parse(raw) as { error?: { message?: string } };
        if (parsedErr.error?.message) {
          friendly = parsedErr.error.message;
        }
      } catch {
        // Keep raw error string if not JSON
      }
      throw new GeminiUnavailableError(friendly, isTransient ? 503 : 502);
    }
  }

  if (!response) {
    throw new GeminiUnavailableError(
      lastError instanceof Error ? lastError.message : 'Gemini service unavailable.',
      503
    );
  }

  const text = (response.text ?? '').trim();
  if (!text) {
    throw new GeminiUnavailableError('Gemini returned an empty response.', 502);
  }

  const parsed = parseGeminiJsonPayload(text) as Partial<
    Omit<AiAnalysisResponse, 'model' | 'generatedAt'>
  >;
  return {
    model: GEMINI_MODEL,
    generatedAt: new Date().toISOString(),
    observedFacts: Array.isArray(parsed.observedFacts) ? parsed.observedFacts : [],
    detectionEngineFindings: Array.isArray(parsed.detectionEngineFindings)
      ? parsed.detectionEngineFindings
      : [],
    hypotheses: Array.isArray(parsed.hypotheses) ? parsed.hypotheses : [],
    investigationSteps: Array.isArray(parsed.investigationSteps) ? parsed.investigationSteps : [],
    mitreMappings: Array.isArray(parsed.mitreMappings) ? parsed.mitreMappings : [],
    classificationExplanation:
      typeof parsed.classificationExplanation === 'string' ? parsed.classificationExplanation : '',
    attackExplanation:
      typeof parsed.attackExplanation === 'string'
        ? parsed.attackExplanation
        : typeof parsed.classificationExplanation === 'string'
          ? parsed.classificationExplanation
          : '',
    potentialImpact: typeof parsed.potentialImpact === 'string' ? parsed.potentialImpact : '',
    incidentReport:
      typeof parsed.incidentReport === 'string'
        ? parsed.incidentReport
        : typeof parsed.executiveSummary === 'string'
          ? parsed.executiveSummary
          : '',
    executiveSummary: typeof parsed.executiveSummary === 'string' ? parsed.executiveSummary : '',
    dataLimitations: Array.isArray(parsed.dataLimitations) ? parsed.dataLimitations : [],
  };
}
