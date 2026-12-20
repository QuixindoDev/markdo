import { useCallback, useEffect, useRef, useState } from 'react';
import { ConversionProgress } from './components/ConversionProgress';
import { Dropzone } from './components/Dropzone';
import { Header } from './components/Header';
import { ImpactFooter } from './components/ImpactFooter';
import { MarkdownWorkspace } from './components/MarkdownWorkspace';
import {
  ConversionCancelled,
  convertFile,
  convertPastedContent,
  runOcrOnResult,
  type ConversionResult,
} from './lib/converters';
import { loadSampleDocument } from './lib/sampleDoc';
import { addConversion, loadUsageStats, resetUsageStats } from './lib/usageStats';

/** Keeps the bar on screen long enough to read, even for instant conversions. */
const MIN_PROGRESS_MS = 700;
const MAX_FILES_PER_BATCH = 25;
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

interface ProgressState {
  title: string;
  fileName: string;
  fraction: number;
  label: string;
}

const errorText = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message : fallback;

export function App() {
  const [results, setResults] = useState<ConversionResult[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [progress, setProgress] = useState<ProgressState | null>(null);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [usage, setUsage] = useState(loadUsageStats);
  // Size of documents converted in this tab. Memory only: nothing is stored.
  const [sessionBytes, setSessionBytes] = useState(0);
  const busyRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const resultsRef = useRef(results);
  const nextId = useRef(1);
  resultsRef.current = results;

  const addResults = useCallback(
    (converted: ConversionResult[]) => {
      const withIds = converted.map((r) => ({ ...r, id: `r${nextId.current++}` }));
      setActiveIndex(resultsRef.current.length);
      setResults((prev) => [...prev, ...withIds]);
      setSummaryOpen(true);
      // The built-in sample is a demo, not the user's work.
      let totals = usage;
      let bytes = 0;
      for (const r of converted) {
        if (!r.isSample) {
          totals = addConversion(totals, r.metrics.savedTokens);
          bytes += r.fileSizeBytes;
        }
      }
      setUsage(totals);
      if (bytes > 0) setSessionBytes((n) => n + bytes);
    },
    [usage]
  );

  /** Runs one job with the progress screen, a minimum duration and cancel support. */
  const runJob = useCallback(
    async (job: (signal: AbortSignal) => Promise<void>) => {
      if (busyRef.current) return;
      busyRef.current = true;
      const controller = new AbortController();
      abortRef.current = controller;
      setErrorMessage(null);
      try {
        await job(controller.signal);
      } catch (error) {
        if (!(error instanceof ConversionCancelled)) {
          setErrorMessage(errorText(error, 'Unable to convert the file.'));
        }
      } finally {
        setProgress(null);
        abortRef.current = null;
        busyRef.current = false;
      }
    },
    []
  );

  const handleFilesSelected = useCallback(
    (files: File[]) =>
      runJob(async (signal) => {
        const list = files.slice(0, MAX_FILES_PER_BATCH);
        const skipped = files.length - list.length;
        const startedAt = performance.now();
        const converted: ConversionResult[] = [];
        const failures: string[] = [];

        for (let i = 0; i < list.length; i++) {
          const file = list[i];
          const prefix = list.length > 1 ? `File ${i + 1} of ${list.length} · ` : '';
          const show = (fraction: number, label: string) =>
            setProgress({
              title: 'Converting on this device',
              fileName: file.name,
              fraction: (i + fraction) / list.length,
              label: prefix + label,
            });
          show(0, 'Starting');
          try {
            converted.push(await convertFile(file, { signal, onProgress: show }));
          } catch (error) {
            if (error instanceof ConversionCancelled) throw error;
            failures.push(
              error instanceof Error && error.message.includes(file.name)
                ? error.message
                : `${file.name}: ${errorText(error, 'could not be converted.')}`
            );
          }
        }

        const last = list[list.length - 1];
        setProgress({ title: 'Converting on this device', fileName: last.name, fraction: 1, label: 'Done' });
        await wait(Math.max(0, MIN_PROGRESS_MS - (performance.now() - startedAt)) + 250);
        if (converted.length > 0) addResults(converted);

        const notes = [...failures];
        if (skipped > 0) notes.push(`${skipped} more files were skipped (limit: ${MAX_FILES_PER_BATCH} at a time).`);
        if (notes.length > 0) setErrorMessage(notes.join('\n'));
      }),
    [runJob, addResults]
  );

  const handleRunOcr = useCallback(
    (index: number) => {
      const target = resultsRef.current[index];
      if (!target) return;
      void runJob(async (signal) => {
        const startedAt = performance.now();
        const updated = await runOcrOnResult(target, {
          signal,
          onProgress: (fraction, label) =>
            setProgress({
              title: 'Reading text on this device',
              fileName: target.fileName,
              fraction,
              label,
            }),
        });
        await wait(Math.max(0, MIN_PROGRESS_MS - (performance.now() - startedAt)));
        setResults((prev) => prev.map((r) => (r.id === target.id ? { ...updated, id: target.id } : r)));
        setActiveIndex(index);
        setSummaryOpen(true);
      });
    },
    [runJob]
  );

  const handleLoadSample = useCallback(async () => {
    addResults([await loadSampleDocument()]);
  }, [addResults]);

  // Global Ctrl+V / Cmd+V paste support (files, HTML, or plain text)
  useEffect(() => {
    const handlePaste = async (event: ClipboardEvent) => {
      if (busyRef.current) return;
      // Allow normal pasting inside the Markdown editor textarea
      const target = event.target as HTMLElement | null;
      if (target && target.tagName === 'TEXTAREA') return;

      const clipboardData = event.clipboardData;
      if (!clipboardData) return;

      const pastedFiles = Array.from(clipboardData.files ?? []);
      if (pastedFiles.length > 0) {
        event.preventDefault();
        void handleFilesSelected(pastedFiles);
        return;
      }

      const html = clipboardData.getData('text/html');
      const text = clipboardData.getData('text/plain');
      if (html || text) {
        event.preventDefault();
        try {
          addResults([await convertPastedContent({ html, text })]);
          setErrorMessage(null);
        } catch (error) {
          setErrorMessage(errorText(error, 'Unable to convert clipboard content.'));
        }
      }
    };

    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [handleFilesSelected, addResults]);

  // Global drag-and-drop: a file dropped outside the dropzone must not make
  // the browser navigate away and discard the session.
  useEffect(() => {
    const prevent = (event: DragEvent) => event.preventDefault();
    const handleWindowDrop = (event: DragEvent) => {
      event.preventDefault();
      if (busyRef.current) return;
      const files = Array.from(event.dataTransfer?.files ?? []);
      if (files.length > 0) void handleFilesSelected(files);
    };

    window.addEventListener('dragover', prevent);
    window.addEventListener('drop', handleWindowDrop);
    return () => {
      window.removeEventListener('dragover', prevent);
      window.removeEventListener('drop', handleWindowDrop);
    };
  }, [handleFilesSelected]);

  const resetWorkspace = () => {
    setResults([]);
    setActiveIndex(0);
    setSummaryOpen(false);
    setErrorMessage(null);
  };

  return (
    <div className="app-shell">
      <Header onLogoClick={resetWorkspace} />

      <main className="workspace-main">
        {progress ? (
          <ConversionProgress
            title={progress.title}
            fileName={progress.fileName}
            fraction={progress.fraction}
            label={progress.label}
            onCancel={() => abortRef.current?.abort()}
          />
        ) : results.length > 0 ? (
          <MarkdownWorkspace
            results={results}
            activeIndex={Math.min(activeIndex, results.length - 1)}
            onSelect={setActiveIndex}
            summaryOpen={summaryOpen}
            onOpenSummary={() => setSummaryOpen(true)}
            onCloseSummary={() => setSummaryOpen(false)}
            errorMessage={errorMessage}
            onDismissError={() => setErrorMessage(null)}
            onChangeMarkdown={(index, markdown) =>
              setResults((prev) => prev.map((r, i) => (i === index ? { ...r, markdown } : r)))
            }
            onResetToDropzone={resetWorkspace}
            onFilesSelected={(files) => void handleFilesSelected(files)}
            onRunOcr={handleRunOcr}
          />
        ) : (
          <Dropzone
            errorMessage={errorMessage}
            onDismissError={() => setErrorMessage(null)}
            onFilesSelected={(files) => void handleFilesSelected(files)}
            onLoadSample={() => void handleLoadSample()}
          />
        )}
      </main>

      <ImpactFooter
        tokensSaved={usage.tokensSaved}
        docsProcessed={usage.docsProcessed}
        sessionBytes={sessionBytes}
        onReset={() => setUsage(resetUsageStats())}
      />
    </div>
  );
}

export default App;
