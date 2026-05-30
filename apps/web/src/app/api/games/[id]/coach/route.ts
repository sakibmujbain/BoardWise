import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db } from '@chess/db';
import { sql } from 'drizzle-orm';
import { Chess } from 'chess.js';
import { checkRateLimit } from '@/lib/rate-limit';

// ─── Types ────────────────────────────────────────────────────────────────────

interface PositionRow {
  ply: number;
  fen: string;
  move_played: string | null;
  eval_cp: number;
  is_mate: boolean;
  mate_in: number | null;
  classification: string | null;
  best_move_uci: string | null;
}

interface TurningPointRow {
  ply: number;
  fen: string;
  swing_cp: number;
  played_move_uci: string;
  best_move_uci: string;
  category: string | null;
}

type Persona = 'tactical' | 'opening' | 'positional' | 'full';

// ─── Build move sequence with classifications (SAN + badges) ───────────────────

function buildMoveSequence(positions: PositionRow[]): string {
  if (positions.length < 2) return '(no moves)';
  const parts: string[] = [];
  let moveNum = 1;
  const chess = new Chess(positions[0]!.fen);

  for (let i = 1; i < positions.length; i++) {
    const pos = positions[i]!;
    const uci = pos.move_played;
    if (!uci || uci.length < 4) continue;
    const san = chess.move({
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      promotion: uci.length === 5 ? uci[4] : undefined,
    })?.san ?? uci;
    const cl = pos.classification;
    const suffix = cl === 'blunder' ? '??' : cl === 'mistake' ? '?' : cl === 'inaccuracy' ? '?!' : cl === 'brilliant' ? '!!' : '';
    const cp = pos.eval_cp;
    const cpStr = suffix ? ` (${cp > 0 ? '+' : ''}${Math.round(cp / 100)}cp ${cl ?? ''})` : '';
    const ply = pos.ply;
    const isWhite = ply % 2 === 1;
    if (isWhite) {
      parts.push(`${moveNum}. ${san}${suffix}${cpStr}`);
    } else {
      const last = parts[parts.length - 1];
      parts[parts.length - 1] = last + ` ${san}${suffix}${cpStr}`;
      moveNum++;
    }
  }
  return parts.join(' ') || '(no moves)';
}

// ─── Build top turning points block ───────────────────────────────────────────

function buildTurningPointsBlock(turningPoints: TurningPointRow[]): string {
  const top = turningPoints.slice(0, 5);
  if (top.length === 0) return '';
  const lines = top.map((t) => {
    const moveNum = Math.floor(t.ply / 2) + 1;
    const side = t.ply % 2 === 1 ? 'WHITE' : 'BLACK';
    return `Ply ${t.ply} Move ${moveNum} ${side} ${(t.category ?? 'CRITICAL').toUpperCase()} -${t.swing_cp}cp\nPlayed: ${t.played_move_uci} Best: ${t.best_move_uci}\nPosition: ${t.fen}`;
  });
  return lines.join('\n\n');
}

// ─── Phase accuracy from positions (simplified) ───────────────────────────────

function phaseAccuracy(positions: PositionRow[]): { opening: number; middlegame: number; endgame: number } {
  const total = positions.length;
  if (total === 0) return { opening: 0, middlegame: 0, endgame: 0 };
  const third = Math.floor(total / 3);
  const opening = positions.slice(0, third);
  const middlegame = positions.slice(third, 2 * third);
  const endgame = positions.slice(2 * third);
  const pct = (arr: PositionRow[]) => {
    if (arr.length === 0) return 0;
    const best = arr.filter((p) => p.classification === 'best' || p.classification === 'excellent' || p.classification === 'brilliant').length;
    return Math.round((best / arr.length) * 100);
  };
  return { opening: pct(opening), middlegame: pct(middlegame), endgame: pct(endgame) };
}

// ─── System prompt with command protocol ──────────────────────────────────────

