import { type Participant } from "@prisma/client";
import { trpc } from "utils/trpc";

import Dialog from "./Dialog";

interface DeleteParticipantDialogProps {
  participant: Pick<Participant, "id" | "name">;
  open: boolean;
  onClose: () => void;
  /** Called after a successful delete (e.g. to leave a detail page). */
  onDeleted?: () => void;
}

const DeleteParticipantDialog: React.FC<DeleteParticipantDialogProps> = (
  props
) => {
  const utils = trpc.useContext();

  const deleteParticipant =
    trpc.adminParticipants.deleteParticipant.useMutation({
      onSuccess: () => {
        props.onClose();
        props.onDeleted?.();
        utils.adminParticipants.participants.invalidate();
        utils.adminDashboard.invalidate();
      },
    });

  const onSubmit = () => {
    deleteParticipant.mutate({
      participantId: props.participant.id,
    });
  };

  return (
    <Dialog
      open={props.open}
      onClose={props.onClose}
      title="Delete this entry?"
      primaryButtonText={
        deleteParticipant.isLoading ? "Deleting..." : "Delete entry"
      }
      pending={deleteParticipant.isLoading}
      error={deleteParticipant.error?.message}
      danger
      onSubmit={onSubmit}
    >
      <p>
        <span className="font-semibold">{props.participant.name}</span> and all
        of their picks will be permanently deleted. This can&apos;t be undone.
      </p>
    </Dialog>
  );
};

export default DeleteParticipantDialog;
