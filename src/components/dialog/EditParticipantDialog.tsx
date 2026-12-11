import { type Participant } from "@prisma/client";
import { useForm } from "react-hook-form";
import { trpc } from "utils/trpc";

import Dialog from "./Dialog";

interface FormProps {
  name: string;
  email: string;
}

interface EditParticipantDialogProps {
  participant?: Pick<Participant, "id" | "name" | "email">;
  open: boolean;
  onClose: () => void;
}

const inputClasses =
  "mt-1 w-full rounded-lg border border-line px-3 py-2 text-base font-normal focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20";

const EditParticipantDialog: React.FC<EditParticipantDialogProps> = (props) => {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormProps>({
    defaultValues: {
      name: props.participant?.name ?? "",
      email: props.participant?.email ?? "",
    },
  });
  const utils = trpc.useContext();
  const update = trpc.adminParticipants.upsertParticipant.useMutation({
    onSuccess: () => {
      props.onClose();
      utils.adminParticipants.participants.invalidate();
      utils.adminDashboard.invalidate();
    },
  });

  const onSubmit = handleSubmit(async (data) => {
    update.mutate({
      participantId: props.participant?.id,
      ...data,
    });
  });

  return (
    <Dialog
      open={props.open}
      onClose={props.onClose}
      title={props.participant ? "Edit entry" : "Add an entry"}
      primaryButtonText={
        update.isLoading
          ? "Saving..."
          : props.participant
          ? "Save changes"
          : "Add entry"
      }
      pending={update.isLoading}
      error={update.error?.message}
      onSubmit={onSubmit}
    >
      {!props.participant && (
        <p className="text-muted">
          Adds them to the pool. They can then make picks with their personal
          invite link.
        </p>
      )}
      <form
        className="mt-4 flex flex-col gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          onSubmit();
        }}
      >
        <label className="block text-sm font-medium text-ink">
          Name
          <input
            type="text"
            autoFocus
            autoComplete="off"
            className={inputClasses}
            placeholder="First and last name"
            {...register("name", {
              required: "Enter a name",
              validate: (v) => v.trim().length > 0 || "Enter a name",
            })}
          />
          {errors.name && (
            <span className="mt-1 block text-xs text-incorrect">
              {errors.name.message}
            </span>
          )}
        </label>
        <label className="block text-sm font-medium text-ink">
          Email
          <input
            type="email"
            autoComplete="off"
            className={inputClasses}
            placeholder="name@example.com"
            {...register("email", {
              required: "Enter an email",
              pattern: {
                value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
                message: "That doesn't look like an email address",
              },
            })}
          />
          {errors.email && (
            <span className="mt-1 block text-xs text-incorrect">
              {errors.email.message}
            </span>
          )}
        </label>
        <input type="submit" className="hidden" />
      </form>
    </Dialog>
  );
};

export default EditParticipantDialog;
