import { GoogleGenerativeAI } from "@google/generative-ai";
import { NextResponse } from "next/server";
import { getAuthenticatedSupabase } from "@/lib/supabase-server";

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!);

export async function POST(req: Request) {
  try {
    const { user } = await getAuthenticatedSupabase(req);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { prompt, section } = await req.json();

    if (!prompt || typeof prompt !== "string" || !prompt.trim()) {
      return NextResponse.json({ error: "Prompt is required" }, { status: 400 });
    }

    const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });

    const systemInstruction = `You are an expert Harvard-style ATS resume writer. The user will give you rough notes about their ${section || "experience"}.
Rewrite it into 2 to 3 concise, professional, ATS-optimized bullet points using strong action verbs.
Do not invent companies, metrics, or technologies not supported by the user's notes.
Format the output as one bullet point per line starting with "• ". Do not include any introductory or concluding text.`;

    const result = await model.generateContent(`${systemInstruction}\n\nUser input: ${prompt}`);
    const text = result.response.text().trim();

    return NextResponse.json({ text });
  } catch (error) {
    console.error("AI Generation Error:", error);
    return NextResponse.json({ error: "Failed to generate description" }, { status: 500 });
  }
}
