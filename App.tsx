
import React, { useState, useCallback, useRef, useEffect } from 'react';
import Header from './components/Header';
import ResultDisplay from './components/ResultDisplay';
import { evaluateProduct } from './services/geminiService';
import { AnalysisState, ProductEvaluation } from './types';

// Extend Window interface for SpeechRecognition and AI Studio Key Selection
declare global {
  // Define AIStudio interface to match environmental requirements
  interface AIStudio {
    hasSelectedApiKey: () => Promise<boolean>;
    openSelectKey: () => Promise<void>;
  }
  interface Window {
    webkitSpeechRecognition: any;
    SpeechRecognition: any;
    // Use the AIStudio interface to satisfy TypeScript's requirement for consistent declarations
    aistudio: AIStudio;
  }
}

const HISTORY_KEY = 'trustscan_history_v1';
const THEME_KEY = 'trustscan_dark_mode';
const QUERY_PERSIST_KEY = 'trustscan_active_query';
const ERROR_PERSIST_KEY = 'trustscan_active_error';
const MAX_HISTORY = 12;
const MIN_QUERY_LENGTH = 2;
const MAX_QUERY_LENGTH = 80;

const App: React.FC = () => {
  // Initialize states from localStorage
  const [query, setQuery] = useState(() => localStorage.getItem(QUERY_PERSIST_KEY) || '');
  const [inputError, setInputError] = useState<string | null>(() => localStorage.getItem(ERROR_PERSIST_KEY));
  const [isListening, setIsListening] = useState(false);
  const [history, setHistory] = useState<ProductEvaluation[]>([]);
  const [isDarkMode, setIsDarkMode] = useState(false);
  const [analysis, setAnalysis] = useState<AnalysisState>({
    loading: false,
    error: null,
    result: null
  });

  const recognitionRef = useRef<any>(null);

  // Sync query and error to localStorage
  useEffect(() => {
    localStorage.setItem(QUERY_PERSIST_KEY, query);
  }, [query]);

  useEffect(() => {
    if (inputError) {
      localStorage.setItem(ERROR_PERSIST_KEY, inputError);
    } else {
      localStorage.removeItem(ERROR_PERSIST_KEY);
    }
  }, [inputError]);

  // Handle URL share parameter and Initialize theme and history
  useEffect(() => {
    // Check for share parameter
    const params = new URLSearchParams(window.location.search);
    const sharedDataEncoded = params.get('share');
    if (sharedDataEncoded) {
      try {
        const json = decodeURIComponent(escape(atob(sharedDataEncoded)));
        const sharedResult = JSON.parse(json);
        if (sharedResult && sharedResult.productName) {
          setAnalysis({ loading: false, error: null, result: sharedResult });
          setQuery(sharedResult.productName);
          // Clean up URL without refresh
          window.history.replaceState({}, document.title, window.location.pathname);
        }
      } catch (e) {
        console.error("Failed to decode shared data", e);
      }
    }

    // Theme initialization
    const savedTheme = localStorage.getItem(THEME_KEY);
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const initialDarkMode = savedTheme === 'true' || (savedTheme === null && prefersDark);
    
    setIsDarkMode(initialDarkMode);
    if (initialDarkMode) {
      document.documentElement.classList.add('dark');
    }

    // History initialization
    const saved = localStorage.getItem(HISTORY_KEY);
    if (saved) {
      try {
        setHistory(JSON.parse(saved));
      } catch (e) {
        console.error("Failed to parse history", e);
      }
    }

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRecognition) {
      recognitionRef.current = new SpeechRecognition();
      recognitionRef.current.continuous = false;
      recognitionRef.current.interimResults = false;
      recognitionRef.current.lang = 'en-US';

      recognitionRef.current.onresult = (event: any) => {
        const transcript = event.results[0][0].transcript;
        setQuery(transcript);
        setIsListening(false);
        handleSearchProcess(transcript);
      };

      recognitionRef.current.onerror = (event: any) => {
        console.error('Speech recognition error:', event.error);
        setIsListening(false);
      };

      recognitionRef.current.onend = () => {
        setIsListening(false);
      };
    }
  }, []);

  const toggleDarkMode = () => {
    setIsDarkMode(prev => {
      const newVal = !prev;
      localStorage.setItem(THEME_KEY, String(newVal));
      if (newVal) {
        document.documentElement.classList.add('dark');
      } else {
        document.documentElement.classList.remove('dark');
      }
      return newVal;
    });
  };

  const validateQuery = (q: string): string | null => {
    const trimmed = q.trim();
    if (!trimmed) return "Please enter a product name.";
    if (trimmed.length < MIN_QUERY_LENGTH) return `Product name must be at least ${MIN_QUERY_LENGTH} characters.`;
    if (trimmed.length > MAX_QUERY_LENGTH) return `Search is too long. Please limit to ${MAX_QUERY_LENGTH} characters.`;
    
    // Check if it contains at least one alphanumeric character
    if (!/[a-z0-9]/i.test(trimmed)) return "Please enter a valid product name containing letters or numbers.";
    
    return null;
  };

  const addToHistory = (evaluation: ProductEvaluation) => {
    setHistory(prev => {
      const filtered = prev.filter(item => item.productName.toLowerCase() !== evaluation.productName.toLowerCase());
      const updated = [evaluation, ...filtered].slice(0, MAX_HISTORY);
      localStorage.setItem(HISTORY_KEY, JSON.stringify(updated));
      return updated;
    });
  };

  const clearHistory = () => {
    localStorage.removeItem(HISTORY_KEY);
    setHistory([]);
  };

  const handleConnectKey = async () => {
    try {
      await window.aistudio.openSelectKey();
      // Assume success and clear error
      setAnalysis(prev => ({ ...prev, error: null }));
    } catch (err) {
      console.error("Failed to open key selector", err);
    }
  };

  const handleSearchProcess = async (searchQuery: string) => {
    const error = validateQuery(searchQuery);
    if (error) {
      setInputError(error);
      return;
    }
    
    setInputError(null);
    
    // Check if already in current state to avoid redundant work
    if (analysis.result?.productName.toLowerCase() === searchQuery.trim().toLowerCase()) return;

    setAnalysis({ loading: true, error: null, result: null });
    
    try {
      const result = await evaluateProduct(searchQuery.trim());
      setAnalysis({ loading: false, error: null, result });
      addToHistory(result);
    } catch (err: any) {
      console.error(err);
      const errorMsg = err?.message || String(err);
      const isQuotaError = errorMsg.includes("429") || errorMsg.includes("quota") || errorMsg.includes("RESOURCE_EXHAUSTED");
      
      // Handle the specific "Requested entity was not found" error by resetting key selection
      const isKeyError = errorMsg.includes("Requested entity was not found.");
      
      setAnalysis({ 
        loading: false, 
        error: (isQuotaError || isKeyError)
          ? "The intelligence engine requires a valid project with billing. Please connect your own Google AI Studio API key to continue." 
          : "Engine evaluation failed. Please verify the product name and try again.", 
        result: null 
      });

      if (isKeyError) {
        // Prompt user to select a key again via openSelectKey
        handleConnectKey();
      }
    }
  };

  const handleSearch = useCallback(async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    handleSearchProcess(query);
  }, [query, analysis.result]);

  const loadFromHistory = (item: ProductEvaluation) => {
    setAnalysis({ loading: false, error: null, result: item });
    setQuery(item.productName);
    setInputError(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const toggleVoiceInput = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
    } else {
      if (recognitionRef.current) {
        setIsListening(true);
        recognitionRef.current.start();
      } else {
        alert("Speech recognition is not supported in this browser.");
      }
    }
  };

  const getScoreColorClass = (score: number) => {
    if (score >= 80) return "text-emerald-600 bg-emerald-50 border-emerald-100 dark:bg-emerald-900/20 dark:border-emerald-800/50";
    if (score >= 65) return "text-blue-600 bg-blue-50 border-blue-100 dark:bg-blue-900/20 dark:border-blue-800/50";
    if (score >= 50) return "text-amber-600 bg-amber-50 border-amber-100 dark:bg-amber-900/20 dark:border-amber-800/50";
    return "text-rose-600 bg-rose-50 border-rose-100 dark:bg-rose-900/20 dark:border-rose-800/50";
  };

  const handleReset = () => {
    setAnalysis({ ...analysis, result: null });
    setQuery('');
    setInputError(null);
  };

  return (
    <div className="min-h-screen flex flex-col selection:bg-indigo-100 selection:text-indigo-900 dark:selection:bg-indigo-900 dark:selection:text-indigo-100">
      <Header isDarkMode={isDarkMode} onToggleDarkMode={toggleDarkMode} />
      
      <main className="flex-grow max-w-6xl mx-auto w-full px-4 pt-12">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <h2 className="text-4xl font-black text-slate-900 dark:text-white mb-4 tracking-tight">
            Logical Intelligence For Modern Products
          </h2>
          <p className="text-slate-500 dark:text-slate-400 text-lg">
            Enter a product name below to initiate a structured 5-pillar trust evaluation using real-time market data analysis.
          </p>
        </div>

        {/* Search Bar */}
        <div className="max-w-3xl mx-auto mb-16">
          <form onSubmit={handleSearch} className="relative group">
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                if (inputError) setInputError(null);
              }}
              placeholder="e.g. iPhone 15 Pro, Sony WH-1000XM5, Tesla Model 3..."
              className={`w-full h-16 pl-6 pr-44 rounded-2xl border-2 bg-white dark:bg-slate-900 text-lg font-medium text-slate-800 dark:text-slate-100 shadow-xl shadow-slate-200/50 dark:shadow-none focus:outline-none transition-all duration-300 ${
                inputError 
                  ? 'border-rose-400 focus:border-rose-500' 
                  : 'border-slate-200 dark:border-slate-800 focus:border-indigo-500 group-hover:border-slate-300 dark:group-hover:border-slate-700'
              }`}
              disabled={analysis.loading}
            />
            
            <div className="absolute right-2 top-2 bottom-2 flex gap-2">
              <button
                type="button"
                onClick={toggleVoiceInput}
                disabled={analysis.loading}
                title="Speak to search"
                className={`flex items-center justify-center w-12 rounded-xl transition-all duration-300 ${
                  isListening 
                    ? 'bg-rose-500 text-white animate-pulse' 
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {isListening ? (
                  <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3z"/>
                    <path d="M17 11c0 2.76-2.24 5-5 5s-5-2.24-5-5H5c0 3.53 2.61 6.43 6 6.92V21h2v-3.08c3.39-.49 6-3.39 6-6.92h-2z"/>
                  </svg>
                ) : (
                  <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
                  </svg>
                )}
              </button>
              
              <button
                type="submit"
                disabled={analysis.loading || !query.trim()}
                className="px-6 rounded-xl bg-indigo-600 text-white font-bold hover:bg-indigo-700 disabled:bg-slate-300 dark:disabled:bg-slate-800 disabled:cursor-not-allowed transition-colors duration-200 flex items-center gap-2"
              >
                {analysis.loading ? (
                  <svg className="animate-spin h-5 w-5 text-white" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                ) : (
                  <>
                    <span className="hidden sm:inline">Evaluate</span>
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                    </svg>
                  </>
                )}
              </button>
            </div>
          </form>
          
          {inputError && (
            <p className="mt-2 text-rose-500 text-sm font-semibold animate-in fade-in slide-in-from-top-1 duration-200">
              {inputError}
            </p>
          )}
          
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-tighter mr-2 py-1">Try:</span>
            {['MacBook Air M3', 'Dyson V15', 'Logitech MX Master 3S'].map(item => (
              <button
                key={item}
                onClick={() => { setQuery(item); handleSearchProcess(item); }}
                className="px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 text-xs font-semibold hover:bg-indigo-50 hover:text-indigo-600 dark:hover:bg-indigo-900/30 dark:hover:text-indigo-400 transition-colors"
              >
                {item}
              </button>
            ))}
          </div>
        </div>

        {/* History Section */}
        {history.length > 0 && !analysis.loading && !analysis.result && (
          <div className="max-w-5xl mx-auto mb-16 animate-in fade-in slide-in-from-bottom-2 duration-500">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <svg className="w-5 h-5 text-indigo-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                Recent Scans
              </h3>
              <button 
                onClick={clearHistory}
                className="text-xs font-bold text-slate-400 hover:text-rose-500 dark:hover:text-rose-400 uppercase tracking-widest transition-colors"
              >
                Clear History
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {history.map((item, idx) => (
                <button
                  key={idx}
                  onClick={() => loadFromHistory(item)}
                  className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 text-left hover:border-indigo-300 dark:hover:border-indigo-800 hover:shadow-lg hover:shadow-indigo-50 dark:hover:shadow-none transition-all group"
                >
                  <div className="text-xs font-bold text-slate-400 uppercase mb-1">{item.category}</div>
                  <div className="font-bold text-slate-900 dark:text-slate-100 truncate mb-3 group-hover:text-indigo-600 dark:group-hover:text-indigo-400">{item.productName}</div>
                  <div className="flex items-center justify-between">
                    <div className={`px-2 py-1 rounded text-xs font-black border ${getScoreColorClass(item.finalTrustScore)}`}>
                      {item.finalTrustScore}
                    </div>
                    <div className="text-[10px] text-slate-400 font-bold uppercase truncate max-w-[100px]">
                      {item.recommendationLevel}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Loading State */}
        {analysis.loading && (
          <div className="max-w-4xl mx-auto space-y-6">
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-100 dark:border-slate-800 shadow-sm animate-pulse">
              <div className="h-8 w-1/3 bg-slate-100 dark:bg-slate-800 rounded mb-4"></div>
              <div className="h-4 w-full bg-slate-50 dark:bg-slate-800/50 rounded mb-2"></div>
              <div className="h-4 w-2/3 bg-slate-50 dark:bg-slate-800/50 rounded"></div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {[1, 2, 3].map(i => (
                <div key={i} className="bg-white dark:bg-slate-900 h-64 rounded-2xl border border-slate-100 dark:border-slate-800 shadow-sm animate-pulse"></div>
              ))}
            </div>
            <div className="text-center text-indigo-600 dark:text-indigo-400 font-mono text-sm animate-pulse py-8">
              &gt; CALCULATING PILLARS... [BUILD_QUALITY, SATISFACTION, PERFORMANCE]
            </div>
          </div>
        )}

        {/* Error State */}
        {analysis.error && (
          <div className="max-w-2xl mx-auto bg-rose-50 dark:bg-rose-900/10 border border-rose-200 dark:border-rose-900/50 rounded-2xl p-8 flex flex-col md:flex-row items-center gap-6 animate-in zoom-in duration-300">
            <div className="w-16 h-16 bg-rose-100 dark:bg-rose-900/30 rounded-full flex items-center justify-center flex-shrink-0 text-rose-600 dark:text-rose-400">
              <svg className="w-10 h-10" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
            </div>
            <div className="flex-grow text-center md:text-left">
              <h3 className="font-bold text-xl text-slate-900 dark:text-white mb-2">Evaluation Aborted</h3>
              <p className="text-slate-600 dark:text-slate-400 mb-6">{analysis.error}</p>
              
              {(analysis.error.includes("capacity") || analysis.error.includes("API key")) && (
                <div className="flex flex-col sm:flex-row gap-3 justify-center md:justify-start">
                  <button 
                    onClick={handleConnectKey}
                    className="px-6 py-3 bg-indigo-600 text-white font-bold rounded-xl hover:bg-indigo-700 transition-all shadow-lg shadow-indigo-200 dark:shadow-none active:scale-95"
                  >
                    Connect Personal API Key
                  </button>
                  <a 
                    href="https://ai.google.dev/gemini-api/docs/billing" 
                    target="_blank" 
                    rel="noopener noreferrer"
                    className="px-6 py-3 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 transition-all text-sm flex items-center justify-center"
                  >
                    Billing Info
                  </a>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Result State */}
        {analysis.result && !analysis.loading && (
          <div className="relative">
            <button 
              onClick={handleReset}
              className="absolute -top-12 right-0 text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 flex items-center gap-1 text-sm font-bold transition-colors"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
              </svg>
              Back to search
            </button>
            <ResultDisplay data={analysis.result} isDarkMode={isDarkMode} />
          </div>
        )}
        
        {/* Empty State */}
        {!analysis.result && !analysis.loading && !analysis.error && (
          <div className="flex flex-col items-center justify-center opacity-20 py-20 grayscale dark:invert">
            <svg className="w-32 h-32 text-slate-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.673.337a4 4 0 01-2.586.345l-2.099-.419a2 2 0 00-1.18.122l-1.614.807a2 2 0 01-2.427-.473l-1.131-1.13a2 2 0 01-.473-2.427l.807-1.614a2 2 0 00.122-1.18l-.419-2.099a4 4 0 01.345-2.586l.337-.673a6 6 0 00.517-3.86l-.477-2.387a2 2 0 00-.547-1.022L15.428 4.572a2 2 0 00.547 1.022l2.387.477a6 6 0 003.86-.517l.673-.337a4 4 0 012.586-.345l2.099.419a2 2 0 001.18-.122l1.614-.807a2 2 0 012.427.473l1.131 1.13a2 2 0 01-.473 2.427l-.807 1.614a2 2 0 00-.122 1.18l.419 2.099a4 4 0 01-.345 2.586l-.337.673a6 6 0 00-.517 3.86l.477 2.387a2 2 0 00.547-1.022l.131.131z" />
            </svg>
            <p className="mt-4 font-bold text-slate-400">READY FOR SCANNING</p>
          </div>
        )}
      </main>

      <footer className="py-8 mt-12 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800">
        <div className="max-w-6xl auto px-4 text-center">
          <p className="text-slate-400 dark:text-slate-500 text-xs font-medium uppercase tracking-widest">
            © {new Date().getFullYear()} TrustScan AI Intelligence System. Not a clinical or legal recommendation tool.
          </p>
        </div>
      </footer>
    </div>
  );
};

export default App;
