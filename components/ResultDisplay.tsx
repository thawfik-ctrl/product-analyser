
import React, { useState, useMemo, useEffect } from 'react';
import { ProductEvaluation, PriceComparison, PriceOffer, PriceHistory } from '../types';
import ScoreChart from './ScoreChart';
import { getProductPrices, getProductPriceHistory } from '../services/geminiService';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Area, AreaChart } from 'recharts';

interface ResultDisplayProps {
  data: ProductEvaluation;
  isDarkMode: boolean;
}

interface ErrorDetails {
  title: string;
  message: string;
  actionText: string;
  icon: React.ReactNode;
}

const ResultDisplay: React.FC<ResultDisplayProps> = ({ data, isDarkMode }) => {
  const [isCopying, setIsCopying] = useState(false);
  const [animateProgress, setAnimateProgress] = useState(false);
  const [displayedScore, setDisplayedScore] = useState(0);
  
  // Price Comparison State
  const [priceData, setPriceData] = useState<PriceComparison | null>(null);
  const [isLoadingPrices, setIsLoadingPrices] = useState(false);
  const [priceError, setPriceError] = useState<ErrorDetails | null>(null);

  // Price History State
  const [historyData, setHistoryData] = useState<PriceHistory | null>(null);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [historyError, setHistoryError] = useState<ErrorDetails | null>(null);

  // Trigger animation state on mount or data change
  useEffect(() => {
    setAnimateProgress(false);
    setDisplayedScore(0);
    
    const timer = setTimeout(() => {
      setAnimateProgress(true);
      setDisplayedScore(data.finalTrustScore);
    }, 150);
    
    return () => clearTimeout(timer);
  }, [data]);

  const getLevelStyles = (score: number) => {
    if (score >= 80) return "bg-green-100 text-green-700 border-green-200 dark:bg-green-900/20 dark:text-green-400 dark:border-green-800/50";
    if (score >= 65) return "bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-900/20 dark:text-blue-400 dark:border-blue-800/50";
    if (score >= 50) return "bg-yellow-100 text-yellow-700 border-yellow-200 dark:bg-yellow-900/20 dark:text-yellow-400 dark:border-yellow-800/50";
    return "bg-red-100 text-red-700 border-red-200 dark:bg-red-900/20 dark:text-red-400 dark:border-red-800/50";
  };

  const getScoreColor = (score: number) => {
    if (score >= 80) return "text-green-600 dark:text-green-400";
    if (score >= 65) return "text-blue-600 dark:text-blue-400";
    if (score >= 50) return "text-yellow-600 dark:text-yellow-400";
    return "text-red-600 dark:text-red-400";
  };

  const getSentimentStyles = (sentiment: string) => {
    const s = sentiment.toLowerCase();
    if (s.includes('positive') || s.includes('excellent')) return "text-emerald-600 bg-emerald-50 dark:bg-emerald-900/20 dark:text-emerald-400";
    if (s.includes('mixed')) return "text-amber-600 bg-amber-50 dark:bg-amber-900/20 dark:text-amber-400";
    return "text-rose-600 bg-rose-50 dark:bg-rose-900/20 dark:text-rose-400";
  };

  const handleShare = async () => {
    const json = JSON.stringify(data);
    const encodedData = btoa(unescape(encodeURIComponent(json)));
    const url = new URL(window.location.href);
    url.searchParams.set('share', encodedData);
    const shareUrl = url.toString();

    if (navigator.share) {
      try {
        await navigator.share({
          title: `TrustScan AI: ${data.productName} Analysis`,
          text: `Check out the trust evaluation for ${data.productName} on TrustScan AI.`,
          url: shareUrl,
        });
      } catch (err) {
        console.error('Error sharing:', err);
      }
    } else {
      try {
        await navigator.clipboard.writeText(shareUrl);
        setIsCopying(true);
        setTimeout(() => setIsCopying(false), 2000);
      } catch (err) {
        console.error('Failed to copy share link:', err);
      }
    }
  };

  const parsePrice = (priceStr: string): number => {
    const clean = priceStr.replace(/[^0-9.-]+/g, "");
    return parseFloat(clean) || Infinity;
  };

  const sortedOffers = useMemo(() => {
    if (!priceData) return [];
    return [...priceData.offers].sort((a, b) => parsePrice(a.price) - parsePrice(b.price));
  }, [priceData]);

  // Calculate historical baseline if available
  const historicalBaseline = useMemo(() => {
    if (!historyData || historyData.points.length === 0) return null;
    const total = historyData.points.reduce((sum, p) => sum + p.price, 0);
    return total / historyData.points.length;
  }, [historyData]);

  const getCategorizedError = (err: any): ErrorDetails => {
    const msg = err?.message || String(err);
    const lowerMsg = msg.toLowerCase();

    if (lowerMsg.includes("429") || lowerMsg.includes("quota") || lowerMsg.includes("rate limit")) {
      return {
        title: "Capacity Limit Reached",
        message: "The intelligence engine is handling high volume. Please wait a moment before trying again.",
        actionText: "Wait and Retry",
        icon: (
          <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        )
      };
    }

    if (!navigator.onLine || lowerMsg.includes("offline") || lowerMsg.includes("network") || lowerMsg.includes("fetch")) {
      return {
        title: "Network Connectivity Issue",
        message: "Unable to reach market servers. Please check your internet connection and try again.",
        actionText: "Reconnect",
        icon: (
          <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.111 16.404a5.5 5.5 0 017.778 0M12 20h.01m-7.08-7.071a10 10 0 0114.142 0M1.414 1.414l21.172 21.172" />
          </svg>
        )
      };
    }

    if (lowerMsg.includes("search") || lowerMsg.includes("tool")) {
      return {
        title: "External Tool Error",
        message: "The real-time search tool encountered a technical glitch. This is usually temporary.",
        actionText: "Try Search Again",
        icon: (
          <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
        )
      };
    }

    return {
      title: "Market Scan Failed",
      message: `Diagnostic details: ${msg.length > 80 ? msg.substring(0, 80) + "..." : msg}`,
      actionText: "Refresh Intelligence",
      icon: (
        <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
        </svg>
      )
    };
  };

  const fetchPrices = async () => {
    setIsLoadingPrices(true);
    setPriceError(null);
    try {
      const results = await getProductPrices(data.productName);
      if (!results || !results.offers || results.offers.length === 0) {
        setPriceError({
          title: "No Market Matches",
          message: "No current retail offers were found for this specific model. It may be out of stock or discontinued.",
          actionText: "Scan Again",
          icon: <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.172 9.172a4 4 0 015.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
        });
      } else {
        setPriceData(results);
      }
    } catch (err) {
      console.error("Price fetch error:", err);
      setPriceError(getCategorizedError(err));
    } finally {
      setIsLoadingPrices(false);
    }
  };

  const fetchHistory = async () => {
    setIsLoadingHistory(true);
    setHistoryError(null);
    try {
      const results = await getProductPriceHistory(data.productName);
      if (!results || !results.points || results.points.length === 0) {
        setHistoryError({
          title: "Missing Historical Data",
          message: "Unable to find enough reliable historical price points for a trend analysis of this item.",
          actionText: "Try History Again",
          icon: <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" /></svg>
        });
      } else {
        setHistoryData(results);
      }
    } catch (err) {
      console.error("History fetch error:", err);
      setHistoryError(getCategorizedError(err));
    } finally {
      setIsLoadingHistory(false);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-700 ease-out">
      {/* Header Info */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 p-6 transition-all duration-300">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div className="flex-grow">
            <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400 uppercase tracking-widest">{data.category}</span>
            <h2 className="text-3xl font-extrabold text-slate-900 dark:text-white mt-1">{data.productName}</h2>
            
            <div className="mt-4 flex flex-wrap gap-3">
              <div className={`inline-flex items-center px-4 py-2 rounded-full border text-sm font-bold ${getLevelStyles(data.finalTrustScore)} transition-all duration-700 ${animateProgress ? 'opacity-100 translate-x-0' : 'opacity-0 -translate-x-4'}`}>
                <svg className="w-4 h-4 mr-2" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
                </svg>
                {data.recommendationLevel}
              </div>
              
              <button
                onClick={handleShare}
                className="inline-flex items-center px-4 py-2 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 text-sm font-bold hover:bg-slate-50 dark:hover:bg-slate-800 transition-all shadow-sm active:scale-95"
              >
                {isCopying ? (
                  <>
                    <svg className="w-4 h-4 mr-2 text-green-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                    Copied!
                  </>
                ) : (
                  <>
                    <svg className="w-4 h-4 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
                    </svg>
                    Share Analysis
                  </>
                )}
              </button>
            </div>
          </div>
          
          <div className="text-right flex-shrink-0 group">
            <div className="text-sm font-medium text-slate-500 dark:text-slate-400 mb-1 group-hover:text-indigo-500 transition-colors">Final Trust Score</div>
            <div 
              className={`text-6xl font-black transition-all duration-1000 ${getScoreColor(data.finalTrustScore)} ${
                animateProgress ? 'scale-100 opacity-100' : 'scale-75 opacity-0'
              }`}
              style={{ 
                transitionTimingFunction: 'cubic-bezier(0.34, 1.56, 0.64, 1)' 
              }}
            >
              {displayedScore}<span className="text-xl text-slate-300 dark:text-slate-600">/100</span>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Pillar Scores Visualization */}
        <div className="lg:col-span-1 space-y-6">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 p-6 overflow-hidden">
            <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 mb-6 flex items-center">
              <svg className="w-5 h-5 mr-2 text-indigo-500 dark:text-indigo-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
              </svg>
              Trust Pillar Radar
            </h3>
            <div className={`transition-all duration-1000 ${animateProgress ? 'opacity-100 scale-100 translate-y-0' : 'opacity-0 scale-90 translate-y-4'}`}>
              <ScoreChart scores={data.scores} isDarkMode={isDarkMode} />
            </div>
            
            <div className="mt-6 space-y-4">
              {(Object.entries(data.scores) as [string, number][]).map(([key, val], idx) => (
                <div key={key} className="flex flex-col gap-1.5">
                  <div className="flex justify-between items-center text-xs">
                    <span className="capitalize font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">{key.replace(/([A-Z])/g, ' $1')}</span>
                    <span className={`font-black text-sm transition-opacity duration-500 ${animateProgress ? 'opacity-100' : 'opacity-0'}`} style={{ transitionDelay: `${idx * 150}ms` }}>
                      {val}/10
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="flex-grow h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden shadow-inner">
                      <div 
                        className="h-full bg-gradient-to-r from-indigo-500 to-indigo-400 dark:from-indigo-600 dark:to-indigo-400 shadow-sm" 
                        style={{ 
                          width: animateProgress ? `${val * 10}%` : '0%',
                          transition: 'width 1.8s cubic-bezier(0.16, 1, 0.3, 1)',
                          transitionDelay: `${idx * 120}ms`
                        }}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Social Proof Section */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 p-6">
            <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 mb-4 flex items-center">
              <svg className="w-5 h-5 mr-2 text-rose-500 dark:text-rose-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
              </svg>
              Social Proof
            </h3>
            
            <div className="space-y-4">
              <div className={`p-4 rounded-xl border border-slate-100 dark:border-slate-800 transition-all duration-700 ${animateProgress ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'}`} style={{ transitionDelay: '300ms' }}>
                <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-2">Review Sentiment</span>
                <div className="flex flex-col gap-3">
                  <div className="flex items-center gap-3">
                    <div className={`px-3 py-1 rounded-full text-xs font-bold ${getSentimentStyles(data.socialProof.reviewSentiment)}`}>
                      {data.socialProof.reviewSentiment}
                    </div>
                  </div>
                  
                  {/* Sentiment Meter */}
                  <div className="space-y-2">
                    <div className="h-3 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden flex shadow-inner">
                      <div 
                        className="h-full bg-emerald-500 transition-all duration-1000 ease-out" 
                        style={{ width: animateProgress ? `${data.socialProof.sentimentBreakdown.positive}%` : '0%' }}
                        title={`Positive: ${data.socialProof.sentimentBreakdown.positive}%`}
                      />
                      <div 
                        className="h-full bg-amber-400 transition-all duration-1000 ease-out" 
                        style={{ width: animateProgress ? `${data.socialProof.sentimentBreakdown.neutral}%` : '0%' }}
                        title={`Neutral: ${data.socialProof.sentimentBreakdown.neutral}%`}
                      />
                      <div 
                        className="h-full bg-rose-500 transition-all duration-1000 ease-out" 
                        style={{ width: animateProgress ? `${data.socialProof.sentimentBreakdown.negative}%` : '0%' }}
                        title={`Negative: ${data.socialProof.sentimentBreakdown.negative}%`}
                      />
                    </div>
                    <div className="flex justify-between text-[9px] font-black uppercase tracking-tighter">
                      <span className="text-emerald-600 dark:text-emerald-400">{data.socialProof.sentimentBreakdown.positive}% Pos</span>
                      <span className="text-amber-600 dark:text-amber-400">{data.socialProof.sentimentBreakdown.neutral}% Neu</span>
                      <span className="text-rose-600 dark:text-rose-400">{data.socialProof.sentimentBreakdown.negative}% Neg</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className={`p-4 rounded-xl border border-slate-100 dark:border-slate-800 transition-all duration-700 ${animateProgress ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'}`} style={{ transitionDelay: '450ms' }}>
                <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-2">Community Reach</span>
                <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                  <svg className="w-4 h-4 text-indigo-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
                  </svg>
                  <span className="text-sm font-bold">{data.socialProof.usageMetric}</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Detailed Reasoning & Specs */}
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 p-6 transition-transform hover:shadow-md duration-300">
            <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 mb-3 flex items-center gap-2">
              <svg className="w-5 h-5 text-indigo-500 dark:text-indigo-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              Intelligence Summary
            </h3>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed italic border-l-4 border-indigo-100 dark:border-indigo-900/50 pl-4 py-1">
              "{data.reasoning}"
            </p>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 p-6">
            <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 mb-3 flex items-center gap-2">
              <svg className="w-5 h-5 text-indigo-500 dark:text-indigo-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 3v2m6-2v2M9 19v2m6-2v2M5 9H3m2 6H3m18-6h-2m2 6h-2M7 19h10a2 2 0 002-2V7a2 2 0 00-2-2H7a2 2 0 00-2 2v10a2 2 0 002 2zM9 9h6v6H9V9z" />
              </svg>
              Technical Specifications
            </h3>
            <div className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap font-mono bg-slate-50 dark:bg-slate-950 p-4 rounded-xl border border-slate-100 dark:border-slate-800 max-h-64 overflow-y-auto custom-scrollbar">
              {data.detailedSpecifications}
            </div>
          </div>

          {/* Price Comparison Section */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 p-6 overflow-hidden relative">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <svg className="w-5 h-5 text-emerald-500 dark:text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                Market Price Comparison
              </h3>
              {!isLoadingPrices && (
                <button 
                  onClick={fetchPrices}
                  className="px-4 py-1.5 bg-emerald-600 text-white rounded-lg text-sm font-bold hover:bg-emerald-700 transition-all shadow-sm active:scale-95"
                >
                  {priceData ? "Refresh Market Data" : "Compare Real-time Prices"}
                </button>
              )}
            </div>

            {isLoadingPrices && (
              <div className="space-y-4 py-4 animate-in fade-in duration-300">
                <div className="flex flex-col items-center justify-center p-8 bg-slate-50 dark:bg-slate-950/50 rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-800">
                  <div className="relative w-12 h-12 mb-4">
                    <div className="absolute inset-0 rounded-full border-4 border-emerald-500/20"></div>
                    <div className="absolute inset-0 rounded-full border-4 border-emerald-500 border-t-transparent animate-spin"></div>
                  </div>
                  <p className="text-sm font-bold text-slate-600 dark:text-slate-400 animate-pulse">Scanning Major Retailers...</p>
                </div>
              </div>
            )}

            {priceError && !isLoadingPrices && (
              <div className="bg-rose-50 dark:bg-rose-900/10 px-4 py-6 rounded-2xl border border-rose-100 dark:border-rose-900/20 flex flex-col items-center text-center gap-3 animate-in slide-in-from-top-4 duration-500">
                <div className="text-rose-500 dark:text-rose-400">
                  {priceError.icon}
                </div>
                <div>
                  <h4 className="font-bold text-rose-800 dark:text-rose-300">{priceError.title}</h4>
                  <p className="text-sm text-rose-700/80 dark:text-rose-400/80 mt-1 max-w-sm">{priceError.message}</p>
                </div>
                <button 
                  onClick={fetchPrices} 
                  className="mt-2 px-6 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-black uppercase rounded-lg transition-all active:scale-95 shadow-sm"
                >
                  {priceError.actionText}
                </button>
              </div>
            )}

            {priceData && !isLoadingPrices && (
              <div className="space-y-4 animate-in fade-in slide-in-from-top-2 duration-400">
                <div className="grid grid-cols-1 gap-3">
                  {sortedOffers.map((offer, i) => {
                    const isBestDeal = i === 0;
                    const currentPriceNum = parsePrice(offer.price);
                    // Flag significant drop if at least 15% lower than historical baseline
                    const isSignificantDrop = historicalBaseline && currentPriceNum <= (historicalBaseline * 0.85);

                    return (
                      <a 
                        key={`${offer.retailer}-${i}`}
                        href={offer.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`flex items-center justify-between p-4 rounded-xl border transition-all group relative overflow-hidden ${
                          isBestDeal 
                            ? 'bg-emerald-50 dark:bg-emerald-900/20 border-emerald-500 dark:border-emerald-500/50 shadow-lg shadow-emerald-500/10 scale-[1.02] z-10' 
                            : isSignificantDrop
                            ? 'bg-indigo-50 dark:bg-indigo-900/10 border-indigo-400 dark:border-indigo-700/50 shadow-md scale-[1.01]'
                            : 'bg-slate-50 dark:bg-slate-950 border-slate-100 dark:border-slate-800 hover:border-emerald-300 dark:hover:border-emerald-800'
                        }`}
                      >
                        <div className="absolute top-0 right-0 flex">
                          {isSignificantDrop && (
                            <div className="bg-indigo-600 text-white text-[10px] font-black px-3 py-1 rounded-bl-lg uppercase tracking-tighter flex items-center gap-1 animate-pulse">
                              <svg className="w-2.5 h-2.5" fill="currentColor" viewBox="0 0 20 20">
                                <path fillRule="evenodd" d="M11.3 1.046A1 1 0 0112 2v5h4a1 1 0 01.82 1.573l-7 10A1 1 0 018 18v-5H4a1 1 0 01-.82-1.573l7-10a1 1 0 011.12-.38z" clipRule="evenodd" />
                              </svg>
                              Significant Drop
                            </div>
                          )}
                          {isBestDeal && (
                            <div className={`bg-emerald-500 text-white text-[10px] font-black px-3 py-1 uppercase tracking-tighter ${isSignificantDrop ? 'rounded-bl-none' : 'rounded-bl-lg'}`}>
                              Best Deal
                            </div>
                          )}
                        </div>
                        
                        <div className="flex items-center gap-3">
                          <div className={`w-10 h-10 rounded-xl flex items-center justify-center border transition-colors ${
                            isBestDeal 
                              ? 'bg-white dark:bg-slate-800 border-emerald-200 dark:border-emerald-800' 
                              : isSignificantDrop
                              ? 'bg-white dark:bg-slate-800 border-indigo-200 dark:border-indigo-800'
                              : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                          }`}>
                            <span className={`text-sm font-black ${isBestDeal ? 'text-emerald-600' : isSignificantDrop ? 'text-indigo-600' : 'text-slate-400'}`}>
                              {offer.retailer[0].toUpperCase()}
                            </span>
                          </div>
                          <span className="font-bold text-slate-800 dark:text-slate-200 leading-tight">{offer.retailer}</span>
                        </div>
                        <div className="flex items-center gap-4 pt-2">
                          <span className={`text-xl font-black ${isBestDeal ? 'text-emerald-600' : isSignificantDrop ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-900 dark:text-slate-100'}`}>
                            {offer.price}
                          </span>
                          <div className={`px-4 py-2 rounded-lg text-xs font-black transition-all ${
                            isBestDeal 
                              ? 'bg-emerald-600 text-white shadow-md group-hover:bg-emerald-700' 
                              : isSignificantDrop
                              ? 'bg-indigo-600 text-white shadow-md group-hover:bg-indigo-700'
                              : 'bg-white dark:bg-slate-800 text-slate-500 border border-slate-200 dark:border-slate-700 group-hover:text-emerald-600'
                          }`}>
                            Buy →
                          </div>
                        </div>
                      </a>
                    );
                  })}
                </div>
                <p className="text-[11px] text-slate-400 dark:text-slate-500 italic text-center">
                  "{priceData.summary}"
                </p>
              </div>
            )}
          </div>

          {/* Price Trend Analysis Section */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 p-6 overflow-hidden relative">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <svg className="w-5 h-5 text-indigo-500 dark:text-indigo-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 12l3-3 3 3 4-4M8 21l4-4 4 4M3 4h18M4 4h16v12a1 1 0 01-1 1H5a1 1 0 01-1-1V4z" />
                </svg>
                Price Trend Analysis
              </h3>
              {!isLoadingHistory && (
                <button 
                  onClick={fetchHistory}
                  className="px-4 py-1.5 bg-indigo-600 text-white rounded-lg text-sm font-bold hover:bg-indigo-700 transition-all shadow-sm active:scale-95"
                >
                  {historyData ? "Refresh Trend Data" : "Analyze Price History"}
                </button>
              )}
            </div>

            {isLoadingHistory && (
              <div className="flex flex-col items-center justify-center p-8 bg-slate-50 dark:bg-slate-950/50 rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-800 animate-in fade-in">
                <div className="relative w-12 h-12 mb-4">
                  <div className="absolute inset-0 rounded-full border-4 border-indigo-500/20"></div>
                  <div className="absolute inset-0 rounded-full border-4 border-indigo-500 border-t-transparent animate-spin"></div>
                </div>
                <p className="text-sm font-bold text-slate-600 dark:text-slate-400 animate-pulse">Analyzing Historical Patterns...</p>
              </div>
            )}

            {historyError && !isLoadingHistory && (
              <div className="bg-indigo-50/50 dark:bg-indigo-900/5 px-4 py-6 rounded-2xl border border-indigo-100 dark:border-indigo-900/20 flex flex-col items-center text-center gap-3 animate-in slide-in-from-top-4 duration-500">
                <div className="text-indigo-500 dark:text-indigo-400">
                  {historyError.icon}
                </div>
                <div>
                  <h4 className="font-bold text-indigo-800 dark:text-indigo-300">{historyError.title}</h4>
                  <p className="text-sm text-indigo-700/80 dark:text-indigo-400/80 mt-1 max-w-sm">{historyError.message}</p>
                </div>
                <button 
                  onClick={fetchHistory} 
                  className="mt-2 px-6 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black uppercase rounded-lg transition-all active:scale-95 shadow-sm"
                >
                  {historyError.actionText}
                </button>
              </div>
            )}

            {historyData && !isLoadingHistory && (
              <div className="space-y-6 animate-in fade-in duration-500">
                <div className="h-64 w-full bg-slate-50 dark:bg-slate-950/50 rounded-xl p-4">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={historyData.points}>
                      <defs>
                        <linearGradient id="colorPrice" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#6366f1" stopOpacity={0.3}/>
                          <stop offset="95%" stopColor="#6366f1" stopOpacity={0}/>
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke={isDarkMode ? "#334155" : "#e2e8f0"} vertical={false} />
                      <XAxis 
                        dataKey="date" 
                        axisLine={false} 
                        tickLine={false} 
                        tick={{ fill: isDarkMode ? "#94a3b8" : "#64748b", fontSize: 10 }}
                      />
                      <YAxis 
                        hide 
                        domain={['auto', 'auto']}
                      />
                      <Tooltip 
                        contentStyle={{ 
                          backgroundColor: isDarkMode ? '#1e293b' : '#ffffff', 
                          border: 'none', 
                          borderRadius: '8px', 
                          boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' 
                        }}
                        itemStyle={{ color: '#6366f1', fontWeight: 'bold' }}
                      />
                      <Area 
                        type="monotone" 
                        dataKey="price" 
                        stroke="#6366f1" 
                        strokeWidth={3}
                        fillOpacity={1} 
                        fill="url(#colorPrice)" 
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
                <div className="p-4 bg-indigo-50 dark:bg-indigo-900/10 border border-indigo-100 dark:border-indigo-900/30 rounded-xl">
                  <h4 className="text-xs font-black text-indigo-600 dark:text-indigo-400 uppercase tracking-widest mb-2">Trend Insight</h4>
                  <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed italic">
                    "{historyData.trendAnalysis}"
                  </p>
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-emerald-50 dark:bg-emerald-900/10 rounded-2xl border border-emerald-100 dark:border-emerald-900/50 p-6 transition-all duration-700 hover:shadow-md">
              <h4 className="text-emerald-800 dark:text-emerald-400 font-bold mb-4 flex items-center">
                <svg className="w-5 h-5 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
                Core Strengths
              </h4>
              <ul className="space-y-2">
                {data.strengths.map((s, i) => (
                  <li key={i} className={`text-sm text-emerald-700 dark:text-emerald-400/80 flex items-start transition-all duration-500 ${animateProgress ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2'}`} style={{ transitionDelay: `${(i + 5) * 100}ms` }}>
                    <span className="mr-2 mt-1">•</span>
                    {s}
                  </li>
                ))}
              </ul>
            </div>

            <div className="bg-rose-50 dark:bg-rose-900/10 rounded-2xl border border-rose-100 dark:border-rose-900/50 p-6 transition-all duration-700 hover:shadow-md">
              <h4 className="text-rose-800 dark:text-rose-400 font-bold mb-4 flex items-center">
                <svg className="w-5 h-5 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
                Observed Weaknesses
              </h4>
              <ul className="space-y-2">
                {data.weaknesses.map((w, i) => (
                  <li key={i} className={`text-sm text-rose-700 dark:text-rose-400/80 flex items-start transition-all duration-500 ${animateProgress ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2'}`} style={{ transitionDelay: `${(i + 5) * 100}ms` }}>
                    <span className="mr-2 mt-1">•</span>
                    {w}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>

      {/* Target Audiences */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pb-12">
        <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 p-6 transition-all hover:border-indigo-200 dark:hover:border-indigo-900">
          <div className="text-indigo-600 dark:text-indigo-400 font-bold mb-2 flex items-center uppercase text-xs tracking-widest">
            Optimal User Profile
          </div>
          <p className={`text-slate-700 dark:text-slate-300 text-sm leading-relaxed transition-all duration-700 ${animateProgress ? 'opacity-100' : 'opacity-0'}`} style={{ transitionDelay: '800ms' }}>{data.whoShouldBuy}</p>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 p-6 transition-all hover:border-slate-300 dark:hover:border-slate-700">
          <div className="text-slate-400 dark:text-slate-500 font-bold mb-2 flex items-center uppercase text-xs tracking-widest">
            Avoider Profile
          </div>
          <p className={`text-slate-700 dark:text-slate-300 text-sm leading-relaxed transition-all duration-700 ${animateProgress ? 'opacity-100' : 'opacity-0'}`} style={{ transitionDelay: '900ms' }}>{data.whoShouldAvoid}</p>
        </div>
      </div>
    </div>
  );
};

export default ResultDisplay;
