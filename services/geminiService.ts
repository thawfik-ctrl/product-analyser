
import { GoogleGenAI, Type } from "@google/genai";
import { ProductEvaluation, PriceComparison, PriceHistory } from "../types";

export async function evaluateProduct(productName: string): Promise<ProductEvaluation> {
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  const model = "gemini-3-pro-preview";
  
  const prompt = `You are an AI Product Intelligence and Trust Evaluation System. 
Analyze the product: "${productName}" logically using the 5-pillar framework.

Framework Rules:
1. Identify product category.
2. Evaluate: Performance, Build Quality, User Satisfaction Trends, Common Complaints Frequency, Price-to-Value Ratio.
3. Scoring: 1-10 for each (10 is best).
4. Nuanced Recommendation Title: 
   Generate a descriptive title (max 8 words) summarizing the core logic. 
   Do NOT just use "Recommended". Instead, reflect pillar trade-offs.
5. Do NOT assume negativity; be balanced and evidence-driven.
6. Provide "detailedSpecifications" (technical specs, ingredients, or key hardware features).
7. Social Proof: Provide "reviewSentiment" (e.g., 'Overwhelmingly Positive', 'Mixed', 'Generally Negative'), "usageMetric" (approx usage), and a "sentimentBreakdown" (percentage of positive, neutral, and negative sentiment summing to 100).`;

  const response = await ai.models.generateContent({
    model: model,
    contents: prompt,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          productName: { type: Type.STRING },
          category: { type: Type.STRING },
          scores: {
            type: Type.OBJECT,
            properties: {
              performance: { type: Type.NUMBER },
              buildQuality: { type: Type.NUMBER },
              userSatisfaction: { type: Type.NUMBER },
              complaintRisk: { type: Type.NUMBER },
              valueRatio: { type: Type.NUMBER }
            },
            required: ["performance", "buildQuality", "userSatisfaction", "complaintRisk", "valueRatio"]
          },
          finalTrustScore: { type: Type.NUMBER },
          recommendationLevel: { type: Type.STRING },
          reasoning: { type: Type.STRING },
          detailedSpecifications: { type: Type.STRING },
          strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
          weaknesses: { type: Type.ARRAY, items: { type: Type.STRING } },
          whoShouldBuy: { type: Type.STRING },
          whoShouldAvoid: { type: Type.STRING },
          socialProof: {
            type: Type.OBJECT,
            properties: {
              reviewSentiment: { type: Type.STRING },
              sentimentBreakdown: {
                type: Type.OBJECT,
                properties: {
                  positive: { type: Type.NUMBER },
                  neutral: { type: Type.NUMBER },
                  negative: { type: Type.NUMBER }
                },
                required: ["positive", "neutral", "negative"]
              },
              usageMetric: { type: Type.STRING }
            },
            required: ["reviewSentiment", "sentimentBreakdown", "usageMetric"]
          }
        },
        required: [
          "productName", "category", "scores", "finalTrustScore", 
          "recommendationLevel", "reasoning", "detailedSpecifications", "strengths", 
          "weaknesses", "whoShouldBuy", "whoShouldAvoid", "socialProof"
        ]
      }
    }
  });

  const text = response.text || "{}";
  const result = JSON.parse(text);
  return result as ProductEvaluation;
}

export async function getProductPrices(productName: string): Promise<PriceComparison> {
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  const model = "gemini-3-pro-preview";
  
  const prompt = `Find current prices and store links for "${productName}" at major retailers like Amazon, Best Buy, Walmart, Target, or manufacturer stores. 
  Return a clean list of at least 3-5 real-world offers with specific prices and direct URLs where possible. 
  Also provide a 1-sentence summary of the current market availability.`;

  const response = await ai.models.generateContent({
    model: model,
    contents: prompt,
    config: {
      tools: [{ googleSearch: {} }],
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          offers: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                retailer: { type: Type.STRING, description: "Name of the store (e.g. Amazon, Best Buy)" },
                price: { type: Type.STRING, description: "Current price formatted (e.g. $499.99)" },
                url: { type: Type.STRING, description: "Direct URL to the product page" }
              },
              required: ["retailer", "price", "url"]
            }
          },
          summary: { type: Type.STRING }
        },
        required: ["offers", "summary"]
      }
    }
  });

  const text = response.text || "{}";
  return JSON.parse(text) as PriceComparison;
}

export async function getProductPriceHistory(productName: string): Promise<PriceHistory> {
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  const model = "gemini-3-pro-preview";

  const prompt = `Analyze historical price trends for "${productName}" over the last 6-12 months. 
  Research price drops, launch MSRP, and seasonal fluctuations. 
  Provide 6-8 approximate data points (Date and Price as numeric value). 
  Include a brief 2-sentence trend analysis summary.`;

  const response = await ai.models.generateContent({
    model: model,
    contents: prompt,
    config: {
      tools: [{ googleSearch: {} }],
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          points: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                date: { type: Type.STRING, description: "Month/Year string (e.g. Jan 2024)" },
                price: { type: Type.NUMBER, description: "Price numeric value" }
              },
              required: ["date", "price"]
            }
          },
          trendAnalysis: { type: Type.STRING }
        },
        required: ["points", "trendAnalysis"]
      }
    }
  });

  const text = response.text || "{}";
  return JSON.parse(text) as PriceHistory;
}
