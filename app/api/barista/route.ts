import { GoogleGenAI, Type } from "@google/genai";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

type BaristaInput = {
  prompt?: string;
  mood?: string;
  brewMethod?: string;
  flavorNote?: string;
};

type Recommendation = {
  drinkName: string;
  roastOrigin: string;
  roastLevel: "Light" | "Medium" | "Dark";
  tastingNotes: [string, string, string];
  baristaPitch: string;
  brewSpecs: { grindSize: string; waterTemp: string; ratio: string; brewTimeSeconds: number };
  customOrderItem: { name: string; milk: string; sweetness: string; price: number };
};

function fallback(input: BaristaInput): Recommendation {
  const mood = input.mood || "Morning Focus";
  const method = input.brewMethod || "V60 Pour-Over";
  const flavor = input.flavorNote || "Caramel & Smooth";
  const rainy = /rain|cozy|reset/i.test(`${mood} ${input.prompt ?? ""}`);
  const sweet = /sweet|treat/i.test(mood) || /caramel|chocolate|hazelnut/i.test(flavor);
  const bold = /espresso|smoky|bold|focus/i.test(`${method} ${flavor} ${mood}`);
  const origin = sweet ? "Huila, Colombia" : rainy ? "Sidama, Ethiopia" : "Nyeri, Kenya";
  const name = sweet ? "Caramel Cloud" : rainy ? "Rainy Day Bloom" : bold ? "Brightside Focus" : "Garden Morning";
  const notes: [string, string, string] = sweet
    ? ["Milk chocolate", "Toasted hazelnut", "Brown sugar"]
    : rainy ? ["Blueberry", "Jasmine", "Honey"] : ["Red currant", "Bergamot", "Cocoa nib"];
  const brewTimeSeconds = /cold brew/i.test(method) ? 240 : /french press/i.test(method) ? 240 : /espresso/i.test(method) ? 30 : 180;
  return {
    drinkName: name,
    roastOrigin: origin,
    roastLevel: bold ? "Medium" : "Light",
    tastingNotes: notes,
    baristaPitch: `${name} meets your ${mood.toLowerCase()} with a ${flavor.toLowerCase()} cup that feels just right. Brewed as a ${method}, it brings a little more intention to your day.`,
    brewSpecs: { grindSize: /espresso/i.test(method) ? "Fine" : /french press/i.test(method) ? "Coarse" : "Medium-fine", waterTemp: "94°C / 201°F", ratio: /espresso/i.test(method) ? "1:2" : "1:16", brewTimeSeconds },
    customOrderItem: { name, milk: "Oat milk", sweetness: sweet ? "Light honey" : "Unsweetened", price: 5500 },
  };
}

const schema = {
  type: Type.OBJECT,
  properties: {
    drinkName: { type: Type.STRING },
    roastOrigin: { type: Type.STRING },
    roastLevel: { type: Type.STRING, enum: ["Light", "Medium", "Dark"] },
    tastingNotes: { type: Type.ARRAY, items: { type: Type.STRING } },
    baristaPitch: { type: Type.STRING },
    brewSpecs: { type: Type.OBJECT, properties: {
      grindSize: { type: Type.STRING }, waterTemp: { type: Type.STRING }, ratio: { type: Type.STRING }, brewTimeSeconds: { type: Type.INTEGER },
    }, required: ["grindSize", "waterTemp", "ratio", "brewTimeSeconds"] },
    customOrderItem: { type: Type.OBJECT, properties: {
      name: { type: Type.STRING }, milk: { type: Type.STRING }, sweetness: { type: Type.STRING }, price: { type: Type.INTEGER, minimum: 4500, maximum: 7500 },
    }, required: ["name", "milk", "sweetness", "price"] },
  },
  required: ["drinkName", "roastOrigin", "roastLevel", "tastingNotes", "baristaPitch", "brewSpecs", "customOrderItem"],
};

export async function POST(request: NextRequest) {
  let input: BaristaInput;
  try {
    input = await request.json();
  } catch {
    return NextResponse.json({ error: "Please send a valid JSON request." }, { status: 400 });
  }
  if (!input || typeof input !== "object") return NextResponse.json({ error: "A JSON object is required." }, { status: 400 });

  try {
    if (!process.env.GEMINI_API_KEY) throw new Error("Gemini API key is not configured");
    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    const prompt = `You are a warm, knowledgeable Nigerian specialty coffee barista. Create a practical, appealing recommendation. Mood: ${input.mood || "Morning Focus"}. Brew method: ${input.brewMethod || "V60 Pour-Over"}. Flavor: ${input.flavorNote || "Caramel & Smooth"}. Customer note: ${input.prompt || "No extra notes"}. Return exactly the requested schema. Keep baristaPitch to exactly two punchy sentences. Return exactly three tasting notes. Keep brewTimeSeconds between 20 and 360. Set customOrderItem.price to an integer from 4500 through 7500, in Nigerian naira (no currency symbol). You may recommend Nigerian coffee from the Mambilla Plateau.`;
    for (const model of ["gemini-3.8-flash", "gemini-2.5-flash"]) {
      try {
        const response = await ai.models.generateContent({
          model,
          contents: prompt,
          config: { responseMimeType: "application/json", responseSchema: schema },
        });
        const result = JSON.parse(response.text ?? "") as Recommendation;
        if (!result.drinkName || !result.brewSpecs || !Array.isArray(result.tastingNotes)) throw new Error("Invalid recommendation");
        result.tastingNotes = result.tastingNotes.slice(0, 3) as [string, string, string];
        result.brewSpecs.brewTimeSeconds = Math.min(360, Math.max(20, Math.round(result.brewSpecs.brewTimeSeconds)));
        const requestedPrice = Number(result.customOrderItem.price);
        result.customOrderItem.price = Number.isFinite(requestedPrice) ? Math.min(7500, Math.max(4500, Math.round(requestedPrice))) : 5500;
        return NextResponse.json(result);
      } catch (error) {
        if (model === "gemini-2.5-flash") throw error;
      }
    }
  } catch {
    // The recommendation experience stays usable during missing credentials, rate limits, and API outages.
  }
  return NextResponse.json(fallback(input));
}