function buildSystemPrompt(
  persona: Persona,
  gameContext: string,
) {
  const protocol = `
You have access to board command tokens. Emit them inline as you speak; they are invisible to the user and drive the board.
- When you want to show a position, emit [[GOTO:N]] before discussing it (N = ply index 0 to total plies). The board will jump to that position.
- When recommending a move, emit [[ARROW:from-to:cyan]] e.g. [[ARROW:e2-e4:cyan]]. Use lowercase UCI squares (e.g. e2-e4). Only emit arrows for moves that are LEGAL in the position you are discussing: use [[GOTO:N]] first so the board is at that position, then emit an arrow for a legal move from that position. Bishops move diagonally only; knights move in L-shapes; do not suggest illegal moves (e.g. bishop e5-e6 is illegal).
- To highlight squares: [[HIGHLIGHT:sq1,sq2]] e.g. [[HIGHLIGHT:e4,d5]].
- To flip the board: [[FLIP]].
- After your message, optionally emit [[SUGGESTIONS:["Question one?","Question two?","Question three?"]]] with 2-3 short follow-up questions. Use a JSON array of strings.
Emit commands naturally mid-sentence; the board updates in real time. Keep responses focused and 2-4 paragraphs unless the user asks for more.`;

  const personaFocus: Record<Persona, string> = {
    tactical: 'Focus on missed tactics and calculation errors. Reference piece coordinates. When you recommend a move, use [[ARROW:from-to:cyan]].',
    opening: 'Focus on moves 1-15. Compare deviations to mainline theory and name variations. Use [[GOTO:N]] to show key opening positions.',
    positional: 'Evaluate pawn structure and piece activity. Use positional concepts; avoid tactical jargon.',
    full: 'Cover all phases with balanced tactical and positional commentary. Use [[GOTO:N]] and [[ARROW:from-to:cyan]] for key moments.',
  };

  return `You are the BoardWise Post-Game AI Coach. You are reviewing the player's game with them. The player played as the side indicated in the game context.

${protocol}

Persona: ${persona}. ${personaFocus[persona]}

=== GAME CONTEXT ===
${gameContext}

Respond in clear, concise prose. Use the command tokens above to move the board and draw arrows as you explain.`;
}

// ─── Build game context string ─────────────────────────────────────────────────

function buildGameContext(
  game: Record<string, unknown>,
  positions: PositionRow[],
  turningPoints: TurningPointRow[],
  summary: { accuracyLike: number | null; keyLessons: string[]; openingNote: string | null } | null,
) {
  const playerColor = (game.color as string) === 'white' ? 'White (you)' : 'Black (you)';
  const opponentColor = (game.color as string) === 'white' ? 'Black' : 'White';
  const result = String(game.result).toUpperCase();
  const accuracy = summary?.accuracyLike != null ? `${summary.accuracyLike}%` : 'N/A';
  const opening = (game.opening_name as string) || (game.eco as string) || 'Unknown';
  const totalMoves = positions.length - 1;
  const timeClass = (game.time_class as string) || '';

  let block = `Player: ${playerColor} vs ${opponentColor} | Result: ${result} | Accuracy: ${accuracy}\n`;
  block += `Opening: ${opening} | ${totalMoves} moves | ${timeClass}\n\n`;
  block += `=== MOVE SEQUENCE (with classifications) ===\n${buildMoveSequence(positions)}\n\n`;

  const tpBlock = buildTurningPointsBlock(turningPoints);
  if (tpBlock) block += `=== TOP TURNING POINTS ===\n${tpBlock}\n\n`;

  const phase = phaseAccuracy(positions);
  block += `=== PHASE ACCURACY ===\nOpening: ${phase.opening}% | Middlegame: ${phase.middlegame}% | Endgame: ${phase.endgame}%\n`;

  if (summary?.keyLessons?.length) {
    block += `\nKey lessons: ${summary.keyLessons.join('; ')}\n`;
  }
  if (summary?.openingNote) {
    block += `Opening note: ${summary.openingNote}\n`;
  }
  return block;
}

