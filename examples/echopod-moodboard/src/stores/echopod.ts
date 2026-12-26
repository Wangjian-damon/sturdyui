import { computed, reactive } from 'vue';
import {
  EDITORS_PICK_EPISODE,
  FEATURED_SERIES,
  INITIAL_CLIPS,
  INITIAL_QUEUE_EPISODES,
  PLAYBACK_SPEEDS,
  SLEEP_TIMER_OPTIONS,
  formatClock,
  type ClipCardTone,
  type ClipCategory,
  type ClipNoteItem,
  type ClipTagFilter,
  type EpisodeChapter,
  type PodcastEpisode,
  type SeriesEpisodeItem,
  type SleepTimerId,
  type TabId,
  type TopicFilter,
} from '../data/podcasts';

function readInitialTab(): TabId {
  if (typeof window === 'undefined') return 'discover';
  const raw = new URLSearchParams(window.location.search).get('tab');
  if (raw === 'discover' || raw === 'player' || raw === 'clips') {
    return raw;
  }
  return 'discover';
}

const TONE_CYCLE: readonly ClipCardTone[] = ['periwinkle', 'amber', 'lilac', 'white'];

const state = reactive({
  activeTab: readInitialTab() as TabId,
  weeklyMinutes: 142,
  activeTopic: 'All' as TopicFilter,
  activeClipTag: 'All' as ClipTagFilter,

  editorsPick: {
    ...EDITORS_PICK_EPISODE,
    chapters: EDITORS_PICK_EPISODE.chapters.map((c) => ({ ...c })),
  } as PodcastEpisode,

  queueEpisodes: INITIAL_QUEUE_EPISODES.map((ep) => ({
    ...ep,
    chapters: ep.chapters.map((c) => ({ ...c })),
  })) as PodcastEpisode[],

  seriesEpisodes: FEATURED_SERIES.episodes.map((item) => ({
    ...item,
  })) as SeriesEpisodeItem[],

  // Active player state (starts on Ep. 14 · Why Layouts Break on Real Data, Chapter 2)
  currentEpisodeId: 'ep-signal-14',
  activeChapterId: 'ch-fluid',
  isPlaying: true,
  elapsedSec: 555,
  speedIndex: 1, // 1.25x default per spec
  sleepTimer: 'off' as SleepTimerId,

  // Clips state
  clips: INITIAL_CLIPS.map((c) => ({ ...c })) as ClipNoteItem[],

  // Persistent always-mounted sheets
  seriesSheetOpen: false,
  sleepSheetOpen: false,
  newClipSheetOpen: false,

  // Toast feedback
  toastMessage: '',
  toastVisible: false,
});

let toastTimer: number | null = null;

function showToast(msg: string): void {
  state.toastMessage = msg;
  state.toastVisible = true;
  if (typeof window === 'undefined') return;
  if (toastTimer !== null) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    state.toastVisible = false;
    toastTimer = null;
  }, 2200);
}

