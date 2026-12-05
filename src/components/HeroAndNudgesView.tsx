import { useRef, useState } from 'react';
import {
  Award,
  Bell,
  Check,
  Download,
  Lock,
  RotateCcw,
  Shield,
  Upload,
  Volume2,
} from 'lucide-react';
import type { AppState, ChimeStyle, HeroClass, HeroProfile, NudgeSettings } from '../types';
import {
  ASSET_PATHS,
  HERO_CLASSES,
  RELICS,
  getHeroTitle,
  xpForLevel,
} from '../lib/rpg';
import {
  getBrowserNotificationPermission,
  playSoftChime,
  requestBrowserNotificationPermission,
} from '../lib/audio';
import { ResilientImage } from './ResilientImage';

interface HeroAndNudgesViewProps {
  hero: HeroProfile;
  nudgeSettings: NudgeSettings;
  fullState: AppState;
  onUpdateHero: (patch: Partial<HeroProfile>) => void;
  onUpdateNudgeSettings: (patch: Partial<NudgeSettings>) => void;
  onTriggerTestNudge: () => void;
  onImportState: (imported: AppState) => void;
  onResetAll: () => void;
}

export function HeroAndNudgesView({
  hero,
  nudgeSettings,
  fullState,
  onUpdateHero,
  onUpdateNudgeSettings,
  onTriggerTestNudge,
  onImportState,
  onResetAll,
}: HeroAndNudgesViewProps) {
  const [nameInput, setNameInput] = useState(hero.name);
  const [notifPerm, setNotifPerm] = useState(getBrowserNotificationPermission());
  const [backupMessage, setBackupMessage] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const neededXp = xpForLevel(hero.level);
  const heroTitle = getHeroTitle(hero.heroClass, hero.level);

  const handleSaveName = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = nameInput.trim();
    if (cleaned) {
      onUpdateHero({ name: cleaned });
    }
  };

  const handleRequestBrowserNotif = async () => {
    const result = await requestBrowserNotificationPermission();
    setNotifPerm(result);
    if (result === 'granted') {
      onUpdateNudgeSettings({ browserNotificationsEnabled: true });
    }
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(fullState, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `hearthquest-backup-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    setBackupMessage('Backup exported to your downloads.');
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as AppState;
        if (!parsed.hero || !Array.isArray(parsed.quests)) {
          setBackupMessage('That file does not look like a valid Hearthquest backup.');
          return;
        }
        onImportState(parsed);
        setNameInput(parsed.hero.name);
        setBackupMessage('Backup restored successfully.');
      } catch {
        setBackupMessage('Could not read that JSON file. Please check the format.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-8">
      {/* Illustrated Campfire Sanctuary Banner */}
      <section className="relative rounded-2xl overflow-hidden border border-stone-border bg-linen min-h-[210px] sm:min-h-[240px] flex items-end">
        <ResilientImage
          src={ASSET_PATHS.sanctuaryBanner}
          alt="Warm woodland campfire sanctuary illustration"
          className="absolute inset-0 w-full h-full object-cover"
          fallbackIcon="flame"
          fallbackLabel="Campfire Sanctuary"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-ink/85 via-ink/35 to-transparent" />
        <div className="relative z-10 w-full p-6 sm:p-7 flex flex-col sm:flex-row sm:items-end justify-between gap-4 text-paper">
          <div>
            <p className="text-xs font-medium text-paper/85">
              Level {hero.level} · {heroTitle}
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight mt-0.5 text-paper">
              {hero.name}’s Campfire
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-paper/90 font-mono tabular-nums">
            <span>{hero.totalXp} Total XP</span>
            <span>{hero.questsCompleted} Quests Won</span>
            <span>{hero.bossesDefeated} Bosses Defeated</span>
          </div>
        </div>
      </section>

      {/* Two-column workspace grid: Smart Nudges + Hero Identity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Smart Notifications & Gentle Nudges Panel */}
        <section
          aria-labelledby="smart-nudges-heading"
          className="lg:col-span-7 bg-paper border border-stone-border rounded-xl p-6 space-y-5"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 id="smart-nudges-heading" className="font-display text-xl font-semibold text-ink">
                Smart Notifications & Gentle Nudges
              </h2>
              <p className="text-sm text-umber mt-0.5">
                Warm check-ins that remind you to glance at your Top 3 without guilt or jarring alarms.
              </p>
            </div>
            <Bell className="w-5 h-5 text-sage shrink-0 mt-0.5" />
          </div>

          <div className="space-y-4 pt-2 border-t border-stone-border/80">
            <label className="flex items-center justify-between gap-4 cursor-pointer">
              <div>
                <span className="block text-sm font-medium text-ink">Enable gentle drift check-ins</span>
                <span className="block text-xs text-umber">
                  Checks in calmly when you have not touched a quest for a while.
                </span>
              </div>
              <input
                type="checkbox"
                checked={nudgeSettings.enabled}
                onChange={(e) => onUpdateNudgeSettings({ enabled: e.target.checked })}
                className="w-4.5 h-4.5 accent-sage rounded shrink-0"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <div>
                <label htmlFor="checkin-interval" className="block text-xs font-medium text-umber mb-1.5">
                  Check-in rhythm
                </label>
                <select
                  id="checkin-interval"
                  value={nudgeSettings.checkInIntervalMinutes}
                  onChange={(e) =>
                    onUpdateNudgeSettings({ checkInIntervalMinutes: Number(e.target.value) })
                  }
                  disabled={!nudgeSettings.enabled}
                  className="w-full px-3 py-2 text-sm bg-cream border border-stone-border rounded-lg text-ink disabled:opacity-50"
                >
                  <option value={10}>Every 10 minutes (High support)</option>
                  <option value={20}>Every 20 minutes (Balanced)</option>
                  <option value={30}>Every 30 minutes (Light touch)</option>
                  <option value={45}>Every 45 minutes (Minimal)</option>
                </select>
              </div>

              <div>
                <label htmlFor="idle-threshold" className="block text-xs font-medium text-umber mb-1.5">
                  Idle priority reminder
                </label>
                <select
                  id="idle-threshold"
                  value={nudgeSettings.idleTaskMinutes}
                  onChange={(e) =>
                    onUpdateNudgeSettings({ idleTaskMinutes: Number(e.target.value) })
                  }
                  disabled={!nudgeSettings.enabled}
                  className="w-full px-3 py-2 text-sm bg-cream border border-stone-border rounded-lg text-ink disabled:opacity-50"
                >
                  <option value={15}>After 15 minutes untouched</option>
                  <option value={30}>After 30 minutes untouched</option>
                  <option value={60}>After 60 minutes untouched</option>
                </select>
              </div>
            </div>

            {/* Chime Style */}
            <div className="pt-2">
              <label htmlFor="chime-select" className="block text-xs font-medium text-umber mb-1.5">
                Soft chime sound
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  id="chime-select"
                  value={nudgeSettings.chimeStyle}
                  onChange={(e) =>
                    onUpdateNudgeSettings({ chimeStyle: e.target.value as ChimeStyle })
                  }
                  className="flex-1 min-w-[180px] px-3 py-2 text-sm bg-cream border border-stone-border rounded-lg text-ink"
                >
                  <option value="marimba">Warm Marimba</option>
                  <option value="bowl">Singing Bowl</option>
                  <option value="harp">Soft Harp Pluck</option>
                  <option value="mute">Muted (Visual only)</option>
                </select>

                <button
                  type="button"
                  onClick={() =>
                    playSoftChime(
                      nudgeSettings.chimeStyle === 'mute' ? 'marimba' : nudgeSettings.chimeStyle,
                      'nudge'
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium border border-stone-strong text-ink hover:bg-linen transition-colors whitespace-nowrap"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>Preview Chime</span>
                </button>

                <button
                  type="button"
                  onClick={onTriggerTestNudge}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-sage text-white hover:bg-sage-dark transition-colors whitespace-nowrap"
                >
                  <Bell className="w-3.5 h-3.5" />
                  <span>Test Gentle Nudge</span>
                </button>
              </div>
            </div>

            {/* Browser Notifications Opt-in */}
            <div className="pt-4 border-t border-stone-border/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-ink">Desktop browser notifications</p>
                <p className="text-xs text-umber">
                  Status:{' '}
                  <strong className="text-ink font-medium">
                    {notifPerm === 'granted'
                      ? nudgeSettings.browserNotificationsEnabled
                        ? 'Enabled'
                        : 'Permitted (Paused)'
                      : notifPerm === 'denied'
                      ? 'Blocked in browser settings'
                      : notifPerm === 'unsupported'
                      ? 'Unavailable in this preview (in-app nudges active)'
                      : 'Not enabled yet'}
                  </strong>
                </p>
              </div>

              {notifPerm === 'granted' ? (
                <button
                  type="button"
                  onClick={() =>
                    onUpdateNudgeSettings({
                      browserNotificationsEnabled: !nudgeSettings.browserNotificationsEnabled,
                    })
                  }
                  className="px-3.5 py-2 rounded-lg text-xs font-medium border border-stone-strong text-ink hover:bg-linen whitespace-nowrap self-start sm:self-center"
                >
                  {nudgeSettings.browserNotificationsEnabled ? 'Pause Browser Alerts' : 'Resume Browser Alerts'}
                </button>
              ) : notifPerm === 'default' ? (
                <button
                  type="button"
                  onClick={handleRequestBrowserNotif}
                  className="px-3.5 py-2 rounded-lg text-xs font-semibold border border-stone-strong text-ink hover:bg-linen whitespace-nowrap self-start sm:self-center"
                >
                  Enable Browser Alerts
                </button>
              ) : null}
            </div>
          </div>
        </section>

        {/* Hero Profile Customization */}
        <section
          aria-labelledby="hero-identity-heading"
          className="lg:col-span-5 bg-paper border border-stone-border rounded-xl p-6 space-y-5"
        >
          <h2 id="hero-identity-heading" className="font-display text-xl font-semibold text-ink">
            Hero Profile
          </h2>

          <form onSubmit={handleSaveName} className="space-y-2">
            <label htmlFor="hero-name-input" className="block text-xs font-medium text-umber">
              Display name
            </label>
            <div className="flex items-center gap-2">
              <input
                id="hero-name-input"
                type="text"
                maxLength={32}
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                className="flex-1 min-w-0 px-3 py-2 text-sm bg-cream border border-stone-border rounded-lg text-ink"
              />
              <button
                type="submit"
                className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-ink text-paper hover:bg-ink/90 whitespace-nowrap"
              >
                Save
              </button>
            </div>
          </form>

          <div className="space-y-2">
            <p className="text-xs font-medium text-umber">Choose your class archetype</p>
            <div className="grid grid-cols-1 gap-2">
              {HERO_CLASSES.map((cls) => {
                const selected = hero.heroClass === cls.id;
                return (
                  <button
                    key={cls.id}
                    type="button"
                    onClick={() => onUpdateHero({ heroClass: cls.id as HeroClass })}
                    className={`text-left px-3.5 py-2.5 rounded-lg border transition-colors ${
                      selected
                        ? 'bg-sage-soft border-sage text-ink'
                        : 'bg-cream/50 border-stone-border text-ink hover:bg-linen/70'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold">{cls.id}</span>
                      {selected && <Check className="w-4 h-4 text-sage" />}
                    </div>
                    <p className="text-xs text-umber mt-0.5">{cls.subtitle}</p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-3 border-t border-stone-border/80 flex items-center justify-between text-xs text-umber tabular-nums">
            <span className="flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5 text-sage" />
              <span>Grace Shields: {hero.graceShields}/3</span>
            </span>
            <span className="font-mono">
              Next Lv: {neededXp - hero.currentXp} XP
            </span>
          </div>
        </section>
      </div>

      {/* Collectible Campfire Relics */}
      <section aria-labelledby="relics-heading" className="space-y-4">
        <div>
          <h2 id="relics-heading" className="font-display text-2xl font-semibold text-ink">
            Campfire Relics ({hero.unlockedRelics.length}/{RELICS.length})
          </h2>
          <p className="text-sm text-umber mt-0.5">
            Quiet keepsakes earned through steady wins—never taken away on rough days.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {RELICS.map((relic) => {
            const unlocked = hero.unlockedRelics.includes(relic.id);
            return (
              <div
                key={relic.id}
                className={`p-5 rounded-xl border ${
                  unlocked
                    ? 'bg-paper border-stone-strong'
                    : 'bg-cream/60 border-stone-border opacity-75'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className={unlocked ? 'font-semibold text-ochre' : 'text-umber'}>
                    {unlocked ? 'Unlocked' : 'Locked'}
                  </span>
                  {unlocked ? (
                    <Award className="w-4 h-4 text-ochre" />
                  ) : (
                    <Lock className="w-3.5 h-3.5 text-umber" />
                  )}
                </div>
                <h3 className="font-display text-base font-semibold text-ink mt-1.5">
                  {relic.name}
                </h3>
                <p className="text-xs text-umber mt-1 leading-relaxed">{relic.description}</p>
                <p className="text-xs text-umber/85 font-medium mt-2.5 pt-2 border-t border-stone-border/60">
                  {relic.requirement}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Local Backup & Reset */}
      <section className="bg-paper border border-stone-border rounded-xl p-6 space-y-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-ink">Data & Local Backup</h2>
          <p className="text-xs text-umber mt-0.5">
            Your quests, XP, and nudge settings are saved automatically in this browser with zero login required.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium border border-stone-strong text-ink hover:bg-linen transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export JSON Backup</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium border border-stone-strong text-ink hover:bg-linen transition-colors whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Restore Backup</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            onChange={handleImportFile}
            className="hidden"
          />

          {confirmReset ? (
            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={() => {
                  onResetAll();
                  setConfirmReset(false);
                  setBackupMessage('Fresh starter workspace restored.');
                }}
                className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-clay text-white hover:bg-clay-dark whitespace-nowrap"
              >
                Confirm Reset
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-3 py-2 rounded-lg text-xs font-medium text-umber hover:text-ink whitespace-nowrap"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium text-clay hover:bg-clay-soft/60 transition-colors whitespace-nowrap ml-auto"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Workspace</span>
            </button>
          )}
        </div>

        {backupMessage && (
          <p className="text-xs text-sage-dark font-medium" role="status">
            {backupMessage}
          </p>
        )}
      </section>
    </div>
  );
}
