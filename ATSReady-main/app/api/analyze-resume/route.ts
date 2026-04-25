import { NextRequest, NextResponse } from 'next/server'
import { v4 as uuidv4 } from 'uuid'
import OpenAI from 'openai'
import { createClient } from '@supabase/supabase-js'
import { appendFile } from 'fs/promises'

const LOG_PATH = '/Users/namansinghrana/Documents/GitHub/ATSReady/cursor/debug.log'
const LOG_ENDPOINT = 'http://127.0.0.1:7242/ingest/d175b4aa-bd29-41fd-a7b5-79a0197dc65e'

const logDebug = (payload: {
  hypothesisId: string
  location: string
  message: string
  data?: Record<string, unknown>
}) => {
  const entry = {
    sessionId: 'debug-session',
    runId: 'run1',
    timestamp: Date.now(),
    ...payload,
  }
  fetch(LOG_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(entry),
  }).catch(() => {})
  appendFile(LOG_PATH, JSON.stringify(entry) + '\n').catch(() => {})
}

const fillerWords = ['um', 'uh', 'like', 'you know', 'so', 'actually', 'basically', 'literally', 'seriously', 'just']
const strongVerbs = ['achieved', 'improved', 'managed', 'created', 'resolved', 'developed', 'implemented', 'designed', 'launched', 'increased']
const weakVerbs = ['helped', 'assisted', 'worked', 'handled', 'made', 'used', 'tried', 'started', 'participated', 'supported']

// #region agent log
logDebug({
  hypothesisId: 'H_env',
  location: 'app/api/analyze-resume/route.ts:env-check',
  message: 'Env presence before Supabase init',
  data: {
    hasUrl: Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL),
    hasServiceRole: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY),
    hasPublishable: Boolean(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY),
    node: process.version,
  },
})
// #endregion

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

// #region agent log
logDebug({
  hypothesisId: 'H_env',
  location: 'app/api/analyze-resume/route.ts:supabase-init',
  message: 'Supabase client constructed',
  data: {},
})
// #endregion

// #region agent log
logDebug({
  hypothesisId: 'H_env',
  location: 'app/api/analyze-resume/route.ts:openai-init',
  message: 'OpenAI/OpenRouter env presence',
  data: {
    hasOpenAIKey: Boolean(process.env.OPENAI_API_KEY),
    hasOpenRouterKey: Boolean(process.env.OPENROUTER_API_KEY),
  },
})
// #endregion

const openai = new OpenAI({
  apiKey: process.env.OPENROUTER_API_KEY ?? process.env.OPENAI_API_KEY,
  baseURL: 'https://openrouter.ai/api/v1',
})

const analyzeResume = (resumeText: string) => {
  const wordCount = resumeText.split(/\s+/).length || 1
  const countMatches = (words: string[]) =>
    words.reduce((count, word) => {
      const regex = new RegExp(`\\b${word}\\b`, 'gi')
      return count + (resumeText.match(regex)?.length || 0)
    }, 0)

  const fillerWordCount = countMatches(fillerWords)
  const strongVerbCount = countMatches(strongVerbs)
  const weakVerbCount = countMatches(weakVerbs)
  const verbTenseIssues = (resumeText.match(/\b(is|are|was|were|be|being|been)\b/gi) || []).length

  const fillerWordScore = Math.max(0, 100 - (fillerWordCount / wordCount) * 100)
  const strongVerbScore = Math.min(100, (strongVerbCount / wordCount) * 100)
  const weakVerbScore = Math.max(0, 100 - (weakVerbCount / wordCount) * 100)
  const verbTenseScore = Math.max(0, 100 - (verbTenseIssues / wordCount) * 100)
  const overallImpactScore = (fillerWordScore + strongVerbScore + weakVerbScore + verbTenseScore) / 4

  return {
    id: uuidv4(),
    overallScore: overallImpactScore,
    categoryScores: {
      fillerWords: fillerWordScore,
      strongVerbs: strongVerbScore,
      weakVerbs: weakVerbScore,
      verbTenses: verbTenseScore,
    },
    analysis: `The resume contains ${fillerWordCount} filler words, ${strongVerbCount} strong verbs, ${weakVerbCount} weak verbs, and ${verbTenseIssues} verb tense issues out of ${wordCount} total words.`,
  }
}

export async function POST(request: NextRequest) {
  // #region agent log
  logDebug({
    hypothesisId: 'H_env',
    location: 'app/api/analyze-resume/route.ts:POST-entry',
    message: 'POST handler entered',
    data: {},
  })
  // #endregion

  const formData = await request.formData()
  const file = formData.get('resume') as File

  if (!file) {
    return NextResponse.json({ error: 'No file uploaded' }, { status: 400 })
  }

  const resumeText = await file.text()
  const analysisResult = analyzeResume(resumeText)

  // Embed resume text
  let embed
  try {
    // #region agent log
    logDebug({
      hypothesisId: 'H_embed',
      location: 'app/api/analyze-resume/route.ts:pre-embed',
      message: 'Calling embeddings',
      data: { model: 'openai/text-embedding-3-small' },
    })
    // #endregion

    embed = await openai.embeddings.create({
      model: 'openai/text-embedding-3-small',
      input: resumeText,
    })

    // #region agent log
    logDebug({
      hypothesisId: 'H_embed',
      location: 'app/api/analyze-resume/route.ts:post-embed',
      message: 'Embeddings received',
      data: {
        hasData: Boolean(embed?.data),
        length: embed?.data?.length ?? null,
        firstItemKeys: embed?.data?.[0] ? Object.keys(embed.data[0]) : null,
      },
    })
    // #endregion
  } catch (err) {
    // #region agent log
    logDebug({
      hypothesisId: 'H_embed',
      location: 'app/api/analyze-resume/route.ts:embed-error',
      message: 'Embeddings call threw',
      data: { error: err instanceof Error ? err.message : 'unknown' },
    })
    // #endregion
    return NextResponse.json({ error: 'Embedding failed' }, { status: 502 })
  }

  const embedding = embed?.data?.[0]?.embedding

  if (!embedding) {
    // #region agent log
    logDebug({
      hypothesisId: 'H_embed',
      location: 'app/api/analyze-resume/route.ts:embed-missing',
      message: 'Embedding missing in response',
      data: {
        hasData: Boolean(embed?.data),
        length: embed?.data?.length ?? null,
        firstItemKeys: embed?.data?.[0] ? Object.keys(embed.data[0]) : null,
      },
    })
    // #endregion
    return NextResponse.json({ error: 'Embedding missing in response' }, { status: 502 })
  }

  // Store result in Supabase with embedding
  const { error } = await supabase.from('resumes').insert({
    id: analysisResult.id,
    text: resumeText,
    overall_score: analysisResult.overallScore,
    category_scores: analysisResult.categoryScores,
    analysis: analysisResult.analysis,
    embedding,
  })

  if (error) {
    console.error('Supabase insert error', error)
    return NextResponse.json({ error: 'Failed to store analysis' }, { status: 500 })
  }

  return NextResponse.json(analysisResult)
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const id = searchParams.get('id')

  if (!id) {
    return NextResponse.json({ error: 'Missing id' }, { status: 400 })
  }

  const { data, error } = await supabase.from('resumes').select('*').eq('id', id).single()

  if (error || !data) {
    return NextResponse.json({ error: 'Analysis not found' }, { status: 404 })
  }

  return NextResponse.json({
    id: data.id,
    overallScore: data.overall_score,
    categoryScores: data.category_scores,
    analysis: data.analysis,
  })
}