let userConfig = undefined
try {
  userConfig = await import('./v0-user-next.config')
} catch (e) {
  // ignore error
}

// #region agent log
fetch('http://127.0.0.1:7242/ingest/d175b4aa-bd29-41fd-a7b5-79a0197dc65e', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    sessionId: 'debug-session',
    runId: 'run1',
    hypothesisId: 'H1',
    location: 'next.config.mjs:initial',
    message: 'Next config loaded',
    data: { node: process.version, envKeys: Object.keys(process.env).filter(k => k.startsWith('NEXT_') || k.startsWith('SUPABASE') || k === 'NODE_OPTIONS') },
    timestamp: Date.now(),
  }),
}).catch(() => {})
// #endregion

/** @type {import('next').NextConfig} */
const nextConfig = {
  eslint: {
    ignoreDuringBuilds: true,
  },
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    unoptimized: true,
  },
}

// #region agent log
fetch('http://127.0.0.1:7242/ingest/d175b4aa-bd29-41fd-a7b5-79a0197dc65e', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    sessionId: 'debug-session',
    runId: 'run1',
    hypothesisId: 'H2',
    location: 'next.config.mjs:pre-merge',
    message: 'Base nextConfig defined',
    data: { experimental: nextConfig.experimental ?? null, typescript: nextConfig.typescript, eslint: nextConfig.eslint },
    timestamp: Date.now(),
  }),
}).catch(() => {})
// #endregion

mergeConfig(nextConfig, userConfig)

function mergeConfig(nextConfig, userConfig) {
  if (!userConfig) {
    // #region agent log
    fetch('http://127.0.0.1:7242/ingest/d175b4aa-bd29-41fd-a7b5-79a0197dc65e', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId: 'debug-session',
        runId: 'run1',
        hypothesisId: 'H3',
        location: 'next.config.mjs:mergeConfig',
        message: 'No userConfig present',
        data: {},
        timestamp: Date.now(),
      }),
    }).catch(() => {})
    // #endregion
    return
  }

  for (const key in userConfig) {
    if (
      typeof nextConfig[key] === 'object' &&
      !Array.isArray(nextConfig[key])
    ) {
      nextConfig[key] = {
        ...nextConfig[key],
        ...userConfig[key],
      }
    } else {
      nextConfig[key] = userConfig[key]
    }
  }
}

export default nextConfig
