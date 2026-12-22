const MONTH_DATE_COMMA_RE =
  /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2}),\s+(\d{4})\b/gi;

const DATE_COMMA_TOKEN = '__HEARTH_DATE_COMMA__';

const ACTION_START_RE =
  /^(?:(?:and|then|also|plus|finally|next|after that|afterwards)\s+)*(?:reply|respond|answer|call|ring|phone|text|message|email|dm|buy|get|grab|pick\s+up|shop|order|book|schedule|reschedule|send|submit|pay|transfer|clean|tidy|wash|wipe|clear|fold|vacuum|cook|prep|prepare|finish|complete|tackle|start|begin|write|draft|edit|review|read|check|fix|repair|cancel|update|renew|upload|download|print|sign|file|organise|organize|sort|pack|unpack|return|drop\s+off|mail|post|water|feed|walk|take|make|do|plan|set\s+up|log|backup|back\s+up|audit|refactor|deploy)\b/i;

const LEADING_CONNECTOR_RE = /^(?:and|then|also|plus|finally|next|afterwards)\s+/i;

const LEADING_FILLER_RE =
  /^(?:i\s+need\s+to|i\s+have\s+to|i\s+must|i\s+should|i\s+want\s+to|need\s+to|have\s+to|gotta|must|should|remember\s+to|don['’]t\s+forget\s+to|please\s+remember\s+to|want\s+to)\s+/i;

function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function cleanPhrase(raw: string): string {
  let out = raw.replace(/^[-*•\d.)\s]+/, '').trim();
  // Strip repeated leading connectors/fillers (e.g., "and finally need to ...")
  for (let i = 0; i < 4; i++) {
    const next = out
      .replace(LEADING_CONNECTOR_RE, '')
      .replace(LEADING_FILLER_RE, '')
      .trim();
    if (next === out) break;
    out = next;
  }
  return out.replace(/[,;]+$/, '').trim();
}

function shouldSplitCommaSegment(left: string, right: string): boolean {
  const leftWords = countWords(left);
  const rightCleaned = right.replace(LEADING_CONNECTOR_RE, '').trim();
  const rightWords = countWords(rightCleaned);
  if (leftWords === 0 || rightWords === 0) return false;

  // Don't split thousands separators (already excluded by `,\s+`) or tiny single-word noun lists
  if (ACTION_START_RE.test(right)) return true;
  if (leftWords >= 2 && rightWords >= 2) {
    // Keep short "and <noun phrase>" items merged when left doesn't contain a full second clause
    if (/^and\s+/i.test(right) && rightWords <= 2 && !ACTION_START_RE.test(rightCleaned)) {
      return false;
    }
    return true;
  }
  return false;
}

function splitSegmentByCommas(segment: string): string[] {
  const parts = segment
    .split(/,\s+/)
    .map((p) => p.trim())
    .filter(Boolean);

  if (parts.length <= 1) return parts;

  const grouped: string[] = [parts[0]];
  for (let i = 1; i < parts.length; i++) {
    const prev = grouped[grouped.length - 1];
    const curr = parts[i];
    if (shouldSplitCommaSegment(prev, curr)) {
      grouped.push(curr);
    } else {
      grouped[grouped.length - 1] = `${prev}, ${curr}`;
    }
  }
  return grouped;
}

/**
 * Splits a messy spoken or typed Brain Dump into clean, distinct task phrases.
 * Handles newlines, sentences, semicolons, "and also", and comma-separated action lists
 * without breaking dates like "Dec 22, 2026" or simple noun lists like "milk, eggs, and bread".
 */
export function splitBrainDumpPhrases(rawText: string, maxItems = 6): string[] {
  const normalized = rawText.replace(/\r\n?/g, '\n').trim();
  if (!normalized) return [];

  const protectedText = normalized.replace(
    MONTH_DATE_COMMA_RE,
    `$1 $2${DATE_COMMA_TOKEN} $3`
  );

  const coarseSegments = protectedText
    .split(
      /\n+|(?<=[.!?])\s+|;\s*|\b(?:and also|also need to|plus I need to|and then I need to|and then)\b/i
    )
    .map((s) => s.trim())
    .filter(Boolean);

  const result: string[] = [];
  for (const segment of coarseSegments) {
    const subParts = splitSegmentByCommas(segment);
    for (const part of subParts) {
      const restored = part.replaceAll(DATE_COMMA_TOKEN, ',');
      const cleaned = cleanPhrase(restored);
      if (cleaned.length >= 3) {
        result.push(cleaned);
      }
      if (result.length >= maxItems) {
        return result;
      }
    }
  }

  return result;
}

/**
 * Infers an ISO `dueAt` timestamp from simple spoken deadline cues relative to `now`.
 */
export function inferOfflineDueAt(phrase: string, now = new Date()): string | undefined {
  const lower = phrase.toLowerCase();

  // Explicit clock time: "by 4pm", "before 4:30 pm", "at 16:00", optionally with "today" or "tomorrow"
  const timeMatch = lower.match(
    /\b(?:(today|tomorrow)\s+)?(?:by|before|at)\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/i
  );
  if (timeMatch) {
    const dayWord = timeMatch[1];
    const hasTomorrowWord = dayWord === 'tomorrow' || /\btomorrow\b/.test(lower);
    const hasTodayWord = dayWord === 'today' || /\btoday\b/.test(lower);
    let hour = Number(timeMatch[2]);
    const minute = timeMatch[3] ? Number(timeMatch[3]) : 0;
    const meridiem = timeMatch[4]?.toLowerCase();

    if (minute >= 0 && minute <= 59) {
      if (meridiem === 'pm' && hour < 12) hour += 12;
      if (meridiem === 'am' && hour === 12) hour = 0;

      if (hour >= 0 && hour <= 23 && (meridiem || timeMatch[3])) {
        const target = new Date(
          now.getFullYear(),
          now.getMonth(),
          now.getDate(),
          hour,
          minute,
          0,
          0
        );
        if (hasTomorrowWord) {
          target.setDate(target.getDate() + 1);
        } else if (!hasTodayWord && target.getTime() <= now.getTime()) {
          target.setDate(target.getDate() + 1);
        }
        return target.toISOString();
      }
    }
  }

  if (/\btonight\b/.test(lower)) {
    const target = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 20, 0, 0, 0);
    if (target.getTime() <= now.getTime()) {
      target.setHours(22, 0, 0, 0);
    }
    return target.toISOString();
  }

  if (/\btomorrow\b/.test(lower)) {
    const hour = /\bmorning\b/.test(lower)
      ? 9
      : /\bafternoon\b/.test(lower)
      ? 14
      : /\bevening\b/.test(lower)
      ? 19
      : 17;
    const target = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, hour, 0, 0, 0);
    return target.toISOString();
  }

  return undefined;
}
