import { type ScheduleGame } from "utils/schedule";
import { type LogoTeam } from "utils/team-logo";

export type BoardTeam = LogoTeam & {
  name: string;
  abbreviation?: string | null;
};

export interface BoardGame extends ScheduleGame {
  id: string;
  name: string | null;
  isChampionship: boolean;
  liveDetail: string | null;
  tvChannel: string | null;
  homeTeam: BoardTeam;
  awayTeam: BoardTeam;
}

export const gameName = (g: BoardGame) =>
  g.name ?? `${g.awayTeam.name} vs ${g.homeTeam.name}`;