export function useEchoPodStore() {
  const allEpisodes = computed<PodcastEpisode[]>(() => [
    state.editorsPick,
    ...state.queueEpisodes,
  ]);

  const filteredQueue = computed<PodcastEpisode[]>(() => {
    if (state.activeTopic === 'All') return state.queueEpisodes;
    if (state.activeTopic === 'Systems') return [state.editorsPick];
    return state.queueEpisodes.filter((ep) => ep.topic === state.activeTopic);
  });

  const currentEpisode = computed<PodcastEpisode>(
    () =>
      allEpisodes.value.find((ep) => ep.id === state.currentEpisodeId) ??
      state.queueEpisodes[0]!
  );

  const activeChapter = computed<EpisodeChapter>(() => {
    const chapters = currentEpisode.value.chapters;
    return chapters.find((ch) => ch.id === state.activeChapterId) ?? chapters[0]!;
  });

  const activeChapterIndex = computed<number>(() => {
    const idx = currentEpisode.value.chapters.findIndex(
      (ch) => ch.id === activeChapter.value.id
    );
    return idx >= 0 ? idx : 0;
  });

  const playbackSpeed = computed<number>(
    () => PLAYBACK_SPEEDS[state.speedIndex] ?? 1.25
  );

  const playbackSpeedLabel = computed<string>(() => {
    const s = playbackSpeed.value;
    return Number.isInteger(s) ? `${s.toFixed(1)}x` : `${s}x`;
  });

  const sleepTimerShortLabel = computed<string>(
    () =>
      SLEEP_TIMER_OPTIONS.find((opt) => opt.id === state.sleepTimer)?.shortLabel ??
      'Sleep'
  );

  const filteredClips = computed<ClipNoteItem[]>(() => {
    if (state.activeClipTag === 'All') return state.clips;
    return state.clips.filter((clip) => clip.category === state.activeClipTag);
  });

  const elapsedClock = computed<string>(() => formatClock(state.elapsedSec));
  const totalClock = computed<string>(() =>
    formatClock(currentEpisode.value.durationSec)
  );
  const remainingClock = computed<string>(
    () => `-${formatClock(currentEpisode.value.durationSec - state.elapsedSec)}`
  );

  function setTab(tab: TabId): void {
    state.activeTab = tab;
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('tab', tab);
      window.history.replaceState(null, '', url.toString());
    }
  }

  function setTopic(topic: TopicFilter): void {
    state.activeTopic = topic;
  }

  function setClipTag(tag: ClipTagFilter): void {
    state.activeClipTag = tag;
  }

  function playEpisode(episodeId: string, openPlayer = true): void {
    const ep = allEpisodes.value.find((item) => item.id === episodeId);
    if (!ep) return;
    if (state.currentEpisodeId === ep.id) {
      state.isPlaying = !openPlayer ? !state.isPlaying : true;
    } else {
      state.currentEpisodeId = ep.id;
      const startChapter = ep.chapters[0];
      state.activeChapterId = startChapter ? startChapter.id : 'ch-open';
      state.elapsedSec = startChapter ? startChapter.startSec : 0;
      state.isPlaying = true;
    }
    if (openPlayer) {
      setTab('player');
    }
    showToast(`Playing ${ep.title}`);
  }

  function togglePlayPause(): void {
    state.isPlaying = !state.isPlaying;
  }

  function seekBy(deltaSec: number): void {
    const next = Math.min(
      Math.max(0, state.elapsedSec + deltaSec),
      currentEpisode.value.durationSec
    );
    state.elapsedSec = next;
    // Sync active chapter based on elapsed seconds
    const chapters = currentEpisode.value.chapters;
    let matched = chapters[0];
    for (const ch of chapters) {
      if (next >= ch.startSec) matched = ch;
    }
    if (matched) {
      state.activeChapterId = matched.id;
    }
  }

  function selectChapter(chapterId: string): void {
    const found = currentEpisode.value.chapters.find((c) => c.id === chapterId);
    if (!found) return;
    state.activeChapterId = found.id;
    state.elapsedSec = found.startSec;
    state.isPlaying = true;
  }

  function cycleSpeed(): void {
    state.speedIndex = (state.speedIndex + 1) % PLAYBACK_SPEEDS.length;
    showToast(`Playback speed ${playbackSpeedLabel.value}`);
  }

  function toggleEpisodeBookmark(episodeId: string): void {
    const ep = state.queueEpisodes.find((item) => item.id === episodeId);
    if (!ep) return;
    ep.bookmarked = !ep.bookmarked;
    showToast(ep.bookmarked ? 'Saved to listening bookmarks' : 'Removed bookmark');
  }

  function toggleSeriesEpisodeQueued(seriesEpId: string): void {
    const item = state.seriesEpisodes.find((e) => e.id === seriesEpId);
    if (!item) return;
    item.queued = !item.queued;
    showToast(
      item.queued
        ? `Added ${item.numberLabel} to Up Next`
        : `Removed ${item.numberLabel} from queue`
    );
  }

  function setSleepTimer(timerId: SleepTimerId): void {
    state.sleepTimer = timerId;
    const opt = SLEEP_TIMER_OPTIONS.find((o) => o.id === timerId);
    showToast(
      timerId === 'off'
        ? 'Sleep timer turned off'
        : `Sleep timer set · ${opt?.label ?? timerId}`
    );
  }

  function toggleClipStar(clipId: string): void {
    const clip = state.clips.find((c) => c.id === clipId);
    if (!clip) return;
    clip.starred = !clip.starred;
    showToast(clip.starred ? 'Starred clip note' : 'Removed star');
  }

  function copyClipQuote(clipId: string): void {
    const clip = state.clips.find((c) => c.id === clipId);
    if (!clip) return;
    const formatted = `[${clip.timestamp}] "${clip.quote}" — ${clip.sourceLabel}`;
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(formatted).catch(() => {});
    }
    showToast(`Copied clip at ${clip.timestamp}`);
  }

  function jumpToClipTimestamp(clip: ClipNoteItem): void {
    const target = allEpisodes.value.find((ep) => ep.id === clip.episodeId);
    if (target) {
      state.currentEpisodeId = target.id;
      let matched = target.chapters[0];
      for (const ch of target.chapters) {
        if (clip.timestampSec >= ch.startSec) matched = ch;
      }
      if (matched) state.activeChapterId = matched.id;
    }
    state.elapsedSec = clip.timestampSec;
    state.isPlaying = true;
    setTab('player');
    showToast(`Jumped to ${clip.timestamp}`);
  }

  function addClipNote(payload: {
    timestamp: string;
    category: ClipCategory;
    quote: string;
  }): void {
    const cleanQuote = payload.quote.trim();
    if (!cleanQuote) return;
    const cleanTs = payload.timestamp.trim() || elapsedClock.value;
    const tone = TONE_CYCLE[state.clips.length % TONE_CYCLE.length] ?? 'periwinkle';
    const nextClip: ClipNoteItem = {
      id: `clip-${Date.now()}`,
      timestamp: cleanTs,
      timestampSec: state.elapsedSec,
      episodeId: currentEpisode.value.id,
      sourceLabel: `${currentEpisode.value.show} · ${currentEpisode.value.code}`,
      quote: cleanQuote,
      category: payload.category,
      tone,
      starred: false,
    };
    state.clips.unshift(nextClip);
    state.activeClipTag = 'All';
    state.newClipSheetOpen = false;
    showToast(`Saved clip at ${cleanTs}`);
  }

  function openSeriesSheet(): void {
    state.seriesSheetOpen = true;
  }

  function closeSeriesSheet(): void {
    state.seriesSheetOpen = false;
  }

  function openSleepSheet(): void {
    state.sleepSheetOpen = true;
  }

  function closeSleepSheet(): void {
    state.sleepSheetOpen = false;
  }

  function openNewClipSheet(): void {
    state.newClipSheetOpen = true;
  }

  function closeNewClipSheet(): void {
    state.newClipSheetOpen = false;
  }

  return {
    state,
    featuredSeries: FEATURED_SERIES,
    filteredQueue,
    currentEpisode,
    activeChapter,
    activeChapterIndex,
    playbackSpeedLabel,
    sleepTimerShortLabel,
    filteredClips,
    elapsedClock,
    totalClock,
    remainingClock,
    setTab,
    setTopic,
    setClipTag,
    playEpisode,
    togglePlayPause,
    seekBy,
    selectChapter,
    cycleSpeed,
    toggleEpisodeBookmark,
    toggleSeriesEpisodeQueued,
    setSleepTimer,
    toggleClipStar,
    copyClipQuote,
    jumpToClipTimestamp,
    addClipNote,
    openSeriesSheet,
    closeSeriesSheet,
    openSleepSheet,
    closeSleepSheet,
    openNewClipSheet,
    closeNewClipSheet,
  };
}
