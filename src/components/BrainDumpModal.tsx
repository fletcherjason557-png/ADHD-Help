import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Car,
  Check,
  Loader2,
  Mic,
  Plus,
  RotateCcw,
  Sparkles,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import type {
  BrainDumpDraftTask,
  EnergyLevel,
  RecurrenceRule,
  TaskCategory,
  TimeBlock,
} from '../types';
import { buildOfflineBrainDumpDrafts, makeId } from '../lib/store';
import { fromDateTimeLocalInput, toDateTimeLocalInput } from '../lib/dates';

interface BrainDumpModalProps {
  isOpen: boolean;
  autoStartVoice?: boolean;
  initialText?: string;
  autoAnalyzeOnOpen?: boolean;
  autoOrganizeVoiceDefault?: boolean;
  initialDrafts?: BrainDumpDraftTask[];
  initialEncouragement?: string | null;
  onOpenSiriSetup?: () => void;
  activeDailyCount: number;
  dailyCap: number;
  onClose: () => void;
  onCommitTasks: (drafts: BrainDumpDraftTask[]) => void;
}

const DRAFT_STORAGE_KEY = 'hearth_brain_dump_draft_v1';
const MAX_DUMP_CHARS = 4000;
const MAX_RECORDING_SECONDS = 120;

const EXAMPLE_DUMP =
  "My head is full today—I still haven't filed my expense report from last month and I'm dreading it. I also need to reply to Sam's email about Thursday's meeting by 4pm, clear off my desk before I start working, buy oat milk and coffee beans, and finally schedule my car oil change.";

function pickSupportedAudioMime(): string {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return 'audio/mp4';
  }
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const isSafariOrIos =
    /iPad|iPhone|iPod/.test(ua) || (/Safari/.test(ua) && !/Chrome|Chromium|Edg/.test(ua));
  const candidates = isSafariOrIos
    ? ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg']
    : ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus', 'audio/ogg'];
  for (const candidate of candidates) {
    if (MediaRecorder.isTypeSupported(candidate)) {
      return candidate;
    }
  }
  return '';
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result ?? '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Could not read recorded audio.'));
    reader.readAsDataURL(blob);
  });
}

function formatRecordingDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function BrainDumpModal({
  isOpen,
  autoStartVoice = false,
  initialText = '',
  autoAnalyzeOnOpen = false,
  autoOrganizeVoiceDefault = false,
  initialDrafts,
  initialEncouragement = null,
  onOpenSiriSetup,
  activeDailyCount,
  dailyCap,
  onClose,
  onCommitTasks,
}: BrainDumpModalProps) {
  const [dumpText, setDumpText] = useState(() => {
    if (typeof window === 'undefined') return '';
    try {
      return window.sessionStorage.getItem(DRAFT_STORAGE_KEY) ?? '';
    } catch {
      return '';
    }
  });
  const [autoOrganizeVoice, setAutoOrganizeVoice] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [encouragement, setEncouragement] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<BrainDumpDraftTask[]>([]);

  // Voice-to-text state
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [audioLevels, setAudioLevels] = useState<number[]>([0.2, 0.3, 0.25, 0.35, 0.2]);
  const [voiceNote, setVoiceNote] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const cancelRecordingRef = useRef(false);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const autoVoiceTriggeredRef = useRef(false);
  const openInitAppliedRef = useRef(false);
  const dumpTextRef = useRef(dumpText);
  dumpTextRef.current = dumpText;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      if (dumpText) {
        window.sessionStorage.setItem(DRAFT_STORAGE_KEY, dumpText);
      } else {
        window.sessionStorage.removeItem(DRAFT_STORAGE_KEY);
      }
    } catch {
      // ignore
    }
  }, [dumpText]);

  const cleanupMediaResources = useCallback(() => {
    if (animFrameRef.current !== null) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    mediaRecorderRef.current = null;
  }, []);

  const cancelVoiceRecording = useCallback(() => {
    cancelRecordingRef.current = true;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    cleanupMediaResources();
    setIsRecording(false);
    setRecordingSeconds(0);
  }, [cleanupMediaResources]);

  const runAnalyzeWithText = useCallback(
    async (textToAnalyze: string) => {
      const cleaned = textToAnalyze.trim();
      if (!cleaned) {
        setError('Type or speak whatever is swirling in your head first.');
        return;
      }
      if (cleaned.length > MAX_DUMP_CHARS) {
        setError(`Brain dump is too long (${cleaned.length}/${MAX_DUMP_CHARS} characters).`);
        return;
      }

      setLoading(true);
      setError(null);
      setEncouragement(null);

      try {
        const response = await fetch('/api/ai/brain-dump', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            dumpText: cleaned,
            activeDailyCount,
            dailyCap,
          }),
        });
        const data = await response.json();

        if (!response.ok) {
          setError(data?.error || 'Could not organize your brain dump right now.');
          setLoading(false);
          return;
        }

        const rawItems = Array.isArray(data.tasks) ? data.tasks : [];
        const parsedTasks: BrainDumpDraftTask[] = rawItems.map(
          (t: {
            title: string;
            notes?: string;
            category: TaskCategory;
            estimatedMinutes: number;
            energyLevel?: EnergyLevel;
            recurrence?: RecurrenceRule;
            dueLabel?: string;
            dueDate?: string;
            timeBlock?: TimeBlock;
            microSteps: { label: string; minutes: number }[];
          }) => ({
            tempId: makeId('draft'),
            selected: true,
            title: t.title,
            notes: t.notes || '',
            category: t.category,
            estimatedMinutes: t.estimatedMinutes,
            energyLevel: t.energyLevel || 'steady',
            recurrence: t.recurrence || 'none',
            dueLabel: t.dueLabel || '',
            dueDate: t.dueDate || undefined,
            timeBlock: t.timeBlock || 'anytime',
            microSteps: t.microSteps.map((s) => ({
              id: makeId('dstep'),
              label: s.label,
              minutes: s.minutes,
            })),
          })
        );

        if (parsedTasks.length === 0) {
          setError(
            'No clear tasks were detected. Try writing or speaking a sentence or two about what you want to get done.'
          );
        } else {
          setDrafts(parsedTasks);
          setEncouragement(data.encouragement || null);
        }
      } catch {
        setError('Network error while connecting to the AI organizer. Please try again.');
      } finally {
        setLoading(false);
      }
    },
    [activeDailyCount, dailyCap]
  );

  const transcribeBlob = useCallback(
    async (blob: Blob, mimeType: string) => {
      setIsTranscribing(true);
      setError(null);
      setVoiceNote(null);

      try {
        const audioBase64 = await blobToBase64(blob);
        const response = await fetch('/api/ai/transcribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            audioBase64,
            mimeType: mimeType || blob.type || 'audio/webm',
          }),
        });
        const data = await response.json();

        if (!response.ok) {
          setError(data?.error || 'Could not transcribe that recording right now.');
          return;
        }

        const transcript = typeof data.transcript === 'string' ? data.transcript.trim() : '';
        if (transcript) {
          const prev = dumpTextRef.current.trim();
          const combined = prev ? `${prev}\n${transcript}` : transcript;
          setDumpText(combined);
          if (autoOrganizeVoice) {
            setVoiceNote('Transcribed! Organizing into tasks...');
            void runAnalyzeWithText(combined);
          } else {
            setVoiceNote('Voice note added to your Brain Dump. Edit anything or tap Break Into Tasks.');
          }
        }
      } catch {
        setError('Network error while transcribing your voice note. Please try again.');
      } finally {
        setIsTranscribing(false);
      }
    },
    [autoOrganizeVoice, runAnalyzeWithText]
  );

  const handleStartRecording = useCallback(async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setError('Microphone recording is not supported in this browser.');
      return;
    }

    setError(null);
    setVoiceNote(null);
    cancelRecordingRef.current = false;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      const mimeType = pickSupportedAudioMime();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const wasCanceled = cancelRecordingRef.current;
        const recordedType = recorder.mimeType || mimeType || 'audio/webm';
        const audioBlob = new Blob(chunksRef.current, { type: recordedType });
        chunksRef.current = [];
        cleanupMediaResources();
        setIsRecording(false);
        setRecordingSeconds(0);

        if (!wasCanceled && audioBlob.size > 0) {
          void transcribeBlob(audioBlob, recordedType);
        }
      };

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const audioCtx = new AudioCtx();
        if (audioCtx.state === 'suspended') {
          void audioCtx.resume().catch(() => {});
        }
        audioCtxRef.current = audioCtx;
        const source = audioCtx.createMediaStreamSource(stream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 64;
        source.connect(analyser);
        const dataArray = new Uint8Array(analyser.frequencyBinCount);

        const sampleLevels = () => {
          analyser.getByteFrequencyData(dataArray);
          const buckets = [2, 5, 9, 14, 20].map((idx) => {
            const val = dataArray[idx] ?? 0;
            return Math.max(0.18, Math.min(1, val / 170));
          });
          setAudioLevels(buckets);
          animFrameRef.current = requestAnimationFrame(sampleLevels);
        };
        animFrameRef.current = requestAnimationFrame(sampleLevels);
      }

      mediaRecorderRef.current = recorder;
      setRecordingSeconds(0);
      setIsRecording(true);
      recorder.start(250);
    } catch (err: unknown) {
      cleanupMediaResources();
      const errName = err instanceof DOMException ? err.name : '';
      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        setError('Microphone permission was denied. Allow microphone access in your browser to use voice capture.');
      } else if (errName === 'NotFoundError') {
        setError('No microphone was found on this device.');
      } else {
        setError('Could not start voice recording. Please check your microphone and try again.');
      }
    }
  }, [cleanupMediaResources, transcribeBlob]);

  const handleStopAndTranscribe = useCallback(() => {
    cancelRecordingRef.current = false;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  }, []);

  useEffect(() => {
    if (!isOpen) {
      openInitAppliedRef.current = false;
      autoVoiceTriggeredRef.current = false;
      return;
    }

    if (!openInitAppliedRef.current) {
      openInitAppliedRef.current = true;
      if (autoOrganizeVoiceDefault) {
        setAutoOrganizeVoice(true);
      }
      if (initialDrafts && initialDrafts.length > 0) {
        setDrafts(initialDrafts);
        setEncouragement(initialEncouragement);
        setError(null);
      } else if (initialText.trim()) {
        const cleaned = initialText.trim();
        setDumpText(cleaned);
        setError(null);
        setVoiceNote(null);
        if (autoAnalyzeOnOpen) {
          void runAnalyzeWithText(cleaned);
        }
      }
    }

    if (
      autoStartVoice &&
      !autoVoiceTriggeredRef.current &&
      (!initialDrafts || initialDrafts.length === 0) &&
      drafts.length === 0
    ) {
      autoVoiceTriggeredRef.current = true;
      void handleStartRecording();
    }
  }, [
    isOpen,
    autoStartVoice,
    autoOrganizeVoiceDefault,
    autoAnalyzeOnOpen,
    initialText,
    initialDrafts,
    initialEncouragement,
    drafts.length,
    handleStartRecording,
    runAnalyzeWithText,
  ]);

  useEffect(() => {
    if (!isOpen) {
      if (isRecording) {
        cancelVoiceRecording();
      }
      return;
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isRecording) cancelVoiceRecording();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, isRecording, cancelVoiceRecording, onClose]);

  useEffect(() => {
    return () => {
      cleanupMediaResources();
    };
  }, [cleanupMediaResources]);

  useEffect(() => {
    if (!isRecording) return;
    const interval = window.setInterval(() => {
      setRecordingSeconds((prev) => {
        if (prev + 1 >= MAX_RECORDING_SECONDS) {
          handleStopAndTranscribe();
          return MAX_RECORDING_SECONDS;
        }
        return prev + 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [isRecording, handleStopAndTranscribe]);

  if (!isOpen) return null;

  const handleAnalyze = () => {
    void runAnalyzeWithText(dumpText);
  };

  const toggleDraftSelected = (tempId: string) => {
    setDrafts((prev) =>
      prev.map((d) => (d.tempId === tempId ? { ...d, selected: !d.selected } : d))
    );
  };

  const updateDraftField = <K extends keyof BrainDumpDraftTask>(
    tempId: string,
    key: K,
    value: BrainDumpDraftTask[K]
  ) => {
    setDrafts((prev) =>
      prev.map((d) => (d.tempId === tempId ? { ...d, [key]: value } : d))
    );
  };

  const updateDraftStepLabel = (tempId: string, stepId: string, label: string) => {
    setDrafts((prev) =>
      prev.map((d) =>
        d.tempId === tempId
          ? {
              ...d,
              microSteps: d.microSteps.map((s) => (s.id === stepId ? { ...s, label } : s)),
            }
          : d
      )
    );
  };

  const removeDraftStep = (tempId: string, stepId: string) => {
    setDrafts((prev) =>
      prev.map((d) =>
        d.tempId === tempId
          ? { ...d, microSteps: d.microSteps.filter((s) => s.id !== stepId) }
          : d
      )
    );
  };

  const handleConfirm = () => {
    const selected = drafts.filter((d) => d.selected && d.title.trim().length > 0);
    if (selected.length === 0) return;
    onCommitTasks(selected);
    setDumpText('');
    setDrafts([]);
    setEncouragement(null);
    setError(null);
    setVoiceNote(null);
    onClose();
  };

  const selectedCount = drafts.filter((d) => d.selected).length;
  const charCount = dumpText.length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/45 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          if (isRecording) cancelVoiceRecording();
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="brain-dump-title"
        className="w-full max-w-2xl max-h-[88vh] flex flex-col bg-paper border border-stone-border rounded-2xl shadow-xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-stone-border shrink-0">
          <div>
            <h2 id="brain-dump-title" className="font-display text-xl font-semibold text-ink">
              AI Brain Dump
            </h2>
            <p className="text-xs text-umber mt-0.5">
              Type or speak messy thoughts—get calm priorities, energy tags, due times, and tiny 2–10m steps.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {onOpenSiriSetup && (
              <button
                type="button"
                onClick={() => {
                  if (isRecording) cancelVoiceRecording();
                  onClose();
                  onOpenSiriSetup();
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-stone-strong text-ink hover:bg-linen transition-colors whitespace-nowrap"
              >
                <Car className="w-3.5 h-3.5 text-sage" />
                <span className="hidden sm:inline">Hey Siri / Driving</span>
                <span className="sm:hidden">Siri</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (isRecording) cancelVoiceRecording();
                onClose();
              }}
              aria-label="Close Brain Dump"
              className="p-2 -mr-2 rounded-lg text-umber hover:text-ink hover:bg-linen transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {drafts.length === 0 ? (
            <>
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                  <label htmlFor="brain-dump-input" className="text-sm font-medium text-ink">
                    What is taking up mental space right now?
                  </label>
                  <div className="flex items-center gap-3">
                    {!isRecording && !isTranscribing && (
                      <button
                        type="button"
                        onClick={handleStartRecording}
                        disabled={loading}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-clay-soft text-clay-dark hover:bg-clay hover:text-white disabled:opacity-50 transition-colors whitespace-nowrap"
                      >
                        <Mic className="w-3.5 h-3.5" />
                        <span>Speak Brain Dump</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setDumpText(EXAMPLE_DUMP);
                        setError(null);
                        setVoiceNote(null);
                      }}
                      className="text-xs font-medium text-sage hover:text-sage-dark underline underline-offset-2 whitespace-nowrap"
                    >
                      Try an example
                    </button>
                  </div>
                </div>

                {/* Live Voice Recording Bar */}
                {isRecording && (
                  <div
                    role="status"
                    aria-live="polite"
                    className="mb-3 p-3.5 rounded-xl bg-clay-soft border border-clay/30 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex items-end gap-1 h-5 px-1" aria-hidden="true">
                        {audioLevels.map((lvl, idx) => (
                          <span
                            key={idx}
                            className="w-1 h-5 rounded-full bg-clay origin-bottom transition-transform duration-100"
                            style={{ transform: `scaleY(${lvl})` }}
                          />
                        ))}
                      </div>
                      <div>
                        <p className="text-xs font-semibold text-clay-dark">
                          Listening... talk freely at your own pace
                        </p>
                        <p className="text-xs font-mono tabular-nums text-umber">
                          Recording · {formatRecordingDuration(recordingSeconds)} / 02:00
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={cancelVoiceRecording}
                        className="px-3 py-1.5 rounded-lg text-xs font-medium text-umber hover:text-ink transition-colors whitespace-nowrap"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleStopAndTranscribe}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-clay text-white hover:bg-clay-dark transition-colors whitespace-nowrap"
                      >
                        <Square className="w-3 h-3 fill-current" />
                        <span>Stop & Transcribe</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Transcribing Status */}
                {isTranscribing && (
                  <div
                    role="status"
                    aria-live="polite"
                    className="mb-3 p-3.5 rounded-xl bg-sage-soft/80 border border-sage/25 flex items-center gap-2.5 text-xs font-medium text-sage-dark"
                  >
                    <Loader2 className="w-4 h-4 animate-spin text-sage shrink-0" />
                    <span>Transcribing your voice note into text...</span>
                  </div>
                )}

                {voiceNote && !isRecording && !isTranscribing && (
                  <p className="mb-2.5 text-xs font-medium text-sage-dark" role="status">
                    {voiceNote}
                  </p>
                )}

                <textarea
                  id="brain-dump-input"
                  rows={6}
                  autoFocus={!autoStartVoice}
                  value={dumpText}
                  onChange={(e) => setDumpText(e.target.value)}
                  onKeyDown={(e) => {
                    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && !loading && !isRecording && !isTranscribing) {
                      e.preventDefault();
                      handleAnalyze();
                    }
                  }}
                  placeholder="Write or speak everything without organizing it... e.g., answer Maria's text, finish slides by 4pm, fold laundry, call pharmacy, stop putting off tax receipts..."
                  className="w-full p-4 rounded-xl bg-cream border border-stone-border text-sm text-ink placeholder:text-umber/65 leading-relaxed resize-y"
                />

                <div className="flex flex-wrap items-center justify-between gap-2 mt-2 text-xs text-umber">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={autoOrganizeVoice}
                      onChange={(e) => setAutoOrganizeVoice(e.target.checked)}
                      className="w-3.5 h-3.5 accent-sage rounded"
                    />
                    <span>Auto-organize right after voice stops</span>
                  </label>

                  <span
                    className={`font-mono tabular-nums ${
                      charCount > MAX_DUMP_CHARS
                        ? 'text-clay font-semibold'
                        : charCount > 3600
                        ? 'text-ochre font-medium'
                        : 'text-umber'
                    }`}
                  >
                    {charCount.toLocaleString()} / {MAX_DUMP_CHARS.toLocaleString()} chars · ⌘/Ctrl+Enter
                  </span>
                </div>

                <p className="text-xs text-umber mt-2">
                  Today currently has{' '}
                  <span className="font-mono tabular-nums font-medium text-ink">
                    {activeDailyCount}/{dailyCap}
                  </span>{' '}
                  Daily Priorities filled. Extra tasks will be neatly placed in Big Projects or Later.
                </p>
              </div>

              {loading && (
                <div className="space-y-3 pt-2" aria-live="polite">
                  <div className="flex items-center gap-2 text-xs font-medium text-sage">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Sorting thoughts into calm, doable steps...</span>
                  </div>
                  {[1, 2].map((n) => (
                    <div
                      key={n}
                      className="p-4 rounded-xl border border-stone-border bg-cream/60 animate-pulse space-y-2.5"
                    >
                      <div className="h-3 w-36 bg-linen rounded" />
                      <div className="h-4 w-3/4 bg-linen rounded" />
                      <div className="h-3 w-2/3 bg-linen rounded" />
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : (
            <div className="space-y-4">
              {encouragement && (
                <p className="text-sm text-sage-dark bg-sage-soft/75 border border-sage/20 rounded-xl px-4 py-3 leading-relaxed">
                  {encouragement}
                </p>
              )}

              {drafts.length >= 4 && (() => {
                const dailyDraftCount = drafts.filter((d) => d.selected && d.category === 'daily').length;
                const laterOrProjectCount = drafts.filter((d) => d.selected && d.category !== 'daily').length;
                return (
                  <div className="p-3.5 rounded-xl bg-ochre-soft/75 border border-ochre/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
                    <span className="text-ink leading-relaxed">
                      <strong>Big capture ({drafts.length} tasks):</strong>{' '}
                      {dailyDraftCount} going to Today, {laterOrProjectCount} to Later / Projects.
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        let keptDaily = false;
                        setDrafts((prev) =>
                          prev.map((d) => {
                            if (!d.selected) return d;
                            if (!keptDaily && d.category === 'daily') {
                              keptDaily = true;
                              return d;
                            }
                            if (d.category === 'daily') {
                              return { ...d, category: 'later' };
                            }
                            return d;
                          })
                        );
                      }}
                      className="px-3 py-1.5 rounded-lg bg-paper border border-stone-strong text-ink font-semibold hover:bg-linen whitespace-nowrap self-start sm:self-center shrink-0"
                    >
                      Keep top 1 in Today, move rest to Later
                    </button>
                  </div>
                );
              })()}

              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-umber">
                  Review and tweak before adding to your list ({selectedCount} selected)
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setDrafts([]);
                    setEncouragement(null);
                  }}
                  className="inline-flex items-center gap-1 text-xs font-medium text-umber hover:text-ink"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Edit raw text</span>
                </button>
              </div>

              <div className="space-y-3">
                {drafts.map((draft) => (
                  <div
                    key={draft.tempId}
                    className={`p-4 rounded-xl border transition-colors ${
                      draft.selected
                        ? 'bg-cream/60 border-stone-strong'
                        : 'bg-paper border-stone-border opacity-55'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <button
                        type="button"
                        onClick={() => toggleDraftSelected(draft.tempId)}
                        aria-label={`Select ${draft.title}`}
                        className={`mt-1 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                          draft.selected
                            ? 'bg-sage border-sage text-white'
                            : 'border-stone-strong bg-paper text-transparent'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" strokeWidth={2.5} />
                      </button>

                      <div className="flex-1 min-w-0 space-y-2.5">
                        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                          <input
                            type="text"
                            value={draft.title}
                            onChange={(e) => updateDraftField(draft.tempId, 'title', e.target.value)}
                            className="flex-1 min-w-0 bg-paper border border-stone-border rounded-lg px-2.5 py-1.5 text-sm font-semibold text-ink"
                          />
                          <select
                            aria-label="Task category"
                            value={draft.category}
                            onChange={(e) =>
                              updateDraftField(draft.tempId, 'category', e.target.value as TaskCategory)
                            }
                            className="px-2.5 py-1.5 text-xs font-medium bg-paper border border-stone-border rounded-lg text-ink shrink-0"
                          >
                            <option value="daily">Daily Priority</option>
                            <option value="project">Big Project</option>
                            <option value="later">Later</option>
                          </select>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-xs text-umber">
                          <span className="font-mono tabular-nums">{draft.estimatedMinutes} min</span>
                          <select
                            aria-label="Energy level"
                            value={draft.energyLevel}
                            onChange={(e) =>
                              updateDraftField(
                                draft.tempId,
                                'energyLevel',
                                e.target.value as EnergyLevel
                              )
                            }
                            className="px-2 py-1 text-[11px] bg-paper border border-stone-border rounded-md text-ink"
                          >
                            <option value="low">Low Fog</option>
                            <option value="steady">Steady</option>
                            <option value="high">High Focus</option>
                          </select>
                          <select
                            aria-label="Time of day"
                            value={draft.timeBlock}
                            onChange={(e) =>
                              updateDraftField(
                                draft.tempId,
                                'timeBlock',
                                e.target.value as TimeBlock
                              )
                            }
                            className="px-2 py-1 text-[11px] bg-paper border border-stone-border rounded-md text-ink"
                          >
                            <option value="anytime">Anytime</option>
                            <option value="morning">Morning</option>
                            <option value="afternoon">Afternoon</option>
                            <option value="evening">Evening</option>
                          </select>
                          <select
                            aria-label="Recurrence"
                            value={draft.recurrence}
                            onChange={(e) =>
                              updateDraftField(
                                draft.tempId,
                                'recurrence',
                                e.target.value as RecurrenceRule
                              )
                            }
                            className="px-2 py-1 text-[11px] bg-paper border border-stone-border rounded-md text-ink"
                          >
                            <option value="none">One-time</option>
                            <option value="daily">Daily</option>
                            <option value="weekdays">Weekdays</option>
                            <option value="weekly">Weekly</option>
                          </select>
                          <input
                            type="text"
                            value={draft.dueLabel}
                            onChange={(e) => updateDraftField(draft.tempId, 'dueLabel', e.target.value)}
                            placeholder="Time / note..."
                            aria-label="Due label"
                            className="w-24 px-2 py-1 text-[11px] bg-paper border border-stone-border rounded-md text-ink"
                          />
                          <input
                            type="datetime-local"
                            value={toDateTimeLocalInput(draft.dueAt)}
                            onChange={(e) =>
                              updateDraftField(draft.tempId, 'dueAt', fromDateTimeLocalInput(e.target.value))
                            }
                            aria-label="Complete by date and time"
                            className="px-2 py-1 text-[11px] font-mono bg-paper border border-stone-border rounded-md text-ink"
                          />
                        </div>

                        {/* Un-truncated, editable micro-steps */}
                        <ul className="space-y-1.5 pt-1">
                          {draft.microSteps.map((step) => (
                            <li key={step.id} className="flex items-start gap-2 text-xs text-ink">
                              <input
                                type="text"
                                value={step.label}
                                onChange={(e) =>
                                  updateDraftStepLabel(draft.tempId, step.id, e.target.value)
                                }
                                aria-label="Edit micro-step"
                                className="flex-1 min-w-0 bg-paper border border-stone-border/80 rounded-md px-2 py-1 text-xs text-ink leading-snug"
                              />
                              <span className="text-umber font-mono tabular-nums pt-1 shrink-0">
                                {step.minutes}m
                              </span>
                              {draft.microSteps.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => removeDraftStep(draft.tempId, step.id)}
                                  aria-label="Remove micro-step"
                                  className="text-umber hover:text-clay p-1 shrink-0"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-clay-soft border border-clay/25 text-sm text-clay-dark flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <span>{error}</span>
              {dumpText.trim() && !isRecording && !isTranscribing && (
                <div className="flex items-center gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      const offlineDrafts = buildOfflineBrainDumpDrafts(
                        dumpText,
                        activeDailyCount,
                        dailyCap
                      );
                      setDrafts(offlineDrafts);
                      setEncouragement(
                        'Organized locally without AI—tweak any title, timing, or steps before adding.'
                      );
                      setError(null);
                    }}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-paper border border-clay/30 text-ink hover:bg-linen whitespace-nowrap"
                  >
                    Organize Locally
                  </button>
                  <button
                    type="button"
                    onClick={handleAnalyze}
                    className="text-xs font-semibold underline shrink-0"
                  >
                    Retry AI
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 border-t border-stone-border bg-cream/60 flex items-center justify-end gap-3 shrink-0">
          <button
            type="button"
            onClick={() => {
              if (isRecording) cancelVoiceRecording();
              onClose();
            }}
            className="px-4 py-2 rounded-lg text-sm font-medium text-umber hover:text-ink transition-colors whitespace-nowrap"
          >
            Cancel
          </button>

          {drafts.length === 0 ? (
            <button
              type="button"
              onClick={handleAnalyze}
              disabled={
                loading ||
                isRecording ||
                isTranscribing ||
                !dumpText.trim() ||
                charCount > MAX_DUMP_CHARS
              }
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold bg-sage text-white hover:bg-sage-dark disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Organizing...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>Break Into Tasks</span>
                </>
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={handleConfirm}
              disabled={selectedCount === 0}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold bg-sage text-white hover:bg-sage-dark disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>
                Add {selectedCount} {selectedCount === 1 ? 'Task' : 'Tasks'}
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
