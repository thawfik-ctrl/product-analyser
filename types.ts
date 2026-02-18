
export interface PriceOffer {
  retailer: string;
  price: string;
  url: string;
}

export interface PriceComparison {
  offers: PriceOffer[];
  summary: string;
}

export interface PricePoint {
  date: string;
  price: number;
}

export interface PriceHistory {
  points: PricePoint[];
  trendAnalysis: string;
}

export interface ProductEvaluation {
  productName: string;
  category: string;
  scores: {
    performance: number;
    buildQuality: number;
    userSatisfaction: number;
    complaintRisk: number; // 10 = low risk/frequency
    valueRatio: number;
  };
  finalTrustScore: number;
  recommendationLevel: string;
  reasoning: string;
  detailedSpecifications: string;
  strengths: string[];
  weaknesses: string[];
  whoShouldBuy: string;
  whoShouldAvoid: string;
  socialProof: {
    reviewSentiment: string;
    sentimentBreakdown: {
      positive: number;
      neutral: number;
      negative: number;
    };
    usageMetric: string;
  };
}

export interface AnalysisState {
  loading: boolean;
  error: string | null;
  result: ProductEvaluation | null;
}
