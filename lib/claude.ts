import Anthropic from '@anthropic-ai/sdk'
import fs from 'fs'

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })

export interface ParsedScene {
  sceneNumber: string
  intExt: string
  location: string
  timeOfDay: string
  description: string
  vfxSummary: string | null
  isVfxScene: boolean
  keywords: string[]
  pageCount: number
}

export interface ParsedAsset {
  name: string
  assetType: string
  occurrences: number
}

export interface ScriptParseResult {
  scenes: ParsedScene[]
  assets: ParsedAsset[]
}

const PARSE_PROMPT = `You are a VFX breakdown expert. Parse this screenplay and return a JSON object.

IMPORTANT RULES:
- Return ONLY raw JSON — no markdown, no code fences, no explanation
- Keep all string values short to save tokens
- Escape any quotes inside strings with \\\"
- Do not include newlines inside string values

For each scene heading, output one object:
- sceneNumber: string (e.g. "1", "42A")
- intExt: "INT" | "EXT" | "INT/EXT"
- location: location name only, max 40 chars
- timeOfDay: "DAY" | "NIGHT" | "DAWN" | "DUSK" | "CONTINUOUS" | "LATER"
- description: one sentence summary of the action, max 100 chars, no quotes inside
- isVfxScene: boolean — true if ANY visual effects are needed (see below)
- vfxSummary: if isVfxScene=true, single technical line for vendor (e.g. "CG creature; fire sim; set extension"). null if not a VFX scene.
- keywords: string array of VFX types present, empty array if none
- pageCount: number — scene length in pages, expressed as a decimal in 1/8-page increments (0.125 = 1/8, 0.25 = 2/8, 0.5 = 4/8, 1.0 = 1 page, 1.25 = 1 2/8, etc.). Count lines from this heading to the next; standard screenplay is ~55 lines per page. Minimum value is 0.125. Examples: a 7-line scene = 0.125, a 27-line scene = 0.5, a 55-line scene = 1.0.

Flag isVfxScene=true for: explosions, fire, CG creatures/characters, digital environments, set extensions, sky replacement, wire removal, crowd replication, screen content, digital doubles, blood/gore FX, vehicle rigs, period cleanup, invisible VFX, muzzle flashes, supernatural effects.

Also output a top-level "assets" array of recurring VFX elements:
- name: descriptive name
- assetType: "CG_CHARACTER" | "ENVIRONMENT" | "FX" | "VEHICLE" | "DIGITAL_DOUBLE" | "OTHER"
- occurrences: number of scenes

Output shape — return ONLY this JSON with no other text:
{"scenes":[...],"assets":[...]}`

function extractJson(text: string): string {
  // Strip markdown code fences if present
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/)
  if (fenced) return fenced[1].trim()

  // Find the outermost { ... }
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start !== -1 && end !== -1 && end > start) return text.slice(start, end + 1)

  return text.trim()
}

export async function parseScriptPdf(filePath: string): Promise<ScriptParseResult> {
  let pdfBuffer: Buffer
  if (filePath.startsWith('http://') || filePath.startsWith('https://')) {
    const res = await fetch(filePath)
    pdfBuffer = Buffer.from(await res.arrayBuffer())
  } else {
    pdfBuffer = fs.readFileSync(filePath)
  }
  const pdfBase64 = pdfBuffer.toString('base64')

  const response = await anthropic.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 16000,
    messages: [
      {
        role: 'user',
        content: [
          {
            type: 'document',
            source: {
              type: 'base64',
              media_type: 'application/pdf',
              data: pdfBase64,
            },
          },
          {
            type: 'text',
            text: PARSE_PROMPT,
          },
        ],
      },
    ],
  })

  if (response.stop_reason === 'max_tokens') {
    throw new Error(
      'Script is too long — Claude hit the output limit before finishing. Try a shorter script or split it into acts.'
    )
  }

  const rawText = response.content.find((b) => b.type === 'text')?.text ?? ''

  if (!rawText.trim()) {
    throw new Error('Claude returned an empty response. Check that the PDF is a readable screenplay.')
  }

  const jsonStr = extractJson(rawText)

  try {
    return JSON.parse(jsonStr) as ScriptParseResult
  } catch (parseErr) {
    // Surface a useful error with a preview of what Claude returned
    const preview = rawText.slice(0, 500)
    throw new Error(
      `Claude response was not valid JSON.\n\nParse error: ${parseErr}\n\nResponse preview:\n${preview}`
    )
  }
}
