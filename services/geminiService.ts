
import { GoogleGenAI, Type } from "@google/genai";
import { RouteGroup } from "../types";

export const getRouteIntelligence = async (routes: RouteGroup[]): Promise<string> => {
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  
  const routeSummary = routes.map(r => ({
    name: r.routeName,
    stops: r.stops.length,
    weight: r.totalWeight,
    pieces: r.totalPieces,
    value: r.totalValue.toFixed(2)
  }));

  const prompt = `
    As a logistics expert, analyze the following delivery route data for today's fleet.
    Provide a concise (2-3 paragraph) executive summary including:
    1. Overall load balance assessment across routes.
    2. Any specific routes that look overloaded or underutilized.
    3. Operational recommendations (e.g., driver safety tips for heavy loads, sequence optimization).
    4. A motivational "Logistics Insight" for the team.

    Route Data: ${JSON.stringify(routeSummary)}
  `;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: prompt,
      config: {
        temperature: 0.7,
      },
    });

    return response.text || "Unable to generate intelligence at this time.";
  } catch (error) {
    console.error("Gemini Error:", error);
    return "Intelligence dashboard currently offline. Please check connection.";
  }
};

export const batchGeocodeAddresses = async (addresses: string[]): Promise<Map<string, { lat: number; lng: number }>> => {
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  const uniqueAddresses = Array.from(new Set(addresses));

  if (uniqueAddresses.length === 0) return new Map();

  const prompt = `
    You are a high-precision geocoding engine.
    For each address in the list provided below, determine the precise latitude and longitude coordinates.
    The addresses are primarily in Southern California.
    
    If an exact street address is not found in your knowledge base, strictly estimate the coordinates for the center of the zip code or city provided in the string.
    
    List of addresses:
    ${JSON.stringify(uniqueAddresses)}
  `;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              originalAddress: { type: Type.STRING, description: "The exact address string passed in the input list" },
              lat: { type: Type.NUMBER },
              lng: { type: Type.NUMBER }
            },
            required: ["originalAddress", "lat", "lng"]
          }
        }
      },
    });

    const rawData = JSON.parse(response.text || "[]");
    const map = new Map<string, { lat: number; lng: number }>();
    
    rawData.forEach((item: any) => {
      if (item.originalAddress && item.lat && item.lng) {
        map.set(item.originalAddress, { lat: item.lat, lng: item.lng });
      }
    });

    return map;
  } catch (error) {
    console.error("Geocoding failed:", error);
    return new Map();
  }
};
