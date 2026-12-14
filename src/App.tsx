import { useCallback, useEffect, useState } from 'react';
import { Dropzone } from './components/Dropzone';
import { Header } from './components/Header';
import { ImpactFooter } from './components/ImpactFooter';
import { MarkdownWorkspace } from './components/MarkdownWorkspace';
import {
  convertFile,
  convertPastedContent,
  type ConversionResult,
} from './lib/converters';
import { loadSampleDocument } from './lib/sampleDoc';
import { addConversion, loadUsageStats } from './lib/usageStats';

export function App() {
  const [result, setResult] = useState<ConversionResult | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [processingLabel, setProcessingLabel] = useState('Converting locally…');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [usage, setUsage] = useState(loadUsageStats);

  const recordConversion = useCallback((converted: ConversionResult) => {
    setResult(converted);
    setErrorMessage(null);
    // The built-in sample is a demo, not the user's work.
    if (!converted.isSample) {
      setUsage(addConversion(usage, converted.metrics.savedTokens));
    }
  }, [usage]);

  const handleFileSelected = useCallback(
    async (file: File) => {
      setIsProcessing(true);
      setProcessingLabel(`Converting ${file.name} locally…`);
      setErrorMessage(null);

      try {
        const converted = await convertFile(file);
        recordConversion(converted);
      } catch (error) {
        const msg =
          error instanceof Error ? error.message : 'Unable to parse file locally.';
        setErrorMessage(msg);
      } finally {
        setIsProcessing(false);
      }
    },
    [recordConversion]
  );

  const handleLoadSample = useCallback(() => {
    const sample = loadSampleDocument();
    recordConversion(sample);
  }, [recordConversion]);

  // Global Ctrl+V / Cmd+V paste support (files, HTML, or plain text)
  useEffect(() => {
    const handlePaste = (event: ClipboardEvent) => {
      // Allow normal pasting inside the Markdown editor textarea
      const target = event.target as HTMLElement | null;
      if (target && target.tagName === 'TEXTAREA') return;

      const clipboardData = event.clipboardData;
      if (!clipboardData) return;

      const pastedFile = clipboardData.files?.[0];
      if (pastedFile) {
        event.preventDefault();
        void handleFileSelected(pastedFile);
        return;
      }

      const html = clipboardData.getData('text/html');
      const text = clipboardData.getData('text/plain');
      if (html || text) {
        event.preventDefault();
        try {
          const converted = convertPastedContent({ html, text });
          recordConversion(converted);
        } catch (error) {
          const msg =
            error instanceof Error ? error.message : 'Unable to convert clipboard content.';
          setErrorMessage(msg);
        }
      }
    };

    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [handleFileSelected, recordConversion]);

  // Global drag-and-drop: a file dropped outside the dropzone must not make
  // the browser navigate away and discard the session.
  useEffect(() => {
    const prevent = (event: DragEvent) => event.preventDefault();
    const handleWindowDrop = (event: DragEvent) => {
      event.preventDefault();
      const file = event.dataTransfer?.files?.[0];
      if (file) void handleFileSelected(file);
    };

    window.addEventListener('dragover', prevent);
    window.addEventListener('drop', handleWindowDrop);
    return () => {
      window.removeEventListener('dragover', prevent);
      window.removeEventListener('drop', handleWindowDrop);
    };
  }, [handleFileSelected]);

  return (
    <div className="app-shell">
      <Header
        onLogoClick={() => {
          setResult(null);
          setErrorMessage(null);
        }}
      />

      <main className="workspace-main">
        {result ? (
          <MarkdownWorkspace
            result={result}
            isProcessing={isProcessing}
            processingLabel={processingLabel}
            errorMessage={errorMessage}
            onDismissError={() => setErrorMessage(null)}
            onChangeMarkdown={(nextMarkdown) =>
              setResult((prev) => (prev ? { ...prev, markdown: nextMarkdown } : null))
            }
            onResetToDropzone={() => {
              setResult(null);
              setErrorMessage(null);
            }}
            onFileSelected={(file) => {
              void handleFileSelected(file);
            }}
          />
        ) : (
          <Dropzone
            isProcessing={isProcessing}
            processingLabel={processingLabel}
            errorMessage={errorMessage}
            onDismissError={() => setErrorMessage(null)}
            onFileSelected={(file) => {
              void handleFileSelected(file);
            }}
            onLoadSample={handleLoadSample}
          />
        )}
      </main>

      <ImpactFooter
        tokensSaved={usage.tokensSaved}
        docsProcessed={usage.docsProcessed}
      />
    </div>
  );
}

export default App;
