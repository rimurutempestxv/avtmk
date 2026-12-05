import type {
  CalculationResult,
  EvidenceRecordDTO,
  ResearchFindingOutput,
} from "@/src/shared/types";

const DISALLOWED_CAUSAL_PATTERNS = [
  /\bwash\s+trading\b/i,
  /\binsider\s+(trading|activity)\b/i,
  /\bmarket\s+manipulation\b/i,
  /\bwhale\s+manipulation\b/i,
  /\bguaranteed\s+(return|profit|gain|price)\b/i,
];

export interface FindingValidationSummary {
  validatedFindings: ResearchFindingOutput[];
  rejectedCount: number;
  validationNotes: string[];
}

/**
 * Backend evidence & numeric-claim validator (Blueprint §8.4 & §9.3).
 * Ensures every finding maps to real backend evidence/calculation IDs,
 * rejects invented IDs, and prevents unverified manipulation/guarantee claims.
 */
export function validateFindingsAgainstEvidence(params: {
  findings: ResearchFindingOutput[];
  evidence: EvidenceRecordDTO[];
  calculations: CalculationResult[];
}): FindingValidationSummary {
  const validEvidenceIds = new Set(params.evidence.map((e) => e.id));
  const calcMap = new Map<string, CalculationResult>();
  for (const c of params.calculations) {
    if (c.id) {
      calcMap.set(c.id, c);
    }
  }

  const validatedFindings: ResearchFindingOutput[] = [];
  const validationNotes: string[] = [];
  let rejectedCount = 0;

  for (let i = 0; i < params.findings.length; i++) {
    const raw = params.findings[i]!;
    const statement = raw.statement.trim();

    if (!statement) {
      rejectedCount += 1;
      continue;
    }

    // 1. Policy check: reject unsupported manipulation/insider/guaranteed-return claims
    const violatesPolicy = DISALLOWED_CAUSAL_PATTERNS.some((re) =>
      re.test(statement)
    );
    if (violatesPolicy) {
      rejectedCount += 1;
      validationNotes.push(
        `Finding "${raw.id}" was removed because it contained unsupported causal, manipulation, or guaranteed-prediction language.`
      );
      continue;
    }

    // 2. Filter out any evidence IDs not created by the backend
    const validLinkedIds = raw.evidenceIds.filter((id) =>
      validEvidenceIds.has(id)
    );
    const hadUnknownEvidence = validLinkedIds.length !== raw.evidenceIds.length;
    if (hadUnknownEvidence) {
      validationNotes.push(
        `Stripped unknown evidence ID(s) from finding "${raw.id}".`
      );
    }

    // 3. Validate linked calculation ID if provided
    let calculationId = raw.calculationId;
    let classification = raw.classification;
    let limitations = raw.limitations;

    if (calculationId) {
      const calc = calcMap.get(calculationId);
      if (!calc) {
        validationNotes.push(
          `Finding "${raw.id}" referenced unknown calculation ID "${calculationId}"; reference removed.`
        );
        calculationId = undefined;
      } else {
        // Ensure calculation's evidence IDs are attached
        for (const evId of calc.evidenceIds) {
          if (validEvidenceIds.has(evId) && !validLinkedIds.includes(evId)) {
            validLinkedIds.push(evId);
          }
        }

        if (calc.status === "UNAVAILABLE" && classification === "VERIFIED") {
          classification = "UNAVAILABLE";
          limitations =
            limitations ??
            calc.limitation ??
            "Underlying backend calculation was unavailable.";
        }
      }
    }

    // 4. Every VERIFIED finding MUST have at least one valid backend evidence ID
    if (classification === "VERIFIED" && validLinkedIds.length === 0) {
      classification = "UNAVAILABLE";
      limitations =
        limitations ??
        "Claim could not be verified against a backend evidence record.";
      validationNotes.push(
        `Downgraded finding "${raw.id}" from VERIFIED to UNAVAILABLE due to missing backend evidence reference.`
      );
    }

    // 5. Numeric check: if statement contains numbers and is NOT UNAVAILABLE, ensure valid evidence exists
    const containsDigits = /\d/.test(statement);
    if (
      containsDigits &&
      classification !== "UNAVAILABLE" &&
      validLinkedIds.length === 0
    ) {
      rejectedCount += 1;
      validationNotes.push(
        `Removed ungrounded numeric finding "${raw.id}" with no valid backend evidence IDs.`
      );
      continue;
    }

    validatedFindings.push({
      id: raw.id || `f_${String(validatedFindings.length + 1).padStart(3, "0")}`,
      statement,
      classification,
      ...(calculationId ? { calculationId } : {}),
      evidenceIds: validLinkedIds,
      ...(limitations ? { limitations } : {}),
      displayOrder: validatedFindings.length,
    });
  }

  return {
    validatedFindings,
    rejectedCount,
    validationNotes,
  };
}
