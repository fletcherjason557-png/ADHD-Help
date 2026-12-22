import type { SiriInboxItem, TaskCategory, EnergyLevel, RecurrenceRule, TimeBlock } from '../types';

export interface SiriBrainDumpResponse {
  ok: boolean;
  itemId?: string;
  taskCount?: number;
  taskTitles?: string[];
  encouragement?: string;
  spokenResponse: string;
  usedFallback?: boolean;
  error?: string;
  tasks?: Array<{
    title: string;
    notes: string;
    category: TaskCategory;
    energyLevel: EnergyLevel;
    dueLabel: string;
    timeBlock: TimeBlock;
    recurrence: RecurrenceRule;
    estimatedMinutes: number;
    microSteps: { label: string; minutes: number }[];
  }>;
}

export interface SiriStatusSummary {
  activeTasksCount: number;
  dailyRemainingCount: number;
  completedTodayCount: number;
  nextTaskTitle?: string;
  nextStepLabel?: string;
  nextStepMinutes?: number;
}

export async function fetchSiriInbox(code: string): Promise<SiriInboxItem[]> {
  const cleaned = code.trim().toLowerCase();
  if (cleaned.length < 4) return [];
  const res = await fetch(`/api/siri/inbox/${encodeURIComponent(cleaned)}`);
  if (!res.ok) return [];
  const data = await res.json();
  return Array.isArray(data?.items) ? data.items : [];
}

export async function ackSiriInbox(
  code: string,
  itemIds: string[]
): Promise<{ ok: boolean; remaining: number }> {
  const cleaned = code.trim().toLowerCase();
  if (cleaned.length < 4) return { ok: false, remaining: 0 };
  const res = await fetch(`/api/siri/inbox/${encodeURIComponent(cleaned)}/ack`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ itemIds }),
  });
  if (!res.ok) return { ok: false, remaining: 0 };
  const data = await res.json();
  return { ok: Boolean(data?.ok), remaining: Number(data?.remaining) || 0 };
}

export async function sendSiriBrainDump(
  code: string,
  text: string
): Promise<SiriBrainDumpResponse> {
  const res = await fetch('/api/siri/brain-dump', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code: code.trim().toLowerCase(), text: text.trim() }),
  });
  const data = (await res.json()) as SiriBrainDumpResponse;
  return data;
}

export async function syncSiriListStatus(
  code: string,
  summary: SiriStatusSummary
): Promise<void> {
  const cleaned = code.trim().toLowerCase();
  if (cleaned.length < 4) return;
  try {
    await fetch(`/api/siri/status/${encodeURIComponent(cleaned)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(summary),
    });
  } catch {
    // Silent background sync failure
  }
}

export function isSpeechSynthesisSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function stopSpeaking(): void {
  if (!isSpeechSynthesisSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore
  }
}

export function speakText(text: string, onEnd?: () => void): boolean {
  if (!isSpeechSynthesisSupported() || !text.trim()) return false;
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text.trim());
    utterance.rate = 0.98;
    utterance.pitch = 1.0;
    if (onEnd) {
      utterance.onend = onEnd;
      utterance.onerror = onEnd;
    }
    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    return false;
  }
}
