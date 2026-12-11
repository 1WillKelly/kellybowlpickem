import { Menu, MenuButton, MenuItem, MenuItems } from "@headlessui/react";
import Link from "next/link";
import React, { useCallback } from "react";
import { Btn, useCopy } from "components/admin/ui";
import { useToast } from "components/admin/toast";
import { inviteLink } from "utils/csv";
import { trpc } from "utils/trpc";

export interface ActionEntry {
  id: string;
  name: string;
  email: string;
}

/** Opens /play as the participant in a new tab, using a server-made token. */
export const useOpenAsParticipant = () => {
  const toast = useToast();
  const mutation = trpc.adminDashboard.entryToken.useMutation();
  return useCallback(
    async (entry: ActionEntry) => {
      // Open the tab synchronously so popup blockers allow it, then point it
      // at the picks page once we have a token.
      const tab = window.open("about:blank", "_blank");
      try {
        const { token } = await mutation.mutateAsync({
          participantId: entry.id,
        });
        const url = `/play?token=${encodeURIComponent(token)}`;
        if (tab) {
          tab.location.href = url;
        } else {
          window.location.href = url;
        }
      } catch (e) {
        tab?.close();
        toast(
          e instanceof Error ? e.message : "Couldn't open their entry",
          "error"
        );
      }
    },
    [mutation, toast]
  );
};

export const CopyInviteButton: React.FC<{
  entry: ActionEntry;
  size?: "sm" | "md";
  label?: string;
}> = ({ entry, size = "sm", label = "Copy invite link" }) => {
  const { copy, copiedKey } = useCopy();
  const copied = copiedKey !== null;
  return (
    <Btn
      size={size}
      variant="secondary"
      title={`Copies ${entry.name}'s personal link to /play`}
      className={copied ? "!border-correct/40 !text-correct" : ""}
      onClick={() => copy(inviteLink(window.location.origin, entry.email))}
    >
      <span aria-live="polite">{copied ? "✓ Copied!" : label}</span>
    </Btn>
  );
};

const itemClass =
  "block w-full rounded-md px-3 py-2 text-left text-sm text-ink data-[focus]:bg-header-bg";

/** "More" menu: open as participant, edit, delete (+ view when compact). */
export const EntryMoreMenu: React.FC<{
  entry: ActionEntry;
  onEdit: () => void;
  onDelete: () => void;
  showView?: boolean;
  showCopy?: boolean;
}> = ({ entry, onEdit, onDelete, showView, showCopy }) => {
  const openAs = useOpenAsParticipant();
  const toast = useToast();
  const { copy } = useCopy();
  return (
    <Menu>
      <MenuButton
        aria-label={`More actions for ${entry.name}`}
        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-lg leading-none text-muted hover:bg-header-bg hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
      >
        ⋯
      </MenuButton>
      <MenuItems
        anchor={{ to: "bottom end", gap: 4 }}
        className="z-50 w-56 rounded-xl border border-line bg-white p-1 shadow-lg focus:outline-none"
      >
        {showView && (
          <MenuItem>
            <Link
              href={`/admin/participants/${entry.id}`}
              className={itemClass}
            >
              View picks
            </Link>
          </MenuItem>
        )}
        {showCopy && (
          <MenuItem>
            <button
              type="button"
              className={itemClass}
              onClick={async () => {
                const ok = await copy(
                  inviteLink(window.location.origin, entry.email)
                );
                toast(
                  ok
                    ? `Copied!  Invite link for ${entry.name}`
                    : "Couldn't copy",
                  ok ? "default" : "error"
                );
              }}
            >
              Copy invite link
            </button>
          </MenuItem>
        )}
        <MenuItem>
          <button
            type="button"
            className={itemClass}
            onClick={() => openAs(entry)}
          >
            Open as participant ↗
            <span className="block text-xs text-muted">
              Make or fix picks on their behalf
            </span>
          </button>
        </MenuItem>
        <MenuItem>
          <button type="button" className={itemClass} onClick={onEdit}>
            Edit name or email
          </button>
        </MenuItem>
        <div className="my-1 border-t border-line" />
        <MenuItem>
          <button
            type="button"
            className={`${itemClass} !text-incorrect data-[focus]:!bg-incorrect/5`}
            onClick={onDelete}
          >
            Delete entry
          </button>
        </MenuItem>
      </MenuItems>
    </Menu>
  );
};