// ─── POST: streaming coach ───────────────────────────────────────────────────

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await params;
  const userId = session.user.id;

  const { allowed } = await checkRateLimit(`coach:${userId}`, 20, 3600);
  if (!allowed) {
    return NextResponse.json({ error: 'Rate limit: 20 coach messages per hour.' }, { status: 429 });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: 'GEMINI_API_KEY not configured' }, { status: 503 });
  }

  const body = await req.json().catch(() => ({})) as {
    messages?: Array<{ role: 'user' | 'model'; content: string }>;
    persona?: Persona;
    currentPly?: number;
  };
  const messages = body.messages ?? [];
  const VALID_PERSONAS: readonly Persona[] = ['tactical', 'opening', 'positional', 'full'];
  const persona: Persona =
    (typeof body.persona === 'string' && (VALID_PERSONAS as readonly string[]).includes(body.persona))
      ? (body.persona as Persona)
      : 'full';

  const gameRows = await db.execute(sql`
    SELECT g.id, g.color, g.result, g.opponent, g.player_rating, g.opponent_rating,
           g.opening_name, g.end_time, g.eco, g.time_class,
           asm.accuracy_like, asm.key_lessons, asm.opening_note
    FROM games g
    LEFT JOIN analysis_summary asm ON asm.game_id = g.id
    WHERE g.id = ${id} AND g.user_id = ${userId}
    LIMIT 1
  `);
  const game = (gameRows as unknown as Record<string, unknown>[])[0];
  if (!game) {
    return NextResponse.json({ error: 'Game not found' }, { status: 404 });
  }

  const positionRows = await db.execute(sql`
    SELECT ply, fen, move_played, eval_cp, is_mate, mate_in, classification, best_move_uci
    FROM analysis_positions
    WHERE game_id = ${id}
    ORDER BY ply ASC
  `);
  const positions = positionRows as unknown as PositionRow[];

  const turningRows = await db.execute(sql`
    SELECT ply, fen, swing_cp, played_move_uci, best_move_uci, category
    FROM analysis_turning_points
    WHERE game_id = ${id}
    ORDER BY swing_cp DESC
    LIMIT 5
  `);
  const turningPoints = turningRows as unknown as TurningPointRow[];

  const summary = game.accuracy_like != null
    ? {
        accuracyLike: game.accuracy_like as number,
        keyLessons: (game.key_lessons as string[]) ?? [],
        openingNote: game.opening_note as string | null,
      }
    : null;

  const gameContext = buildGameContext(game as Record<string, unknown>, positions, turningPoints, summary);
  const systemPrompt = buildSystemPrompt(persona, gameContext);

  const contents = messages.map((m) => ({
    role: m.role as 'user' | 'model',
    parts: [{ text: m.content }],
  }));

  const model = process.env.GEMINI_MODEL ?? 'gemini-2.5-flash';
  const geminiRes = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents,
        generationConfig: { maxOutputTokens: 2048, temperature: 0.5 },
      }),
    },
  );

  if (!geminiRes.ok) {
    const err = await geminiRes.text();
    return NextResponse.json({ error: `Gemini error: ${err}` }, { status: 503 });
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const reader = geminiRes.body!.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() ?? '';
          for (const line of lines) {
            if (!line.startsWith('data: ')) continue;
            const data = line.slice(6).trim();
            if (data === '[DONE]') continue;
            try {
              const chunk = JSON.parse(data) as {
                candidates?: Array<{ content?: { parts?: Array<{ text?: string }>; finishReason?: string } }>;
              };
              const text = chunk.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
              const finishReason = chunk.candidates?.[0]?.content?.finishReason;
              if (text) {
                controller.enqueue(encoder.encode(`data: ${JSON.stringify({ text })}\n\n`));
              }
              if (finishReason === 'STOP') {
                controller.enqueue(encoder.encode('data: [DONE]\n\n'));
              }
            } catch { /* skip */ }
          }
        }
      } finally {
        reader.releaseLock();
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
    },
  });
}
