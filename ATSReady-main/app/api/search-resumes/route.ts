import { NextRequest, NextResponse } from 'next/server'
import OpenAI from 'openai'
import { createClient } from '@supabase/supabase-js'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

const openai = new OpenAI({
  apiKey: process.env.OPENROUTER_API_KEY ?? process.env.OPENAI_API_KEY,
  baseURL: 'https://openrouter.ai/api/v1',
})

export async function POST(request: NextRequest) {
  // #region agent log
  fetch('http://127.0.0.1:7242/ingest/d175b4aa-bd29-41fd-a7b5-79a0197dc65e', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      sessionId: 'debug-session',
      runId: 'run1',
      hypothesisId: 'H_env',
      location: 'app/api/search-resumes/route.ts:POST-entry',
      message: 'Search POST entered',
      data: {
        hasUrl: Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL),
        hasServiceRole: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY),
        hasPublishable: Boolean(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY),
        hasOpenAI: Boolean(process.env.OPENAI_API_KEY),
        node: process.version,
      },
      timestamp: Date.now(),
    }),
  }).catch(() => {})
  // #endregion

  const body = await request.json().catch(() => null)
  const query = body?.query as string | undefined
  const topK = Number(body?.topK ?? 5)
  const similarityThreshold = Number(body?.similarityThreshold ?? 0.5)

  if (!query) {
    return NextResponse.json({ error: 'Missing query' }, { status: 400 })
  }

  const embed = await openai.embeddings.create({
    model: 'text-embedding-3-small',
    input: query,
  })
  const embedding = embed.data[0].embedding

  const { data, error } = await supabase.rpc('match_resumes', {
    query_embedding: embedding,
    match_count: topK,
    similarity_threshold: similarityThreshold,
  })

  if (error) {
    console.error('Supabase search error', error)
    return NextResponse.json({ error: 'Search failed' }, { status: 500 })
  }

  return NextResponse.json(data ?? [])
}

