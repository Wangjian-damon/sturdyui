import coverCompilers from '../assets/cover-compilers.png';
import coverCraft from '../assets/cover-craft.png';
import coverFieldnotes from '../assets/cover-fieldnotes.png';
import coverSignal from '../assets/cover-signal.png';

export type TabId = 'discover' | 'player' | 'clips';

export type TopicFilter = 'All' | 'Systems' | 'Design' | 'Indie' | 'Science';

export type ClipTagFilter = 'All' | 'Quotes' | 'Takeaways' | 'Actions';

export type ClipCategory = 'Quotes' | 'Takeaways' | 'Actions';

export type ClipCardTone = 'periwinkle' | 'amber' | 'lilac' | 'white';

export type SleepTimerId = 'off' | '10m' | '15m' | '30m' | 'chapter';

export type EchoIconName =
  | 'discover'
  | 'player'
  | 'clips'
  | 'play'
  | 'pause'
  | 'rewind'
  | 'forward'
  | 'bookmark'
  | 'bookmarkFilled'
  | 'moon'
  | 'plus'
  | 'close'
  | 'check'
  | 'star'
  | 'starFilled'
  | 'copy'
  | 'chevronRight'
  | 'wave'
  | 'clock'
  | 'sliders';

export interface EpisodeChapter {
  id: string;
  timestamp: string;
  startSec: number;
  title: string;
  durationLabel: string;
  progressRatio: number;
}

export interface PodcastEpisode {
  id: string;
  code: string;
  title: string;
  queueTitle?: string;
  show: string;
  hosts: string;
  topic: Exclude<TopicFilter, 'All'>;
  durationMin: number;
  durationSec: number;
  cover: string;
  bookmarked: boolean;
  chapters: EpisodeChapter[];
}

export interface SeriesEpisodeItem {
  id: string;
  numberLabel: string;
  title: string;
  durationMin: number;
  publishedLabel: string;
  queued: boolean;
}

export interface ClipNoteItem {
  id: string;
  timestamp: string;
  timestampSec: number;
  episodeId: string;
  sourceLabel: string;
  quote: string;
  category: ClipCategory;
  tone: ClipCardTone;
  starred: boolean;
}

export interface SleepTimerOption {
  id: SleepTimerId;
  label: string;
  shortLabel: string;
  hint: string;
}

export const TOPIC_FILTERS: readonly TopicFilter[] = [
  'All',
  'Systems',
  'Design',
  'Indie',
  'Science',
];

export const CLIP_TAG_FILTERS: readonly ClipTagFilter[] = [
  'All',
  'Quotes',
  'Takeaways',
  'Actions',
];

export const PLAYBACK_SPEEDS: readonly number[] = [1.0, 1.25, 1.5, 1.75, 2.0];

export const SLEEP_TIMER_OPTIONS: readonly SleepTimerOption[] = [
  {
    id: 'off',
    label: 'Timer Off',
    shortLabel: 'Sleep',
    hint: 'Continue seamlessly through your Up Next queue',
  },
  {
    id: '10m',
    label: '10 minutes',
    shortLabel: '10m',
    hint: 'Fade out gently after ten minutes of playback',
  },
  {
    id: '15m',
    label: '15 minutes',
    shortLabel: '15m',
    hint: 'Quick wind-down before lights out',
  },
  {
    id: '30m',
    label: '30 minutes',
    shortLabel: '30m',
    hint: 'Half-hour listening window with 4s soft fade',
  },
  {
    id: 'chapter',
    label: 'End of current chapter',
    shortLabel: 'Ch. end',
    hint: 'Pause automatically right before the next chapter marker',
  },
];

export const DEFAULT_CHAPTERS: readonly EpisodeChapter[] = [
  {
    id: 'ch-open',
    timestamp: '00:00',
    startSec: 0,
    title: 'Cold Open',
    durationLabel: '9m 15s',
    progressRatio: 0.14,
  },
  {
    id: 'ch-fluid',
    timestamp: '09:15',
    startSec: 555,
    title: 'Fluid Rows vs Fixed Grids',
    durationLabel: '13m 25s',
    progressRatio: 0.38,
  },
  {
    id: 'ch-motion',
    timestamp: '22:40',
    startSec: 1360,
    title: 'Motion Budgets',
    durationLabel: '13m 25s',
    progressRatio: 0.68,
  },
  {
    id: 'ch-mailbag',
    timestamp: '36:05',
    startSec: 2165,
    title: 'Listener Mailbag',
    durationLabel: '8m 15s',
    progressRatio: 0.94,
  },
];

export const EDITORS_PICK_EPISODE: PodcastEpisode = {
  id: 'ep-compilers-28',
  code: 'Ep. 28',
  title: 'Compilers at Scale',
  show: 'Systems Tape · Bytecode & Passes',
  hosts: 'Arjun Rao & Hannah Kim',
  topic: 'Systems',
  durationMin: 42,
  durationSec: 2520,
  cover: coverCompilers,
  bookmarked: true,
  chapters: [
    {
      id: 'ch-open',
      timestamp: '00:00',
      startSec: 0,
      title: 'Cold Open',
      durationLabel: '8m 10s',
      progressRatio: 0.16,
    },
    {
      id: 'ch-fluid',
      timestamp: '08:10',
      startSec: 490,
      title: 'Linear IR & Cache Locality',
      durationLabel: '14m 20s',
      progressRatio: 0.42,
    },
    {
      id: 'ch-motion',
      timestamp: '22:30',
      startSec: 1350,
      title: 'Incremental Rebuilds',
      durationLabel: '12m 15s',
      progressRatio: 0.72,
    },
    {
      id: 'ch-mailbag',
      timestamp: '34:45',
      startSec: 2085,
      title: 'Tooling Q&A',
      durationLabel: '7m 15s',
      progressRatio: 0.95,
    },
  ],
};

