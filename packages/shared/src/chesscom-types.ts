export interface ChesscomPlayer {
  username: string;
  player_id: number;
  url: string;
  name?: string;
  title?: string;
  followers: number;
  country: string;
  location?: string;
  last_online: number;
  joined: number;
  status: string;
  is_streamer: boolean;
}

export interface ChesscomArchives {
  archives: string[];
}

export interface ChesscomGamePlayer {
  rating: number;
  result: string;
  '@id': string;
  username: string;
  uuid: string;
}

export interface ChesscomGame {
  url: string;
  pgn?: string;
  time_control: string;
  end_time: number;
  rated: boolean;
  accuracies?: { white: number; black: number };
  tcn?: string;
  uuid: string;
  initial_setup?: string;
  fen?: string;
  time_class: string;
  rules: string;
  white: ChesscomGamePlayer;
  black: ChesscomGamePlayer;
  eco?: string;
}

export interface ChesscomMonthlyGames {
  games: ChesscomGame[];
}

export const CHESSCOM_RESULT_MAP: Record<string, 'win' | 'draw' | 'loss'> = {
  win: 'win',
  checkmated: 'loss',
  agreed: 'draw',
  repetition: 'draw',
  stalemate: 'draw',
  insufficient: 'draw',
  '50move': 'draw',
  timevsinsufficient: 'draw',
  timeout: 'loss',
  resigned: 'loss',
  lose: 'loss',
  abandoned: 'loss',
};
