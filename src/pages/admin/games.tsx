import { type NextPage } from "next";
import AdminLayout from "components/layouts/AdminLayout";
import EditableTable from "components/EditableTable";
import { trpc } from "utils/trpc";
import { formatTeamSpread } from "utils/spread";
import { formatTime } from "components/date-time";
import { useState } from "react";
import { type GameWithTeam } from "types/admin-types";
import EditGameDialog from "components/dialog/EditGameDialog";
import TeamLogo from "components/TeamLogo";
import { type FootballTeam } from "@prisma/client";
import Button from "components/Button";

interface TeamCellProps {
  team: FootballTeam;
}

const TeamCell: React.FC<TeamCellProps> = ({ team }) => {
  return (
    <div key={team.id} className="flex flex-row items-center space-x-2">
      <TeamLogo team={team} />
      <div>{team.name}</div>
    </div>
  );
};

const AdminGamePage: NextPage = () => {
  const { isLoading, data } = trpc.admin.listGames.useQuery();

  const utils = trpc.useContext();
  const [placeholderMessage, setPlaceholderMessage] = useState<string>();
  const loadPlaceholders = trpc.admin.loadPlaceholderGames.useMutation({
    onSuccess: ({ created, total }) => {
      setPlaceholderMessage(
        `Loaded ${created} new placeholder games (${total} in the template).`
      );
      utils.admin.listGames.invalidate();
    },
    onError: (e) => setPlaceholderMessage(e.message),
  });
  const clearPlaceholders = trpc.admin.clearPlaceholderGames.useMutation({
    onSuccess: ({ deletedMatchups, deletedPicks }) => {
      setPlaceholderMessage(
        `Removed ${deletedMatchups} placeholder games and ${deletedPicks} picks on them.`
      );
      utils.admin.listGames.invalidate();
    },
    onError: (e) => setPlaceholderMessage(e.message),
  });

  const [editingGame, setEditingGame] = useState<GameWithTeam | undefined>();
  const [dialogOpen, setDialogOpen] = useState(false);

  const formatName = (game: GameWithTeam) => {
    if (!game.homePointValue || !game.awayPointValue) {
      return <span className="border-b-2 border-red-600">{game.name}</span>;
    }

    return game.name;
  };

  return (
    <AdminLayout>
      <h1 className="text-xl">
        Game Management {data?.season && `(${data?.season.displayName})`}
      </h1>
      <div className="my-3 flex flex-row items-center space-x-3 text-sm">
        <Button
          primary={false}
          secondary
          disabled={loadPlaceholders.isLoading}
          onClick={() => loadPlaceholders.mutate()}
        >
          Load placeholder games
        </Button>
        <Button
          primary={false}
          secondary
          disabled={clearPlaceholders.isLoading}
          onClick={() => {
            if (
              window.confirm(
                "Delete all placeholder games AND any picks made on them?"
              )
            ) {
              clearPlaceholders.mutate();
            }
          }}
        >
          Clear placeholder games
        </Button>
        {placeholderMessage && (
          <span className="text-gray-600">{placeholderMessage}</span>
        )}
      </div>
      {editingGame && (
        <EditGameDialog
          key={editingGame.id}
          game={editingGame}
          open={dialogOpen}
          onClose={() => setDialogOpen(false)}
        />
      )}
      <EditableTable
        items={data?.matchups}
        columnNames={[
          "Game",
          "Home Team",
          "Home Points",
          "Away Team",
          "Away Points",
          "Spread",
          "Time",
        ]}
        loading={isLoading}
        editItem={(game) => {
          setEditingGame(game);
          setDialogOpen(true);
        }}
        renderItem={(game) => [
          formatName(game),
          <TeamCell key={game.homeTeam.id} team={game.homeTeam} />,
          game.homePointValue,
          <TeamCell key={game.awayTeam.id} team={game.awayTeam} />,
          game.awayPointValue,
          game.homeSpread === null
            ? "—"
            : `${
                game.homeSpread < 0 ? game.homeTeam.name : game.awayTeam.name
              } ${
                formatTeamSpread(game.homeSpread, game.homeSpread < 0) ?? ""
              }`,
          formatTime(game.startDate),
        ]}
      />
    </AdminLayout>
  );
};

export default AdminGamePage;