export const FEATURED_SERIES = {
  id: 'series-craft',
  title: 'Craft & Constraint',
  eyebrow: 'Featured Series',
  episodeCount: 8,
  host: 'Hosted by Nadia Cho',
  summary: 'Eight intimate studio talks on typography, audio interfaces, and durable software.',
  cover: coverCraft,
  episodes: [
    {
      id: 'sr-01',
      numberLabel: 'Ep. 01',
      title: 'Why 4pt Grids Hold Under Pressure',
      durationMin: 34,
      publishedLabel: 'Oct 04',
      queued: true,
    },
    {
      id: 'sr-02',
      numberLabel: 'Ep. 02',
      title: 'Designing Audio Scrubber Detents',
      durationMin: 28,
      publishedLabel: 'Oct 11',
      queued: false,
    },
    {
      id: 'sr-03',
      numberLabel: 'Ep. 03',
      title: 'Editorial Color Blocking Without Noise',
      durationMin: 41,
      publishedLabel: 'Oct 18',
      queued: false,
    },
    {
      id: 'sr-04',
      numberLabel: 'Ep. 04',
      title: 'Monospace Timestamps & Human Scanning',
      durationMin: 31,
      publishedLabel: 'Oct 25',
      queued: false,
    },
    {
      id: 'sr-05',
      numberLabel: 'Ep. 05',
      title: 'Four Inks on Bright Studio Paper',
      durationMin: 37,
      publishedLabel: 'Nov 01',
      queued: true,
    },
    {
      id: 'sr-06',
      numberLabel: 'Ep. 06',
      title: 'Offline-First Pocket Players',
      durationMin: 26,
      publishedLabel: 'Nov 08',
      queued: false,
    },
    {
      id: 'sr-07',
      numberLabel: 'Ep. 07',
      title: 'Acoustic Echo & Room Physics',
      durationMin: 36,
      publishedLabel: 'Nov 15',
      queued: true,
    },
    {
      id: 'sr-08',
      numberLabel: 'Ep. 08',
      title: 'Calm Notifications for Daily Listeners',
      durationMin: 29,
      publishedLabel: 'Nov 22',
      queued: false,
    },
  ] as SeriesEpisodeItem[],
};

export const INITIAL_QUEUE_EPISODES: readonly PodcastEpisode[] = [
  {
    id: 'ep-signal-14',
    code: 'Ep. 14',
    title: 'Ep. 14 · Why Layouts Break on Real Data',
    queueTitle: 'Why Layouts Break on Data',
    show: 'Signal & Surface',
    hosts: 'Maren Lind & Dev Patel',
    topic: 'Design',
    durationMin: 44,
    durationSec: 2660,
    cover: coverSignal,
    bookmarked: true,
    chapters: DEFAULT_CHAPTERS.map((c) => ({ ...c })),
  },
  {
    id: 'ep-fieldnotes-19',
    code: 'Ep. 19',
    title: 'Shipping Small Audio Engines',
    show: 'Field Notes FM',
    hosts: 'Tomasz Kowalski',
    topic: 'Indie',
    durationMin: 29,
    durationSec: 1740,
    cover: coverFieldnotes,
    bookmarked: false,
    chapters: DEFAULT_CHAPTERS.map((c) => ({ ...c })),
  },
  {
    id: 'ep-craft-07',
    code: 'Ep. 07',
    title: 'Acoustic Echo & Room Physics',
    show: 'Craft & Constraint',
    hosts: 'Nadia Cho & Dr. Mei Lin',
    topic: 'Science',
    durationMin: 36,
    durationSec: 2160,
    cover: coverCraft,
    bookmarked: true,
    chapters: DEFAULT_CHAPTERS.map((c) => ({ ...c })),
  },
];

export const INITIAL_CLIPS: readonly ClipNoteItem[] = [
  {
    id: 'clip-01',
    timestamp: '14:22',
    timestampSec: 862,
    episodeId: 'ep-signal-14',
    sourceLabel: 'Signal & Surface · Ep. 14',
    quote:
      'Real strings never match the mockup; if a row breaks at 320pt, the layout was only a poster.',
    category: 'Quotes',
    tone: 'periwinkle',
    starred: true,
  },
  {
    id: 'clip-02',
    timestamp: '28:04',
    timestampSec: 1684,
    episodeId: 'ep-compilers-28',
    sourceLabel: 'Compilers at Scale · Ep. 28',
    quote:
      'Fast feedback loops beat clever caches—keep the hot pass linear and deterministic.',
    category: 'Takeaways',
    tone: 'amber',
    starred: false,
  },
  {
    id: 'clip-03',
    timestamp: '22:40',
    timestampSec: 1360,
    episodeId: 'ep-signal-14',
    sourceLabel: 'Signal & Surface · Ep. 14',
    quote:
      'Audit every sheet exit duration against its entrance; dismissals should snap away faster.',
    category: 'Actions',
    tone: 'lilac',
    starred: true,
  },
  {
    id: 'clip-04',
    timestamp: '07:51',
    timestampSec: 471,
    episodeId: 'ep-craft-07',
    sourceLabel: 'Craft & Constraint · Ep. 05',
    quote:
      'Four calibrated editorial inks create louder hierarchy than twelve tentative tints.',
    category: 'Quotes',
    tone: 'white',
    starred: false,
  },
];

export function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
