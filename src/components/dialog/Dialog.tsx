import { Fragment } from "react";
import { Dialog as HeadlessDialog, Transition } from "@headlessui/react";

interface DialogProps {
  title: React.ReactNode;
  open: boolean;
  onClose: () => void;
  onSubmit: () => void;
  primaryButtonText: React.ReactNode;
  cancelButton?: boolean;
  /** Shown above the buttons, e.g. a server error. */
  error?: React.ReactNode;
  /** Disables the primary button while a request is in flight. */
  pending?: boolean;
  /** Red primary button for destructive actions. */
  danger?: boolean;
}

const Dialog: React.FC<React.PropsWithChildren<DialogProps>> = (props) => {
  return (
    <Transition.Root show={props.open} as={Fragment}>
      <HeadlessDialog
        as="div"
        className="relative z-50"
        onClose={props.onClose}
      >
        <Transition.Child
          as={Fragment}
          enter="ease-out duration-200"
          enterFrom="opacity-0"
          enterTo="opacity-100"
          leave="ease-in duration-150"
          leaveFrom="opacity-100"
          leaveTo="opacity-0"
        >
          <div className="fixed inset-0 bg-ink/40 transition-opacity" />
        </Transition.Child>

        <div className="fixed inset-0 z-10 overflow-y-auto">
          <div className="flex min-h-full items-end justify-center p-4 sm:items-center">
            <Transition.Child
              as={Fragment}
              enter="ease-out duration-200"
              enterFrom="opacity-0 translate-y-4 sm:translate-y-0 sm:scale-95"
              enterTo="opacity-100 translate-y-0 sm:scale-100"
              leave="ease-in duration-150"
              leaveFrom="opacity-100 translate-y-0 sm:scale-100"
              leaveTo="opacity-0 translate-y-4 sm:translate-y-0 sm:scale-95"
            >
              <HeadlessDialog.Panel className="relative w-full transform overflow-hidden rounded-xl bg-white p-5 text-left shadow-xl transition-all sm:max-w-lg sm:p-6">
                <HeadlessDialog.Title
                  as="h3"
                  className="text-lg font-semibold text-ink"
                >
                  {props.title}
                </HeadlessDialog.Title>
                <div className="mt-2 text-sm text-ink">{props.children}</div>
                {props.error && (
                  <p
                    role="alert"
                    className="mt-4 rounded-lg bg-incorrect/10 px-3 py-2 text-sm text-incorrect"
                  >
                    {props.error}
                  </p>
                )}
                <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                  {(props.cancelButton ?? true) && (
                    <button
                      type="button"
                      onClick={props.onClose}
                      className="rounded-lg border border-line bg-white px-4 py-2 text-sm font-medium text-ink hover:bg-header-bg"
                    >
                      Cancel
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={props.onSubmit}
                    disabled={props.pending}
                    className={`rounded-lg px-4 py-2 text-sm font-medium text-white disabled:opacity-60 ${
                      props.danger
                        ? "bg-incorrect hover:bg-incorrect/90"
                        : "bg-primary hover:bg-primary/90"
                    }`}
                  >
                    {props.primaryButtonText}
                  </button>
                </div>
              </HeadlessDialog.Panel>
            </Transition.Child>
          </div>
        </div>
      </HeadlessDialog>
    </Transition.Root>
  );
};

export default Dialog;
